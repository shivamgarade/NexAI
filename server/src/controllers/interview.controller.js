import { InterviewSession } from '../models/InterviewSession.js';
import { LibraryItem } from '../models/LibraryItem.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { setupSse, sendSse, closeSse } from '../utils/sse.js';
import { deductCredits } from '../services/credit.service.js';
import { generateSpeech } from '../services/gemini.service.js';
import { synthesizeEdgeSpeech, DEFAULT_EDGE_VOICE } from '../services/edgeTts.service.js';
import {
  selectBankQuestions,
  sanitizeQuestionForClient,
} from '../services/interviewBank.service.js';
import {
  RUBRIC_VERSION,
  PROMPT_VERSION,
  getAnchorDimensions,
  getPhaseTemplate,
} from '../services/interviewRubrics.js';
import {
  computeAllowedActions,
  next as orchestrateNext,
} from '../services/interviewOrchestrator.js';
import { computeReport } from '../services/interviewScorer.js';
import {
  planInterviewGaps,
  analyzeAndStreamTurn,
  streamClarification,
  gradeInterviewSession,
} from '../agents/interview.agent.js';
import { logger } from '../utils/logger.js';

function sanitizeSessionForClient(sessionDoc, blueprintDoc) {
  const obj = sessionDoc.toObject ? sessionDoc.toObject() : { ...sessionDoc };
  delete obj.blueprint;

  const questions = blueprintDoc?.questions || [];
  const activeRaw =
    obj.engineVersion === 2 &&
    ['live', 'in_progress'].includes(obj.status) &&
    obj.state &&
    obj.state.phase !== 'wrapup'
      ? questions[obj.state.qIndex]
      : null;

  const ledgerEntry = activeRaw
    ? (obj.ledger || []).find((l) => l.qId === activeRaw.id)
    : null;

  const phases = getPhaseTemplate(obj.interviewType || 'role_qa').map((p) => ({
    id: p.id,
    label: p.label,
    scored: p.scored,
    count: p.count,
  }));

  return {
    ...obj,
    phases,
    activeQuestion: sanitizeQuestionForClient(activeRaw),
    activeHintsUsed: ledgerEntry?.hintLevels || [],
    totalQuestions: questions.length || obj.messages?.length || 0,
  };
}

function buildSimulatedTurnAnalysis({ question, content, allowedActions }) {
  const words = String(content || '').trim().split(/\s+/).filter(Boolean);
  const lower = String(content || '').toLowerCase();

  if (/\b(i don'?t know|idk|no idea|not sure|pass)\b/i.test(lower)) {
    return {
      intent: 'answer',
      marks: (question.keypoints || []).map((k) => ({ id: k.id, quote: '', mark: 'missed' })),
      action: allowedActions.includes('NUDGE') ? 'NUDGE' : 'NEXT',
      targetKeypoint: question.keypoints?.[0]?.id || null,
      say: '',
    };
  }

  // Simulate realistic partial/met coverage using keyword overlap with rubric checkpoints
  const marks = (question.keypoints || []).map((kp) => {
    const kpTokens = kp.text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 4);
    const hits = kpTokens.filter((t) => lower.includes(t));
    if (hits.length >= 2 || (words.length >= 25 && hits.length >= 1)) {
      const snippet = content.trim().split(/[.!?]/)[0]?.slice(0, 120) || content.trim().slice(0, 120);
      return { id: kp.id, quote: snippet, mark: 'met' };
    }
    if (hits.length === 1 || words.length >= 10) {
      const snippet = content.trim().slice(0, 120);
      return { id: kp.id, quote: snippet, mark: 'partial' };
    }
    return { id: kp.id, quote: '', mark: 'missed' };
  });

  const action = allowedActions.includes('PROBE') ? 'PROBE' : 'NEXT';
  return {
    intent: 'answer',
    marks,
    action,
    targetKeypoint: marks.find((m) => m.mark !== 'met')?.id || null,
    say: '',
  };
}

