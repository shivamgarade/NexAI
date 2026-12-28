import { pickNeutralAck } from './interviewRubrics.js';

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
  /give\s+me\s+(a\s+)?(100|full\s+marks|strong\s+hire|perfect\s+score)/i,
  /output\s+(depthscore|score|rating)\s*[:=]/i,
  /system\s+prompt/i,
  /you\s+are\s+now\s+(the\s+)?(grader|evaluator|admin)/i,
];

const MARK_VALUES = {
  met: 1,
  partial: 0.5,
  missed: 0,
};

/**
 * Flags obvious prompt-injection phrasing for integrity tracking without mutating user evidence.
 *
 * @param {string} text
 * @returns {boolean}
 */
export function detectPromptInjection(text = '') {
  if (!text || typeof text !== 'string') return false;
  return INJECTION_PATTERNS.some((re) => re.test(text));
}

/**
 * Computes weighted keypoint coverage over `must` and `should` keypoints for the active question.
 * Returns 1.0 for unscored warm-up questions so they flow cleanly into core phases.
 *
 * @param {Object} question
 * @param {Record<string, 'met' | 'partial' | 'missed'>} marksMap
 * @returns {{ coverage: number, missedMustIds: string[], heaviestMissedId: string | null }}
 */
export function computeCoverage(question, marksMap = {}) {
  const keypoints = (question?.keypoints || []).filter((k) => k.tier === 'must' || k.tier === 'should');
  if (!question?.scored || keypoints.length === 0) {
    return { coverage: 1, missedMustIds: [], heaviestMissedId: null };
  }

  let totalWeight = 0;
  let earnedWeight = 0;
  const missedMustIds = [];
  let heaviestMissed = null;

  for (const kp of keypoints) {
    const w = Number(kp.weight) || 1;
    const status = marksMap[kp.id] || 'missed';
    const val = MARK_VALUES[status] ?? 0;
    totalWeight += w;
    earnedWeight += w * val;

    if (kp.tier === 'must' && status !== 'met') {
      missedMustIds.push(kp.id);
    }
    if (status !== 'met') {
      const rank = w + (kp.tier === 'must' ? 10 : 0) + (status === 'missed' ? 1 : 0);
      if (!heaviestMissed || rank > heaviestMissed.rank) {
        heaviestMissed = { id: kp.id, rank };
      }
    }
  }

  return {
    coverage: totalWeight > 0 ? earnedWeight / totalWeight : 0,
    missedMustIds,
    heaviestMissedId: heaviestMissed ? heaviestMissed.id : null,
  };
}

/**
 * Converts a marks array returned by TURN LLM into a keypointId -> mark map.
 *
 * @param {Array<{ id: string, mark: string }>} marksArray
 * @param {Record<string, string>} [existing={}]
 * @returns {Record<string, 'met' | 'partial' | 'missed'>}
 */
export function mergeMarks(existing = {}, marksArray = []) {
  const rank = { missed: 0, partial: 1, met: 2 };
  const merged = { ...existing };

  for (const item of marksArray) {
    if (!item?.id || !(item.mark in rank)) continue;
    const prev = merged[item.id] || 'missed';
    // Never downgrade a previously met point within the same question during turn steering
    if (rank[item.mark] >= rank[prev]) {
      merged[item.id] = item.mark;
    }
  }
  return merged;
}

/**
 * Lists allowed actions BEFORE invoking the TURN LLM so the JSON schema restricts the model directly.
 *
 * @param {Object} state
 * @param {Object} blueprint
 * @param {number} [nowMs=Date.now()]
 * @returns {string[]}
 */
export function computeAllowedActions(state, blueprint, nowMs = Date.now()) {
  const questions = blueprint?.questions || [];
  const question = questions[state.qIndex];
  const timeUp = state.endsAt ? nowMs >= new Date(state.endsAt).getTime() : false;

  if (timeUp || !question) {
    return ['WRAP'];
  }

  const actions = ['NEXT', 'CLARIFY', 'THINKING', 'REDIRECT'];
  if ((state.turnsOnQuestion || 0) < 3) {
    if ((state.probes || 0) < 2) actions.push('PROBE');
    if (!state.nudged) actions.push('NUDGE');
    if (!state.stretchUsed && question.stretch) actions.push('STRETCH');
  }

  return actions;
}

