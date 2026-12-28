import {
  DIMENSION_LABELS,
  DIFFICULTY_TO_LEVEL,
  HINT_PENALTIES,
  LEVEL_TO_LABEL,
  RUBRIC_VERSION,
  getRubricWeights,
  mapIndependenceLabel,
  mapScoreToLabels,
} from './interviewRubrics.js';

const MARK_SCORE = {
  met: 1,
  partial: 0.5,
  missed: 0,
};

const DIFFICULTY_WEIGHT = {
  1: 0.8,
  2: 1.0,
  3: 1.2,
};

/**
 * Normalizes text for resilient verbatim substring quote verification.
 *
 * @param {string} str
 * @returns {string}
 */
export function normalizeForQuoteMatch(str = '') {
  return String(str || '')
    .toLowerCase()
    .replace(/[`'"“”‘’.,!?;:()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Computes token overlap ratio of `candidateQuote` against a reference text (question/hint).
 * Rejects quotes copied straight from the prompt or hints.
 *
 * @param {string} quote
 * @param {string} referenceText
 * @returns {number}
 */
function tokenOverlapRatio(quote, referenceText) {
  const qTokens = normalizeForQuoteMatch(quote).split(' ').filter((t) => t.length > 2);
  if (qTokens.length === 0) return 0;
  const refSet = new Set(normalizeForQuoteMatch(referenceText).split(' ').filter((t) => t.length > 2));
  let hits = 0;
  for (const t of qTokens) {
    if (refSet.has(t)) hits += 1;
  }
  return hits / qTokens.length;
}

/**
 * Verifies every keypoint mark & red flag quote against actual candidate turns for that question.
 * Enforces:
 * 1. Exact normalized substring presence in candidate turns (else downgraded to missed).
 * 2. Not copied mostly (>=0.8) from question or revealed hints.
 * 3. One quote supports at most 2 keypoints.
 * 4. Keypoints revealed by hints/nudges are capped at `partial` (0.5).
 */
export function verifyQuestionEvidence({
  question,
  rawMarks = [],
  rawRedFlags = [],
  candidateTurns = [],
  revealedKeypoints = [],
}) {
  const candidateCorpus = candidateTurns
    .map((t) => `${t.text || ''} ${t.code || ''}`.trim())
    .filter(Boolean)
    .map(normalizeForQuoteMatch)
    .join(' | ');

  const promptAndHintText = [
    question.spoken || '',
    question.screen || '',
    ...(question.hints || []),
  ].join(' ');

  const revealedSet = new Set(revealedKeypoints);
  const quoteUsageCounts = new Map();

  let verifiedQuoteCount = 0;
  let totalCheckedQuotes = 0;

  const markMap = {};
  const verifiedDetails = [];

  const kpById = new Map((question.keypoints || []).map((k) => [k.id, k]));

  for (const raw of rawMarks) {
    const kp = kpById.get(raw.id);
    if (!kp) continue;

    const normQuote = normalizeForQuoteMatch(raw.quote || '');
    let verifiedMark = raw.mark || 'missed';
    let verified = false;
    let rejectionReason = null;

    if (verifiedMark === 'met' || verifiedMark === 'partial') {
      totalCheckedQuotes += 1;
      const inCandidate = normQuote.length >= 3 && candidateCorpus.includes(normQuote);
      const copiedFromPrompt =
        normQuote.split(' ').length >= 5 && tokenOverlapRatio(raw.quote, promptAndHintText) >= 0.8;
      const usageCount = quoteUsageCounts.get(normQuote) || 0;

      if (!inCandidate) {
        verifiedMark = 'missed';
        rejectionReason = 'quote_not_found';
      } else if (copiedFromPrompt) {
        verifiedMark = 'missed';
        rejectionReason = 'copied_from_prompt';
      } else if (usageCount >= 2) {
        verifiedMark = 'missed';
        rejectionReason = 'quote_reused_limit';
      } else {
        verified = true;
        verifiedQuoteCount += 1;
        quoteUsageCounts.set(normQuote, usageCount + 1);
      }
    }

    // Cap keypoint revealed by hint or nudge at partial
    if (revealedSet.has(kp.id) && verifiedMark === 'met') {
      verifiedMark = 'partial';
    }

    markMap[kp.id] = verifiedMark;
    verifiedDetails.push({
      id: kp.id,
      text: kp.text,
      tier: kp.tier,
      weight: kp.weight,
      mark: verifiedMark,
      quote: verified ? raw.quote : '',
      verified,
      rejectionReason,
      revealedByHelp: revealedSet.has(kp.id),
    });
  }

  // Ensure every rubric keypoint appears even if grader omitted it
  for (const kp of question.keypoints || []) {
    if (!(kp.id in markMap)) {
      markMap[kp.id] = 'missed';
      verifiedDetails.push({
        id: kp.id,
        text: kp.text,
        tier: kp.tier,
        weight: kp.weight,
        mark: 'missed',
        quote: '',
        verified: false,
        rejectionReason: 'omitted_by_grader',
        revealedByHelp: revealedSet.has(kp.id),
      });
    }
  }

  const verifiedRedFlags = [];
  for (const rf of rawRedFlags) {
    const normQuote = normalizeForQuoteMatch(rf?.quote || '');
    if (normQuote.length >= 3 && candidateCorpus.includes(normQuote)) {
      verifiedRedFlags.push({ flag: rf.flag, quote: rf.quote });
    }
  }

  return {
    markMap,
    verifiedDetails,
    verifiedRedFlags,
    verifiedQuoteCount,
    totalCheckedQuotes,
  };
}

/**
 * Pure K_q formula for a single scored question.
 *
 * @returns {number} Score in [0, 1]
 */
export function computeQuestionScore({
  question,
  markMap,
  verifiedRedFlags = [],
  targetDifficulty = 2,
  outcome = 'answered',
}) {
  if (outcome === 'skipped') return 0;

  const coreKps = (question.keypoints || []).filter((k) => k.tier === 'must' || k.tier === 'should');
  const bonusKps = (question.keypoints || []).filter((k) => k.tier === 'bonus');

  let totalWeight = 0;
  let weightedSum = 0;
  let anyMustMissed = false;

  for (const kp of coreKps) {
    const w = Number(kp.weight) || 1;
    const status = markMap[kp.id] || 'missed';
    totalWeight += w;
    weightedSum += w * (MARK_SCORE[status] ?? 0);
    if (kp.tier === 'must' && status === 'missed') {
      anyMustMissed = true;
    }
  }

  let kq = totalWeight > 0 ? weightedSum / totalWeight : 0;

  const anyBonusHit = bonusKps.some((kp) => markMap[kp.id] === 'met');
  if (anyBonusHit) {
    kq += 0.1;
  }

  kq -= 0.15 * verifiedRedFlags.length;
  kq = Math.max(0, Math.min(1, kq));

  if (anyMustMissed) {
    kq = Math.min(kq, 0.6);
  }
  if ((question.difficulty || 2) < targetDifficulty) {
    kq = Math.min(kq, 0.7);
  }

  return Math.round(kq * 1000) / 1000;
}

/**
 * Computes Independence score separately from Performance (no double punishment).
 *
 * @param {Array<Object>} ledger
 * @returns {{ score: number, label: string, hintsUsedCount: number, nudgesUsedCount: number }}
 */
export function computeIndependence(ledger = []) {
  const attempted = ledger.filter((e) => e.outcome === 'answered' || e.outcome === 'skipped');
  if (attempted.length === 0) {
    return { score: 100, label: 'Independent', hintsUsedCount: 0, nudgesUsedCount: 0 };
  }

  let sum = 0;
  let hintsUsedCount = 0;
  let nudgesUsedCount = 0;

  for (const entry of attempted) {
    let qInd = 100;
    for (const lvl of entry.hintLevels || []) {
      qInd -= HINT_PENALTIES[lvl] || 0;
      hintsUsedCount += 1;
    }
    if (entry.nudged) {
      qInd -= HINT_PENALTIES.nudge;
      nudgesUsedCount += 1;
    }
    sum += Math.max(0, qInd);
  }

  const score = Math.round(sum / attempted.length);
  return {
    score,
    label: mapIndependenceLabel(score),
    hintsUsedCount,
    nudgesUsedCount,
  };
}

/**
 * Deterministic final Report v2 builder. The model never outputs numeric scores or ratings.
 *
 * @param {Object} params
 * @param {Object} params.session
 * @param {Object} params.blueprint
 * @param {Object} params.gradeOutput - Validated GRADE LLM JSON
 * @param {string} [params.graderModel='']
 * @returns {Object} Report v2 compatible with LibraryItem.scorecard & legacy v1 UI fields
 */
export function computeReport({ session, blueprint, gradeOutput, graderModel = '' }) {
  const interviewType = session.interviewType || 'role_qa';
  const difficulty = session.difficulty || 'mid';
  const targetDifficulty = blueprint?.targetDifficulty || DIFFICULTY_TO_LEVEL[difficulty] || 2;
  const weights = getRubricWeights(interviewType, difficulty);
  const questions = blueprint?.questions || [];
  const scoredQuestions = questions.filter((q) => q.scored !== false);

  const ledgerByQ = new Map((session.ledger || []).map((l) => [l.qId, l]));
  const gradeByQ = new Map((gradeOutput?.questions || []).map((g) => [g.qId, g]));

  const candidateTurnsByQ = new Map();
  for (const t of session.turns || []) {
    if (t.who !== 'user') continue;
    if (!candidateTurnsByQ.has(t.qId)) candidateTurnsByQ.set(t.qId, []);
    candidateTurnsByQ.get(t.qId).push(t);
  }

  let reachedCoreCount = 0;
  let totalVerifiedQuotes = 0;
  let totalCheckedQuotes = 0;
  let anyCodeNotExecuted = false;
  let anyInjectionFlagged = false;

  const knowledgeNumeratorAndDenom = { num: 0, den: 0 };
  const dimensionBuckets = {};
  const perQuestion = [];
  const strengths = [];
  const improvements = [];
  const missedKeypointTopics = [];

  for (const q of questions) {
    const entry = ledgerByQ.get(q.id) || {
      qId: q.id,
      outcome: 'not_reached',
      hintLevels: [],
      nudged: false,
      revealedKeypoints: [],
      promptInjectionFlag: false,
      runResult: null,
    };
    const graded = gradeByQ.get(q.id) || { marks: [], redFlags: [], anchors: [], missing: [], nextStep: '' };
    const candidateTurns = candidateTurnsByQ.get(q.id) || [];

    if (entry.promptInjectionFlag) anyInjectionFlagged = true;

    const isScored = q.scored !== false;
    const isReached = entry.outcome === 'answered' || entry.outcome === 'skipped';
    if (isScored && isReached) reachedCoreCount += 1;

    const evidence = verifyQuestionEvidence({
      question: q,
      rawMarks: graded.marks || [],
      rawRedFlags: graded.redFlags || [],
      candidateTurns,
      revealedKeypoints: entry.revealedKeypoints || [],
    });

    totalVerifiedQuotes += evidence.verifiedQuoteCount;
    totalCheckedQuotes += evidence.totalCheckedQuotes;

    const kq = isScored && entry.outcome !== 'not_reached'
      ? computeQuestionScore({
          question: q,
          markMap: evidence.markMap,
          verifiedRedFlags: evidence.verifiedRedFlags,
          targetDifficulty,
          outcome: entry.outcome,
        })
      : null;

    const diffWeight = DIFFICULTY_WEIGHT[q.difficulty || 2] || 1.0;

    if (isScored && kq !== null) {
      knowledgeNumeratorAndDenom.num += diffWeight * (kq * 100);
      knowledgeNumeratorAndDenom.den += diffWeight;
    }

    // Aggregate BARS anchors (1..4 -> 25/50/75/100) for non-skipped reached questions
    if (isScored && entry.outcome === 'answered') {
      for (const anchor of graded.anchors || []) {
        const dim = anchor.dimension;
        if (!dim || !(dim in weights) || dim === 'knowledge') continue;
        const levelNum = Math.min(4, Math.max(1, Number(anchor.level) || 1));
        let dimScore = levelNum * 25;

        if (dim === 'code' && q.code) {
          const runRes = entry.runResult;
          if (runRes?.ran && runRes.total > 0) {
            const passRate = (runRes.passed / runRes.total) * 100;
            dimScore = Math.round(0.6 * passRate + 0.4 * dimScore);
          } else {
            anyCodeNotExecuted = true;
          }
        }

        if (!dimensionBuckets[dim]) dimensionBuckets[dim] = { num: 0, den: 0 };
        dimensionBuckets[dim].num += diffWeight * dimScore;
        dimensionBuckets[dim].den += diffWeight;
      }
    } else if (isScored && entry.outcome === 'skipped') {
      // Skipped scores 0 on problemSolving; communication stays unobserved
      if ('problemSolving' in weights) {
        if (!dimensionBuckets.problemSolving) dimensionBuckets.problemSolving = { num: 0, den: 0 };
        dimensionBuckets.problemSolving.num += 0;
        dimensionBuckets.problemSolving.den += diffWeight;
      }
    }

    // Collect grounded strengths & improvements directly from verified marks
    for (const kpDetail of evidence.verifiedDetails) {
      if (isScored && kpDetail.mark === 'met' && kpDetail.quote && strengths.length < 5) {
        strengths.push(`${kpDetail.text} ("${kpDetail.quote.slice(0, 90)}")`);
      }
      if (isScored && kpDetail.mark === 'missed' && kpDetail.tier === 'must') {
        missedKeypointTopics.push({
          text: kpDetail.text,
          weight: kpDetail.weight,
          competency: q.competency,
        });
        if (improvements.length < 5) {
          improvements.push(kpDetail.text);
        }
      }
    }

    perQuestion.push({
      qId: q.id,
      phase: q.phase,
      competency: q.competency,
      difficulty: q.difficulty,
      scored: isScored,
      outcome: entry.outcome,
      spoken: q.spoken,
      candidateAnswer: candidateTurns.map((t) => t.text).filter(Boolean).join('\n\n'),
      codeSubmitted: candidateTurns.map((t) => t.code).filter(Boolean).join('\n\n'),
      runResult: entry.runResult || null,
      hintsUsed: entry.hintLevels || [],
      nudged: Boolean(entry.nudged),
      score: kq !== null ? Math.round(kq * 100) : null,
      keypoints: evidence.verifiedDetails,
      redFlags: evidence.verifiedRedFlags,
      missing: graded.missing || [],
      nextStep: graded.nextStep || '',
      modelAnswer: q.modelAnswer || '',
    });
  }

  const totalCoreCount = scoredQuestions.length || 1;
  const isIncomplete = reachedCoreCount / totalCoreCount < 0.6;

  // Build observed dimension scores & renormalize weights
  const dimensions = {};
  let weightedTotal = 0;
  let totalObservedWeight = 0;

  for (const [dim, weight] of Object.entries(weights)) {
    let score = null;
    if (dim === 'knowledge' && knowledgeNumeratorAndDenom.den > 0) {
      score = Math.round(knowledgeNumeratorAndDenom.num / knowledgeNumeratorAndDenom.den);
    } else if (dimensionBuckets[dim]?.den > 0) {
      score = Math.round(dimensionBuckets[dim].num / dimensionBuckets[dim].den);
    }

    if (score !== null) {
      dimensions[dim] = {
        key: dim,
        label: DIMENSION_LABELS[dim] || dim,
        weight,
        score,
      };
      weightedTotal += weight * score;
      totalObservedWeight += weight;
    }
  }

  const overallScore = isIncomplete
    ? 0
    : totalObservedWeight > 0
      ? Math.round(weightedTotal / totalObservedWeight)
      : 0;

  const { displayLabel, legacyRating } = mapScoreToLabels(overallScore, isIncomplete);
  const independence = computeIndependence(session.ledger || []);

  // Confidence rating based on coverage, quote verification, and execution status
  const quoteVerificationRate =
    totalCheckedQuotes > 0 ? totalVerifiedQuotes / totalCheckedQuotes : 1;
  let confidence = 'high';
  if (reachedCoreCount < 4 || quoteVerificationRate < 0.75 || anyCodeNotExecuted) {
    confidence = 'low';
  } else if (reachedCoreCount < totalCoreCount || quoteVerificationRate < 0.9) {
    confidence = 'medium';
  }

  missedKeypointTopics.sort((a, b) => b.weight - a.weight);
  const fixFirst = missedKeypointTopics[0]?.text || improvements[0] || '';
  const recommendedTopics = Array.from(
    new Set(missedKeypointTopics.map((t) => t.competency).filter(Boolean)),
  ).slice(0, 4);

  if (strengths.length === 0) {
    strengths.push(isIncomplete ? 'Started the interview session' : 'Engaged across attempted prompts');
  }
  if (improvements.length === 0) {
    improvements.push(
      isIncomplete
        ? 'Complete at least 60% of core questions for a full readiness assessment.'
        : 'Continue practicing edge cases and trade-off justification at higher difficulty.',
    );
  }

  const maxLevel = session.state?.maxDifficultyReached || targetDifficulty;

  // Legacy categories map so existing Library cards / v1 consumers never break
  const categories = {
    technicalAccuracy: dimensions.knowledge?.score ?? dimensions.projectUnderstanding?.score ?? overallScore,
    problemSolving: dimensions.problemSolving?.score ?? dimensions.justification?.score ?? overallScore,
    communication: dimensions.communication?.score ?? overallScore,
    systemDesign: dimensions.tradeOffs?.score ?? dimensions.design?.score ?? dimensions.projectUnderstanding?.score ?? 0,
  };

  return {
    reportVersion: 2,
    rubricVersion: RUBRIC_VERSION,
    graderModel,
    mode: session.mode || 'strict',
    excludedFromTrends: (session.mode || 'strict') === 'coach',
    overallScore,
    rating: legacyRating,
    displayLabel,
    isIncomplete,
    confidence,
    quoteVerificationRate: Math.round(quoteVerificationRate * 100),
    independence,
    levelReached: LEVEL_TO_LABEL[maxLevel] || LEVEL_TO_LABEL[2],
    fixFirst,
    dimensions,
    categories,
    strengths,
    improvements,
    summary: gradeOutput?.summary || `Readiness score: ${overallScore}/100 (${displayLabel}).`,
    recommendedTopics: recommendedTopics.length > 0 ? recommendedTopics : [session.topic],
    promptInjectionDetected: anyInjectionFlagged,
    perQuestion,
  };
}