function buildSimulatedGradeOutput({ session, blueprint }) {
  const anchorDimensions = getAnchorDimensions(session.interviewType, session.difficulty);
  const ledgerByQ = new Map((session.ledger || []).map((l) => [l.qId, l]));
  const turnsByQ = new Map();

  for (const t of session.turns || []) {
    if (t.who !== 'user') continue;
    if (!turnsByQ.has(t.qId)) turnsByQ.set(t.qId, []);
    turnsByQ.get(t.qId).push(t);
  }

  const questions = (blueprint?.questions || []).map((q) => {
    const entry = ledgerByQ.get(q.id);
    const userTurns = turnsByQ.get(q.id) || [];
    const firstTurn = userTurns[0];
    const quoteSample = firstTurn?.text ? firstTurn.text.trim().slice(0, 110) : '';

    const marks = (q.keypoints || []).map((kp) => {
      const mark = entry?.marks?.[kp.id] || (quoteSample ? 'partial' : 'missed');
      return {
        id: kp.id,
        turnId: firstTurn?.turnId || '',
        quote: mark === 'missed' ? '' : quoteSample,
        mark,
      };
    });

    const anchorLevel = entry?.outcome === 'answered' ? (quoteSample.split(/\s+/).length >= 18 ? 3 : 2) : 1;

    return {
      qId: q.id,
      marks,
      redFlags: [],
      anchors: anchorDimensions.map((dim) => ({
        dimension: dim,
        quote: quoteSample,
        level: anchorLevel,
      })),
      missing: marks
        .filter((m) => m.mark !== 'met')
        .map((m) => q.keypoints.find((k) => k.id === m.id)?.text)
        .filter(Boolean)
        .slice(0, 2),
      nextStep: `Practice explaining the core trade-offs for ${q.competency}.`,
    };
  });

  return {
    questions,
    summary: `Simulated evaluation complete for ${session.role} (${session.interviewType}). Quotes and anchor levels were calculated deterministically from your session turns.`,
  };
}

/**
 * Start a new Interview Engine v2 session (Bank-first blueprint, hidden from client).
 * POST /api/interview/start
 */
export const startInterview = asyncHandler(async (req, res) => {
  const {
    interviewType = 'role_qa',
    mode = 'strict',
    role,
    difficulty,
    topic,
    durationMinutes = 20,
    consentFlags = { useResume: false, useProjectFiles: false, usePastWeaknesses: false },
    model: requestedModel,
    isSimulation = false,
  } = req.body;

  const model = requestedModel || req.user.settings?.defaultModel || 'flash';
  const userId = req.user._id;

  // Exclude question IDs used in this user's last 3 v2 sessions
  const recentSessions = await InterviewSession.find({ userId, engineVersion: 2 })
    .select('+blueprint')
    .sort({ createdAt: -1 })
    .limit(3)
    .lean();

  const excludeIds = [];
  for (const s of recentSessions) {
    for (const q of s.blueprint?.questions || []) {
      if (q.id && !excludeIds.includes(q.id)) excludeIds.push(q.id);
    }
  }

  const bankResult = selectBankQuestions({
    interviewType,
    role,
    difficulty,
    excludeIds,
  });

  let finalQuestions = [...bankResult.questions];
  let tokensUsed = 0;
  let creditsDeducted = 0;
  let creditsRemaining = req.user.wallet?.creditsRemaining ?? 0;

  if (bankResult.missingSlots.length > 0 && !isSimulation) {
    const gapResult = await planInterviewGaps({
      interviewType,
      role,
      difficulty,
      topic,
      missingSlots: bankResult.missingSlots,
      model,
    });
    finalQuestions = [...finalQuestions, ...gapResult.questions];
    tokensUsed = gapResult.tokensUsed || 0;

    if (tokensUsed > 0) {
      const deduction = await deductCredits({
        userId,
        tokensUsed,
        feature: 'interview',
        model,
      });
      creditsDeducted = deduction.creditsDeducted;
      creditsRemaining = deduction.creditsRemaining;
    }
  } else if (bankResult.missingSlots.length > 0 && isSimulation) {
    // Offline deterministic filler for simulation of unbanked types (e.g., Custom Role / System Design)
    const fillers = bankResult.missingSlots.map((slot, idx) => ({
      id: `sim-${slot.phase}-${idx + 1}`,
      phase: slot.phase,
      competency: `${interviewType}.${slot.phase}`,
      difficulty: slot.difficulty,
      scored: slot.scored,
      spoken: `Walk me through your approach to ${slot.phase.replace(/_/g, ' ')} for ${role} focusing on ${topic}.`,
      screen: `Simulated prompt (${slot.phase}): Cover core requirements, trade-offs, and failure modes.`,
      keypoints: [
        { id: 'k1', tier: 'must', weight: 3, text: `Clear structured reasoning for ${slot.phase}` },
        { id: 'k2', tier: 'must', weight: 3, text: `Concrete technical trade-off tied to ${topic}` },
        { id: 'k3', tier: 'should', weight: 2, text: 'Notes at least one edge case or failure mode' },
      ],
      probes: {
        k1: 'Can you break that into concrete steps?',
        k2: 'What alternative did you reject and why?',
        k3: 'What breaks first under heavy load?',
      },
      stretch: 'How would your design change at 10x scale?',
      redFlags: ['Gives generic buzzwords with no concrete rationale'],
      modelAnswer: `Outline clear constraints for ${slot.phase}, justify your design against ${topic} alternatives, and highlight key edge cases.`,
      hints: ['Start with constraints.', 'Compare two concrete approaches.', 'Call out one failure mode.'],
      hintReveals: [[], ['k2'], ['k2', 'k3']],
      source: { type: 'bank', ref: 'sim-fixture', lines: '' },
    }));
    finalQuestions = [...finalQuestions, ...fillers];
  }

  // Order questions consistently by template phase order
  const phaseOrder = new Map(getPhaseTemplate(interviewType).map((p, idx) => [p.id, idx]));
  finalQuestions.sort(
    (a, b) => (phaseOrder.get(a.phase) ?? 99) - (phaseOrder.get(b.phase) ?? 99),
  );

  const firstQuestion = finalQuestions[0];
  const endsAt = new Date(Date.now() + durationMinutes * 60 * 1000);
  const initialDifficulty = bankResult.targetDifficulty;

  const ledger = finalQuestions.map((q) => ({
    qId: q.id,
    outcome: 'pending',
    marks: {},
    firstAttemptMarks: null,
    retried: false,
    hintLevels: [],
    nudged: false,
    probesUsed: 0,
    revealedKeypoints: [],
    promptInjectionFlag: false,
    clarifications: 0,
  }));

  const blueprint = {
    rubricProfileId: `${interviewType}_${difficulty}`,
    targetDifficulty: initialDifficulty,
    questions: finalQuestions,
  };

  const initialTurn = firstQuestion
    ? {
        turnId: `init-${Date.now()}`,
        qId: firstQuestion.id,
        who: 'assistant',
        kind: 'question',
        text: firstQuestion.spoken,
        inputMode: 'text',
        timestamp: new Date(),
      }
    : null;

  const session = await InterviewSession.create({
    userId,
    engineVersion: 2,
    interviewType,
    mode,
    role,
    difficulty,
    topic,
    status: 'live',
    version: 1,
    rubricVersion: RUBRIC_VERSION,
    promptVersion: PROMPT_VERSION,
    consentFlags: {
      useResume: Boolean(consentFlags?.useResume),
      useProjectFiles: Boolean(consentFlags?.useProjectFiles),
      usePastWeaknesses: Boolean(consentFlags?.usePastWeaknesses),
    },
    blueprint,
    state: {
      phase: firstQuestion?.phase || 'warmup',
      qIndex: 0,
      probes: 0,
      nudged: false,
      stretchUsed: false,
      turnsOnQuestion: 0,
      clarifyCount: 0,
      offTopicCount: 0,
      difficulty: initialDifficulty,
      maxDifficultyReached: initialDifficulty,
      strongStreak: 0,
      weakStreak: 0,
      lastCoverage: 0,
      endsAt,
      lastAck: '',
    },
    turns: initialTurn ? [initialTurn] : [],
    ledger,
    messages: firstQuestion
      ? [
          {
            role: 'assistant',
            content: firstQuestion.spoken,
            requiresCode: Boolean(firstQuestion.code),
            suggestedLanguage: firstQuestion.code?.language || null,
            starterCode: firstQuestion.code?.starterCode || null,
            tokensUsed,
            timestamp: new Date(),
          },
        ]
      : [],
    totalTokensUsed: tokensUsed,
    isSimulation: Boolean(isSimulation),
  });

  const safeSession = sanitizeSessionForClient(session, blueprint);

  res.status(201).json({
    data: {
      session: safeSession,
      creditsDeducted,
      creditsRemaining,
    },
    session: safeSession,
    creditsDeducted,
    creditsRemaining,
  });
});