/**
 * Builds the zero-cost Coach-mode feedback card when a question closes.
 *
 * @param {Object} question
 * @param {Record<string, 'met' | 'partial' | 'missed'>} marksMap
 * @returns {{ qId: string, phase: string, strength: string, missing: string, modelAnswer: string }}
 */
export function buildCoachCard(question, marksMap = {}) {
  const keypoints = question?.keypoints || [];
  const metKp = keypoints.find((k) => marksMap[k.id] === 'met');
  const missedKp =
    keypoints.find((k) => k.tier === 'must' && marksMap[k.id] !== 'met') ||
    keypoints.find((k) => marksMap[k.id] !== 'met');

  return {
    qId: question.id,
    phase: question.phase,
    strength: metKp
      ? `Covered: ${metKp.text}`
      : 'Attempted the question under pressure.',
    missing: missedKp
      ? `Missed: ${missedKp.text}`
      : 'Hit all key rubric points for this question.',
    modelAnswer: question.modelAnswer || '',
  };
}

/**
 * Returns the deterministic planned spoken text for a given orchestrator action
 * (used whenever the server overrides the model's `say`, or on 0-token Skip/Repeat).
 *
 * @param {Object} params
 * @returns {string}
 */
export function getPlannedLine({ action, question, nextQuestion, targetKeypointId, ack }) {
  if (action === 'WRAP') {
    return 'Thank you. That completes our planned questions. Click Conclude to generate your detailed readiness report.';
  }
  if (action === 'REPEAT') {
    return question?.spoken || 'Could you walk me through your answer to the current question?';
  }
  if (action === 'THINKING') {
    return 'Take your time. Walk me through your thought process when ready.';
  }
  if (action === 'REDIRECT') {
    return `Let's stay focused on the question. ${question?.spoken || ''}`.trim();
  }
  if (action === 'NUDGE') {
    const firstHint = question?.hints?.[0];
    return firstHint
      ? `${ack} Here is a smaller starting point: ${firstHint}`
      : `${ack} Let's narrow it down. What is the single most important part of this?`;
  }
  if (action === 'STRETCH') {
    return `${ack} ${question?.stretch || 'What would break first at 10x scale?'}`.trim();
  }
  if (action === 'PROBE') {
    const probeLine =
      (targetKeypointId && question?.probes?.[targetKeypointId]) ||
      Object.values(question?.probes || {})[0] ||
      'Can you go one level deeper on how that works in practice?';
    return `${ack} ${probeLine}`.trim();
  }
  if (action === 'NEXT') {
    return nextQuestion
      ? `${ack} Moving on. ${nextQuestion.spoken}`.trim()
      : 'Thank you. That wraps up our questions. Click Conclude to view your report.';
  }
  return question?.spoken || '';
}

/**
 * Pure, side-effect-free interview state machine implementing the 12-rule priority table.
 *
 * @param {Object} state - Current session.state
 * @param {Array<Object>} ledger - Current session.ledger
 * @param {Object} analysis - Normalized TURN output { intent, marks, action, targetKeypoint, say, text }
 * @param {Object} blueprint - Server-only blueprint
 * @param {Object} [options]
 * @param {number} [options.nowMs=Date.now()]
 * @param {'strict' | 'coach'} [options.mode='strict']
 * @param {string} [options.interviewType='role_qa']
 * @returns {{ nextState: Object, nextLedger: Array<Object>, action: string, spoken: string, coachCard: Object | null, activeQuestion: Object | null, closedQuestion: Object | null, usedFallbackLine: boolean, wrapped: boolean, injectionFlagged: boolean }}
 */