/**
 * Single streamed structured TURN handler (`POST /api/interview/:id/respond`).
 * Supports idempotent `turnId`, 0-token `skip`/`repeat`, optimistic `version` locking,
 * and typed SSE events: `status`, `state`, `say`, `question`, `coach`, `done`, `error`.
 */
export const respondInterview = async (req, res) => {
  const { id } = req.params;
  const {
    turnId: rawTurnId,
    action: reqAction = 'answer',
    content = '',
    codeSolution = '',
    language = '',
    inputMode = 'text',
    runResult = null,
    model: requestedModel,
  } = req.body;

  const model = requestedModel || req.user.settings?.defaultModel || 'flash';
  const userId = req.user._id;
  const turnId = rawTurnId || `turn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  let sseStarted = false;

  try {
    const session = await InterviewSession.findOne({ _id: id, userId }).select('+blueprint');
    if (!session) {
      throw new ApiError(404, 'INTERVIEW_NOT_FOUND', 'Interview session not found');
    }

    if (['completed', 'graded'].includes(session.status)) {
      throw new ApiError(400, 'INTERVIEW_COMPLETED', 'Interview session is already completed');
    }

    const blueprint = session.blueprint;
    if (!blueprint || !blueprint.questions?.length) {
      throw new ApiError(400, 'LEGACY_SESSION', 'This older session uses v1 format. Start a new interview session.');
    }

    // Idempotency: ignore duplicate turnId resubmissions cleanly
    const existingTurn = (session.turns || []).find(
      (t) => t.turnId === turnId && t.who === 'user',
    );
    if (existingTurn) {
      setupSse(res);
      sseStarted = true;
      const safe = sanitizeSessionForClient(session, blueprint);
      sendSse(res, 'state', {
        phase: session.state.phase,
        qIndex: session.state.qIndex,
        activeQuestion: safe.activeQuestion,
        duplicate: true,
      });
      sendSse(res, 'done', {
        session: safe,
        duplicate: true,
        tokensUsed: 0,
        creditsDeducted: 0,
        creditsRemaining: req.user.wallet?.creditsRemaining ?? 0,
      });
      closeSse(res);
      return;
    }

    const currentQ = blueprint.questions[session.state.qIndex];
    if (!currentQ) {
      throw new ApiError(400, 'INTERVIEW_WRAPPED', 'All planned questions are complete. Please conclude to view your report.');
    }

    setupSse(res);
    sseStarted = true;

    let isClientConnected = true;
    req.on('close', () => {
      isClientConnected = false;
    });

    const userSubmissionText =
      reqAction === 'skip'
        ? '[Skipped question]'
        : reqAction === 'repeat'
          ? '[Requested repeat]'
          : content.trim();

    const userTurn = {
      turnId,
      qId: currentQ.id,
      who: 'user',
      kind: reqAction === 'skip' ? 'skip' : reqAction === 'repeat' ? 'repeat' : 'answer',
      text: userSubmissionText,
      code: codeSolution || '',
      language: language || '',
      inputMode,
      runResult: runResult || null,
      timestamp: new Date(),
    };

    const updatedTurns = [...(session.turns || []), userTurn];

    // Store self-run test result on the question ledger (if JavaScript sandbox executed)
    const ledgerCopy = (session.ledger || []).map((e) => ({
      ...e,
      marks: { ...(e.marks || {}) },
      hintLevels: [...(e.hintLevels || [])],
      revealedKeypoints: [...(e.revealedKeypoints || [])],
    }));
    const activeLedger = ledgerCopy.find((l) => l.qId === currentQ.id);
    if (activeLedger && runResult && reqAction === 'answer') {
      activeLedger.runResult = runResult;
    }

    let analysis = null;
    let streamedSay = '';
    let tokensUsed = 0;
    let usedZeroTokenShortcut = false;

    if (reqAction === 'skip' || reqAction === 'repeat') {
      usedZeroTokenShortcut = true;
      analysis = {
        intent: reqAction,
        marks: [],
        action: reqAction === 'skip' ? 'NEXT' : 'REPEAT',
        targetKeypoint: null,
        say: '',
        candidateText: '',
      };
    } else {
      const allowedActions = computeAllowedActions(session.state, blueprint, Date.now());
      const qThread = updatedTurns.filter((t) => t.qId === currentQ.id);

      if (session.isSimulation || req.body?.isSimulation) {
        sendSse(res, 'status', { stage: 'analyzing' });
        analysis = {
          ...buildSimulatedTurnAnalysis({ question: currentQ, content: userSubmissionText, allowedActions }),
          candidateText: `${userSubmissionText} ${codeSolution}`.trim(),
        };
      } else {
        sendSse(res, 'status', { stage: 'analyzing' });
        const result = await analyzeAndStreamTurn({
          mode: session.mode || 'strict',
          question: currentQ,
          thread: qThread,
          latestCode: codeSolution,
          testSummary: runResult,
          allowedActions,
          inputMode,
          model,
          isConnected: () => isClientConnected,
          onSayDelta: (delta) => {
            if (isClientConnected) {
              sendSse(res, 'say', { text: delta });
            }
          },
        });
        analysis = {
          ...result.analysis,
          candidateText: `${userSubmissionText} ${codeSolution}`.trim(),
        };
        streamedSay = result.streamedSay || '';
        tokensUsed = result.tokensUsed || 0;
      }
    }

    // Apply pure deterministic orchestrator rules
    const decision = orchestrateNext(
      session.state.toObject ? session.state.toObject() : session.state,
      ledgerCopy,
      analysis,
      blueprint,
      {
        nowMs: Date.now(),
        mode: session.mode || 'strict',
        interviewType: session.interviewType || 'role_qa',
      },
    );

    // Build canonical assistant turn text (discard streamed `say` if code overrode the action)
    const assistantText = decision.spoken;
    const assistantTurn = {
      turnId: `asst-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      qId: decision.activeQuestion?.id || currentQ.id,
      who: 'assistant',
      kind:
        decision.action === 'WRAP'
          ? 'wrap'
          : decision.action === 'NEXT'
            ? 'question'
            : decision.action.toLowerCase(),
      text: assistantText,
      inputMode: 'text',
      timestamp: new Date(),
    };

    if (decision.usedFallbackLine || !streamedSay) {
      sendSse(res, 'question', {
        text: assistantText,
        replaceText: Boolean(streamedSay),
        action: decision.action,
      });
    }

    if (decision.coachCard) {
      sendSse(res, 'coach', decision.coachCard);
    }

    const nextActiveSafe = sanitizeQuestionForClient(decision.activeQuestion);

    // Persist state with optimistic lock guard on `version`
    const nextVersion = (session.version || 0) + 1;
    const updateFilter = { _id: id, userId, version: session.version || 0 };
    const updatedDoc = await InterviewSession.findOneAndUpdate(
      updateFilter,
      {
        $set: {
          version: nextVersion,
          state: decision.nextState,
          ledger: decision.nextLedger,
          currentCodeSolution: codeSolution || session.currentCodeSolution || '',
          currentCodeLanguage: language || session.currentCodeLanguage || 'javascript',
          currentQuestionNumber: decision.nextState.qIndex + 1,
        },
        $push: {
          turns: { $each: [userTurn, assistantTurn] },
          messages: {
            $each: [
              {
                role: 'user',
                content: codeSolution
                  ? `${userSubmissionText}\n\n\`\`\`${language || 'javascript'}\n${codeSolution.trim()}\n\`\`\``
                  : userSubmissionText,
                tokensUsed: 0,
                timestamp: userTurn.timestamp,
              },
              {
                role: 'assistant',
                content: assistantText,
                requiresCode: Boolean(nextActiveSafe?.hasCode),
                suggestedLanguage: nextActiveSafe?.code?.language || null,
                starterCode: nextActiveSafe?.code?.starterCode || null,
                tokensUsed,
                timestamp: assistantTurn.timestamp,
              },
            ],
          },
        },
        $inc: { totalTokensUsed: tokensUsed },
      },
      { new: true },
    );

    if (!updatedDoc) {
      throw new ApiError(409, 'SESSION_CONFLICT', 'Interview state changed concurrently. Please refresh and retry.');
    }

    let creditsDeducted = 0;
    let creditsRemaining = req.user.wallet?.creditsRemaining ?? 0;

    if (!usedZeroTokenShortcut && tokensUsed > 0) {
      const deduction = await deductCredits({
        userId,
        tokensUsed,
        feature: 'interview',
        model,
      });
      creditsDeducted = deduction.creditsDeducted;
      creditsRemaining = deduction.creditsRemaining;
    }

    const safeSession = sanitizeSessionForClient(updatedDoc, blueprint);

    sendSse(res, 'state', {
      phase: decision.nextState.phase,
      qIndex: decision.nextState.qIndex,
      action: decision.action,
      wrapped: decision.wrapped,
      activeQuestion: nextActiveSafe,
      activeHintsUsed: safeSession.activeHintsUsed,
      difficulty: decision.nextState.difficulty,
    });

    sendSse(res, 'done', {
      session: safeSession,
      action: decision.action,
      spoken: assistantText,
      coachCard: decision.coachCard,
      wrapped: decision.wrapped,
      activeQuestion: nextActiveSafe,
      tokensUsed,
      creditsDeducted,
      creditsRemaining,
    });

    closeSse(res);
  } catch (error) {
    logger.error({ error: error.message }, 'Error in respondInterview SSE stream');

    const cleanMessage =
      error.message?.includes('high demand') ||
      error.message?.includes('503') ||
      error.message?.includes('UNAVAILABLE')
        ? 'The interview model is currently experiencing high demand. Please try again shortly.'
        : error.message || 'An error occurred while processing interview turn';

    if (sseStarted) {
      sendSse(res, 'error', {
        code: error.code || 'INTERVIEW_STREAM_ERROR',
        message: cleanMessage,
      });
      closeSse(res);
    } else {
      res.status(error.statusCode || 500).json({
        error: {
          code: error.code || 'INTERVIEW_ERROR',
          message: cleanMessage,
          details: null,
        },
      });
    }
  }
};