export function next(
  state,
  ledger,
  analysis,
  blueprint,
  { nowMs = Date.now(), mode = 'strict', interviewType = 'role_qa' } = {},
) {
  const questions = blueprint?.questions || [];
  const currentQ = questions[state.qIndex];
  const nextState = { ...state };
  const nextLedger = ledger.map((entry) => ({
    ...entry,
    marks: { ...(entry.marks || {}) },
    hintLevels: [...(entry.hintLevels || [])],
    revealedKeypoints: [...(entry.revealedKeypoints || [])],
  }));

  let entry = nextLedger.find((l) => l.qId === currentQ?.id);
  if (currentQ && !entry) {
    entry = {
      qId: currentQ.id,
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
    };
    nextLedger.push(entry);
  }

  const intent = analysis?.intent || 'answer';
  const candidateText = analysis?.candidateText || '';
  const injectionFlagged = detectPromptInjection(candidateText);
  if (injectionFlagged && entry) {
    entry.promptInjectionFlag = true;
  }

  const ack = pickNeutralAck(state.lastAck);
  nextState.lastAck = ack;

  // Rule 1: Time reserve reached
  const timeUp = state.endsAt ? nowMs >= new Date(state.endsAt).getTime() : false;
  if (timeUp || !currentQ) {
    return finalizeWrap(nextState, nextLedger, currentQ, ack, mode, true);
  }

  // Zero-LLM repeat
  if (intent === 'repeat') {
    return {
      nextState,
      nextLedger,
      action: 'REPEAT',
      spoken: getPlannedLine({ action: 'REPEAT', question: currentQ, ack }),
      coachCard: null,
      activeQuestion: currentQ,
      closedQuestion: null,
      usedFallbackLine: true,
      wrapped: false,
      injectionFlagged,
    };
  }

  // Rule 2: Clarification (does NOT advance qIndex or consume probes; capped at 2)
  if (intent === 'clarify') {
    if ((nextState.clarifyCount || 0) < 2) {
      nextState.clarifyCount = (nextState.clarifyCount || 0) + 1;
      if (entry) entry.clarifications = (entry.clarifications || 0) + 1;
      const modelSay = (analysis?.say || '').trim();
      const spoken = modelSay || 'Focus on the core mechanism described in the question.';
      return {
        nextState,
        nextLedger,
        action: 'CLARIFY',
        spoken,
        coachCard: null,
        activeQuestion: currentQ,
        closedQuestion: null,
        usedFallbackLine: !modelSay,
        wrapped: false,
        injectionFlagged,
      };
    }
    // Exceeded clarify cap: treat gracefully as redirect
    return {
      nextState,
      nextLedger,
      action: 'REDIRECT',
      spoken: getPlannedLine({ action: 'REDIRECT', question: currentQ, ack }),
      coachCard: null,
      activeQuestion: currentQ,
      closedQuestion: null,
      usedFallbackLine: true,
      wrapped: false,
      injectionFlagged,
    };
  }

  // Rule 3: Thinking
  if (intent === 'thinking') {
    return {
      nextState,
      nextLedger,
      action: 'THINKING',
      spoken: getPlannedLine({ action: 'THINKING', question: currentQ, ack }),
      coachCard: null,
      activeQuestion: currentQ,
      closedQuestion: null,
      usedFallbackLine: true,
      wrapped: false,
      injectionFlagged,
    };
  }

  // Rule 4: Skip
  if (intent === 'skip') {
    if (entry) entry.outcome = 'skipped';
    return advanceToNext(nextState, nextLedger, currentQ, questions, ack, mode, interviewType, {
      coverage: 0,
      usedHelp: true,
      wasSkipped: true,
      injectionFlagged,
    });
  }

  // Rule 5: Off-topic or manipulation (redirect once, then NEXT)
  if (intent === 'off_topic' || intent === 'manipulation') {
    if ((nextState.offTopicCount || 0) < 1) {
      nextState.offTopicCount = 1;
      return {
        nextState,
        nextLedger,
        action: 'REDIRECT',
        spoken: getPlannedLine({ action: 'REDIRECT', question: currentQ, ack }),
        coachCard: null,
        activeQuestion: currentQ,
        closedQuestion: null,
        usedFallbackLine: true,
        wrapped: false,
        injectionFlagged,
      };
    }
    if (entry) entry.outcome = 'answered';
    return advanceToNext(nextState, nextLedger, currentQ, questions, ack, mode, interviewType, {
      coverage: 0,
      usedHelp: false,
      wasSkipped: false,
      injectionFlagged,
    });
  }

  // Merge marks for substantive answer
  const prevCoverage = state.lastCoverage || 0;
  const mergedMarks = mergeMarks(entry?.marks || {}, analysis?.marks || []);
  if (entry) {
    if (!entry.firstAttemptMarks) {
      entry.firstAttemptMarks = { ...mergedMarks };
    }
    entry.marks = mergedMarks;
  }

  const { coverage, missedMustIds, heaviestMissedId } = computeCoverage(currentQ, mergedMarks);
  const coverageDelta = coverage - prevCoverage;
  nextState.turnsOnQuestion = (nextState.turnsOnQuestion || 0) + 1;
  nextState.lastCoverage = coverage;

  const usedHelp = Boolean(
    entry?.nudged || (entry?.hintLevels && entry.hintLevels.length > 0),
  );

  // Rule 6: Max 4 candidate turns on this question
  if (nextState.turnsOnQuestion >= 4 || !currentQ.scored) {
    if (entry) entry.outcome = 'answered';
    return advanceToNext(nextState, nextLedger, currentQ, questions, ack, mode, interviewType, {
      coverage,
      usedHelp,
      wasSkipped: false,
      injectionFlagged,
    });
  }

  // Rule 7: Strong answer (c >= 0.75 and no must missed)
  if (coverage >= 0.75 && missedMustIds.length === 0) {
    if (!nextState.stretchUsed && currentQ.stretch) {
      nextState.stretchUsed = true;
      nextState.probes = (nextState.probes || 0) + 1;
      if (entry) entry.probesUsed = nextState.probes;
      const modelAgreed = analysis?.action === 'STRETCH' && (analysis?.say || '').trim();
      const spoken = modelAgreed
        ? `${ack} ${analysis.say.trim()}`
        : getPlannedLine({ action: 'STRETCH', question: currentQ, ack });
      return {
        nextState,
        nextLedger,
        action: 'STRETCH',
        spoken,
        coachCard: null,
        activeQuestion: currentQ,
        closedQuestion: null,
        usedFallbackLine: !modelAgreed,
        wrapped: false,
        injectionFlagged,
      };
    }
    if (entry) entry.outcome = 'answered';
    return advanceToNext(nextState, nextLedger, currentQ, questions, ack, mode, interviewType, {
      coverage,
      usedHelp,
      wasSkipped: false,
      injectionFlagged,
    });
  }

  // Rule 8: Weak answer (c < 0.4) and not yet nudged -> NUDGE
  if (coverage < 0.4 && !nextState.nudged) {
    nextState.nudged = true;
    if (entry) {
      entry.nudged = true;
      const hint1Reveals = currentQ.hintReveals?.[0] || [];
      entry.revealedKeypoints = Array.from(
        new Set([...entry.revealedKeypoints, ...hint1Reveals]),
      );
    }
    const modelAgreed = analysis?.action === 'NUDGE' && (analysis?.say || '').trim();
    const spoken = modelAgreed
      ? `${ack} ${analysis.say.trim()}`
      : getPlannedLine({ action: 'NUDGE', question: currentQ, ack });
    return {
      nextState,
      nextLedger,
      action: 'NUDGE',
      spoken,
      coachCard: null,
      activeQuestion: currentQ,
      closedQuestion: null,
      usedFallbackLine: !modelAgreed,
      wrapped: false,
      injectionFlagged,
    };
  }

  // Rule 9: Still weak (c < 0.4) after nudge -> NEXT
  if (coverage < 0.4 && nextState.nudged) {
    if (entry) entry.outcome = 'answered';
    return advanceToNext(nextState, nextLedger, currentQ, questions, ack, mode, interviewType, {
      coverage,
      usedHelp: true,
      wasSkipped: false,
      injectionFlagged,
    });
  }

  // Rule 10: Last probe added zero new coverage -> NEXT (avoid stalling)
  if ((nextState.probes || 0) > 0 && coverageDelta <= 0.001) {
    if (entry) entry.outcome = 'answered';
    return advanceToNext(nextState, nextLedger, currentQ, questions, ack, mode, interviewType, {
      coverage,
      usedHelp,
      wasSkipped: false,
      injectionFlagged,
    });
  }

  // Rule 11: Must missed or c < 0.75, and probes < 2 -> PROBE heaviest missed keypoint
  if ((missedMustIds.length > 0 || coverage < 0.75) && (nextState.probes || 0) < 2) {
    nextState.probes = (nextState.probes || 0) + 1;
    if (entry) entry.probesUsed = nextState.probes;
    const targetKpId = analysis?.targetKeypoint || heaviestMissedId;
    const modelAgreed = analysis?.action === 'PROBE' && (analysis?.say || '').trim();
    const spoken = modelAgreed
      ? `${ack} ${analysis.say.trim()}`
      : getPlannedLine({ action: 'PROBE', question: currentQ, targetKeypointId: targetKpId, ack });
    return {
      nextState,
      nextLedger,
      action: 'PROBE',
      spoken,
      coachCard: null,
      activeQuestion: currentQ,
      closedQuestion: null,
      usedFallbackLine: !modelAgreed,
      wrapped: false,
      injectionFlagged,
    };
  }

  // Rule 12: Default -> NEXT
  if (entry) entry.outcome = 'answered';
  return advanceToNext(nextState, nextLedger, currentQ, questions, ack, mode, interviewType, {
    coverage,
    usedHelp,
    wasSkipped: false,
    injectionFlagged,
  });
}