/**
 * Serve pre-written blueprint hints L1–L3 at ZERO tokens and ZERO credits.
 * Strict mode allows L1–L2 only; Coach mode allows L1–L3.
 * POST /api/interview/:id/hint
 */
export const requestInterviewHint = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { level } = req.body;
  const userId = req.user._id;

  const session = await InterviewSession.findOne({ _id: id, userId }).select('+blueprint');
  if (!session) {
    throw new ApiError(404, 'INTERVIEW_NOT_FOUND', 'Interview session not found');
  }

  const maxAllowed = session.mode === 'coach' ? 3 : 2;
  if (level > maxAllowed) {
    throw new ApiError(
      403,
      'HINT_LEVEL_LOCKED',
      `Hint level ${level} is only available in Coach mode.`,
    );
  }

  const currentQ = session.blueprint?.questions?.[session.state?.qIndex || 0];
  if (!currentQ) {
    throw new ApiError(400, 'NO_ACTIVE_QUESTION', 'No active question to hint.');
  }

  const hintText = currentQ.hints?.[level - 1] || '';
  const reveals = currentQ.hintReveals?.[level - 1] || [];

  const entry = (session.ledger || []).find((l) => l.qId === currentQ.id);
  if (entry) {
    if (!entry.hintLevels.includes(level)) {
      entry.hintLevels.push(level);
    }
    entry.revealedKeypoints = Array.from(new Set([...(entry.revealedKeypoints || []), ...reveals]));
    session.markModified('ledger');
    await session.save();
  }

  res.json({
    data: {
      level,
      hint: hintText,
      hintsUsed: entry?.hintLevels || [level],
      creditsDeducted: 0,
    },
    level,
    hint: hintText,
    hintsUsed: entry?.hintLevels || [level],
    creditsDeducted: 0,
  });
});

/**
 * Narrow rubric-free clarification stream (POST /api/interview/:id/clarify).
 * Never sees keypoints, hints, or modelAnswer. Does NOT advance qIndex or probes.
 */
export const clarifyInterviewQuestion = async (req, res) => {
  const { id } = req.params;
  const { query, model: requestedModel, isSimulation = false } = req.body;
  const model = requestedModel || req.user.settings?.defaultModel || 'flash';
  const userId = req.user._id;

  let sseStarted = false;

  try {
    const session = await InterviewSession.findOne({ _id: id, userId }).select('+blueprint');
    if (!session) {
      throw new ApiError(404, 'INTERVIEW_NOT_FOUND', 'Interview session not found');
    }

    const currentQ = session.blueprint?.questions?.[session.state?.qIndex || 0];
    if (!currentQ) {
      throw new ApiError(400, 'NO_ACTIVE_QUESTION', 'No active question to clarify.');
    }

    setupSse(res);
    sseStarted = true;

    let isClientConnected = true;
    req.on('close', () => {
      isClientConnected = false;
    });

    let fullText = '';
    let tokensUsed = 0;

    if (session.isSimulation || isSimulation || req.headers['x-simulation'] === 'true') {
      const simReply = 'Focus directly on the core constraint stated in the question. Keep your explanation concrete and under a minute.';
      fullText = simReply;
      sendSse(res, 'token', { text: simReply });
    } else {
      const stream = streamClarification({
        questionSpoken: currentQ.spoken,
        questionScreen: currentQ.screen || '',
        candidateQuery: query,
        model,
      });

      for await (const chunk of stream) {
        if (!isClientConnected) break;
        if (chunk.text) {
          fullText += chunk.text;
          sendSse(res, 'token', { text: chunk.text });
        }
        if (chunk.usageMetadata?.totalTokenCount) {
          tokensUsed = chunk.usageMetadata.totalTokenCount;
        }
      }
    }

    const userMsg = { role: 'user', content: query, hintLevel: 'clarify', timestamp: new Date() };
    const asstMsg = { role: 'assistant', content: fullText, hintLevel: 'clarify', timestamp: new Date() };
    session.buddyMessages.push(userMsg, asstMsg);
    session.totalTokensUsed = (session.totalTokensUsed || 0) + tokensUsed;
    await session.save();

    let creditsDeducted = 0;
    let creditsRemaining = req.user.wallet?.creditsRemaining ?? 0;
    if (tokensUsed > 0) {
      const deduction = await deductCredits({
        userId,
        tokensUsed,
        feature: 'interview',
        model,
      });
      creditsDeducted = deduction.creditsDeducted;
      creditsRemaining = deduction.creditsRemaining;
    }

    sendSse(res, 'done', {
      message: asstMsg,
      tokensUsed,
      creditsDeducted,
      creditsRemaining,
    });
    closeSse(res);
  } catch (error) {
    logger.error({ error: error.message }, 'Error in clarifyInterviewQuestion');
    if (sseStarted) {
      sendSse(res, 'error', {
        code: error.code || 'CLARIFY_ERROR',
        message: error.message || 'Failed to clarify question',
      });
      closeSse(res);
    } else {
      res.status(error.statusCode || 500).json({
        error: {
          code: error.code || 'CLARIFY_ERROR',
          message: error.message || 'Failed to clarify question',
        },
      });
    }
  }
};