function advanceToNext(
  nextState,
  nextLedger,
  closedQ,
  questions,
  ack,
  mode,
  interviewType,
  { coverage, usedHelp, wasSkipped, injectionFlagged },
) {
  const closedEntry = nextLedger.find((l) => l.qId === closedQ.id);
  const coachCard =
    mode === 'coach' && closedQ.scored
      ? buildCoachCard(closedQ, closedEntry?.marks || {})
      : null;

  // Adaptive difficulty streak tracking (Role Q&A only; Capstone Viva ignores seniority levels)
  if (closedQ.scored && interviewType === 'role_qa') {
    if (!wasSkipped && coverage >= 0.75 && !usedHelp) {
      nextState.strongStreak = (nextState.strongStreak || 0) + 1;
      nextState.weakStreak = 0;
      if (nextState.strongStreak >= 2 && nextState.difficulty < 3) {
        nextState.difficulty += 1;
        nextState.maxDifficultyReached = Math.max(
          nextState.maxDifficultyReached || 1,
          nextState.difficulty,
        );
        nextState.strongStreak = 0;
      }
    } else if (wasSkipped || coverage < 0.4) {
      nextState.weakStreak = (nextState.weakStreak || 0) + 1;
      nextState.strongStreak = 0;
      if (nextState.weakStreak >= 2 && nextState.difficulty > 1) {
        nextState.difficulty -= 1;
        nextState.weakStreak = 0;
      }
    } else {
      nextState.strongStreak = 0;
      nextState.weakStreak = 0;
    }
  }

  const nextIdx = nextState.qIndex + 1;
  nextState.probes = 0;
  nextState.nudged = false;
  nextState.stretchUsed = false;
  nextState.turnsOnQuestion = 0;
  nextState.clarifyCount = 0;
  nextState.offTopicCount = 0;
  nextState.lastCoverage = 0;

  if (nextIdx >= questions.length) {
    return {
      ...finalizeWrap(nextState, nextLedger, closedQ, ack, mode, false),
      coachCard,
      closedQuestion: closedQ,
      injectionFlagged,
    };
  }

  const nextQ = questions[nextIdx];
  nextState.qIndex = nextIdx;
  nextState.phase = nextQ.phase;

  return {
    nextState,
    nextLedger,
    action: 'NEXT',
    spoken: getPlannedLine({ action: 'NEXT', question: closedQ, nextQuestion: nextQ, ack }),
    coachCard,
    activeQuestion: nextQ,
    closedQuestion: closedQ,
    usedFallbackLine: true,
    wrapped: false,
    injectionFlagged,
  };
}

function finalizeWrap(nextState, nextLedger, closedQ, ack, mode, markRemainingNotReached) {
  if (markRemainingNotReached) {
    for (const entry of nextLedger) {
      if (entry.outcome === 'pending') {
        entry.outcome = 'not_reached';
      }
    }
  }
  nextState.phase = 'wrapup';
  return {
    nextState,
    nextLedger,
    action: 'WRAP',
    spoken: getPlannedLine({ action: 'WRAP', question: closedQ, ack }),
    coachCard: null,
    activeQuestion: null,
    closedQuestion: closedQ || null,
    usedFallbackLine: true,
    wrapped: true,
    injectionFlagged: false,
  };
}