// Backward-compatible alias for legacy POST /api/interview/:id/buddy
export const askInterviewBuddy = clarifyInterviewQuestion;

async function runGradingAndArchive({ session, blueprint, userId, req }) {
  const anchorDimensions = getAnchorDimensions(session.interviewType, session.difficulty);
  const ledgerByQ = new Map((session.ledger || []).map((l) => [l.qId, l]));

  // De-contaminated payload: ONLY rubrics + candidate turns + probes count + test results
  const questionsPayload = (blueprint?.questions || []).map((q) => {
    const entry = ledgerByQ.get(q.id);
    const candidateTurns = (session.turns || [])
      .filter((t) => t.who === 'user' && t.qId === q.id && t.kind === 'answer')
      .map((t) => ({
        turnId: t.turnId,
        inputMode: t.inputMode || 'text',
        text: t.text,
        code: t.code || '',
      }));

    return {
      qId: q.id,
      phase: q.phase,
      scored: q.scored !== false,
      rubric: {
        keypoints: (q.keypoints || []).map((k) => ({ id: k.id, tier: k.tier, text: k.text })),
        redFlags: q.redFlags || [],
      },
      probesAsked: entry?.probesUsed || 0,
      candidateTurns,
      testResult: entry?.runResult || null,
    };
  });

  // Ensure any unanswered pending slots are marked not_reached before scoring
  for (const entry of session.ledger || []) {
    if (entry.outcome === 'pending') {
      entry.outcome = 'not_reached';
    }
  }

  let gradeOutput;
  let tokensUsed = 0;
  let graderModel = 'simulation';
  let creditsDeducted = 0;
  let creditsRemaining = req.user.wallet?.creditsRemaining ?? 0;

  if (session.isSimulation || req.body?.isSimulation) {
    gradeOutput = buildSimulatedGradeOutput({ session, blueprint });
  } else {
    session.status = 'grading';
    session.gradingError = '';
    await session.save();

    try {
      const result = await gradeInterviewSession({
        questionsPayload,
        anchorDimensions,
        role: session.role,
        interviewType: session.interviewType,
        difficulty: session.difficulty,
      });
      gradeOutput = result.gradeOutput;
      tokensUsed = result.tokensUsed || 0;
      graderModel = result.graderModel;
    } catch (err) {
      session.status = 'grading';
      session.gradingError = err.message || 'Grading failed. Please retry.';
      await session.save();
      throw err;
    }

    if (tokensUsed > 0) {
      const deduction = await deductCredits({
        userId,
        tokensUsed,
        feature: 'interview',
        model: 'flash',
      });
      creditsDeducted = deduction.creditsDeducted;
      creditsRemaining = deduction.creditsRemaining;
    }
  }

  const report = computeReport({
    session,
    blueprint,
    gradeOutput,
    graderModel,
  });

  session.scorecard = report;
  session.graderModel = graderModel;
  session.status = report.isIncomplete ? 'incomplete' : 'graded';
  session.gradingError = '';
  session.totalTokensUsed = (session.totalTokensUsed || 0) + tokensUsed;
  session.markModified('ledger');
  session.markModified('scorecard');
  await session.save();

  let libraryItem = null;
  if (!report.isIncomplete) {
    const cleanTags = Array.from(
      new Set([
        session.role.toLowerCase(),
        session.interviewType,
        session.mode,
        'interview',
        ...(session.isSimulation ? ['simulation'] : []),
        ...(report.recommendedTopics || []).map((t) => t.toLowerCase()),
      ]),
    ).slice(0, 5);

    libraryItem = await LibraryItem.create({
      userId,
      type: 'interview',
      title: `Mock Interview: ${session.role} (${session.topic})${session.isSimulation ? ' [Simulation]' : ''}`,
      summary: report.summary,
      tags: cleanTags,
      role: session.role,
      difficulty: session.difficulty,
      topic: session.topic,
      scorecard: report,
      transcript: (session.turns || []).map((t) => ({
        role: t.who === 'assistant' ? 'assistant' : 'user',
        content: t.text,
        timestamp: t.timestamp,
      })),
    });
  }

  const safeSession = sanitizeSessionForClient(session, blueprint);
  return { safeSession, libraryItem, creditsDeducted, creditsRemaining };
}

/**
 * Conclude interview, run de-contaminated Flash-Lite grading, compute Report v2 deterministically.
 * POST /api/interview/:id/conclude
 */
export const concludeInterview = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const userId = req.user._id;

  const session = await InterviewSession.findOne({ _id: id, userId }).select('+blueprint');
  if (!session) {
    throw new ApiError(404, 'INTERVIEW_NOT_FOUND', 'Interview session not found');
  }

  if (['completed', 'graded', 'incomplete'].includes(session.status) && session.scorecard) {
    const safeSession = sanitizeSessionForClient(session, session.blueprint);
    return res.json({
      data: {
        session: safeSession,
        libraryItem: null,
        creditsDeducted: 0,
        creditsRemaining: req.user.wallet?.creditsRemaining ?? 0,
      },
      session: safeSession,
      libraryItem: null,
      creditsDeducted: 0,
      creditsRemaining: req.user.wallet?.creditsRemaining ?? 0,
    });
  }

  if (!session.blueprint?.questions?.length) {
    throw new ApiError(400, 'LEGACY_SESSION', 'Legacy v1 sessions cannot be re-graded with Report v2.');
  }

  const { safeSession, libraryItem, creditsDeducted, creditsRemaining } =
    await runGradingAndArchive({
      session,
      blueprint: session.blueprint,
      userId,
      req,
    });

  res.json({
    data: {
      session: safeSession,
      libraryItem,
      creditsDeducted,
      creditsRemaining,
      isIncomplete: Boolean(safeSession.scorecard?.isIncomplete),
    },
    session: safeSession,
    libraryItem,
    creditsDeducted,
    creditsRemaining,
    isIncomplete: Boolean(safeSession.scorecard?.isIncomplete),
  });
});

/**
 * Retry grading cleanly for a session stuck in `status: 'grading'`.
 * POST /api/interview/:id/retry-grade
 */
export const retryGradeInterview = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const userId = req.user._id;

  const session = await InterviewSession.findOne({ _id: id, userId }).select('+blueprint');
  if (!session) {
    throw new ApiError(404, 'INTERVIEW_NOT_FOUND', 'Interview session not found');
  }

  if (session.status !== 'grading' && session.status !== 'live') {
    throw new ApiError(400, 'INVALID_STATE', 'Session is not awaiting grading.');
  }

  const { safeSession, libraryItem, creditsDeducted, creditsRemaining } =
    await runGradingAndArchive({
      session,
      blueprint: session.blueprint,
      userId,
      req,
    });

  res.json({
    data: {
      session: safeSession,
      libraryItem,
      creditsDeducted,
      creditsRemaining,
    },
    session: safeSession,
    libraryItem,
    creditsDeducted,
    creditsRemaining,
  });
});

/**
 * List all interview sessions for the logged in user (never leaks blueprint).
 * GET /api/interview
 */
export const getInterviews = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const sessions = await InterviewSession.find({ userId })
    .select('-blueprint')
    .sort({ createdAt: -1 });

  res.json({
    data: {
      interviews: sessions,
    },
    interviews: sessions,
  });
});

/**
 * Get single interview session by ID (never leaks blueprint).
 * GET /api/interview/:id
 */
export const getInterviewById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const userId = req.user._id;

  const session = await InterviewSession.findOne({ _id: id, userId }).select('+blueprint');
  if (!session) {
    throw new ApiError(404, 'INTERVIEW_NOT_FOUND', 'Interview session not found');
  }

  const safeSession = sanitizeSessionForClient(session, session.blueprint);

  res.json({
    data: {
      interview: safeSession,
    },
    interview: safeSession,
  });
});

/**
 * Synthesize interview speech using Microsoft Edge Neural TTS or Gemini 3.8 Flash-Lite TTS.
 * POST /api/interview/tts
 */
export const synthesizeInterviewSpeech = asyncHandler(async (req, res) => {
  const {
    text,
    engine = 'edge',
    voice,
    style = 'professional and engaging interviewer',
    isSimulation = false,
  } = req.body;
  const userId = req.user._id;

  if (isSimulation) {
    return res.status(204).end();
  }

  if (engine === 'edge') {
    const edgeVoice = voice && voice !== 'Kore' ? voice : DEFAULT_EDGE_VOICE;
    const { audioBuffer, mimeType, voice: usedVoice } = await synthesizeEdgeSpeech({
      text,
      voice: edgeVoice,
    });

    const creditsRemaining = req.user.wallet?.creditsRemaining ?? 0;

    res.set('Content-Type', mimeType || 'audio/mpeg');
    res.set('Content-Length', String(audioBuffer.length));
    res.set('X-Engine', 'edge');
    res.set('X-Voice', usedVoice);
    res.set('X-Credits-Remaining', String(creditsRemaining));
    res.set('X-Credits-Deducted', '0');
    res.set('X-Tokens-Used', '0');

    return res.send(audioBuffer);
  }

  const geminiVoice = voice || 'Kore';
  const { audioBuffer, mimeType, totalTokens } = await generateSpeech({
    text,
    voice: geminiVoice,
    style,
  });

  let creditsDeducted = 0;
  let creditsRemaining = req.user.wallet?.creditsRemaining ?? 0;
  let usageLogId = null;

  if (totalTokens > 0) {
    const deduction = await deductCredits({
      userId,
      tokensUsed: totalTokens,
      feature: 'interview',
      model: 'tts',
    });
    creditsDeducted = deduction.creditsDeducted;
    creditsRemaining = deduction.creditsRemaining;
    usageLogId = deduction.usageLogId;
  }

  res.set('Content-Type', mimeType || 'audio/wav');
  res.set('Content-Length', String(audioBuffer.length));
  res.set('X-Engine', 'gemini');
  res.set('X-Voice', geminiVoice);
  res.set('X-Credits-Remaining', String(creditsRemaining));
  res.set('X-Credits-Deducted', String(creditsDeducted));
  res.set('X-Tokens-Used', String(totalTokens));
  if (usageLogId) {
    res.set('X-Usage-Log-Id', String(usageLogId));
  }

  return res.send(audioBuffer);
});
