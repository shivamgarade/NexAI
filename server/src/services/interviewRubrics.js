export const RUBRIC_VERSION = 'v2.0';
export const PROMPT_VERSION = 'v2.0';

export const NEUTRAL_ACKS = ['Okay.', 'Got it.', 'Noted.', 'Understood.', 'Alright.'];

export const DIFFICULTY_TO_LEVEL = {
  junior: 1,
  mid: 2,
  senior: 3,
};

export const LEVEL_TO_LABEL = {
  1: 'Foundational (L1)',
  2: 'Applied (L2)',
  3: 'Architectural (L3)',
};

export const PHASE_TEMPLATES = {
  role_qa: [
    { id: 'warmup', label: 'Warm-up', scored: false, count: 1 },
    { id: 'fundamentals', label: 'Fundamentals', scored: true, count: 2 },
    { id: 'applied', label: 'Applied & Debugging', scored: true, count: 2 },
    { id: 'tradeoffs', label: 'Trade-offs', scored: true, count: 1 },
  ],
  capstone_viva: [
    { id: 'pitch', label: '1-Min Pitch', scored: true, count: 1 },
    { id: 'problem', label: 'Problem & Scope', scored: true, count: 1 },
    { id: 'data_flow', label: 'Data Flow', scored: true, count: 1 },
    { id: 'own_code', label: 'Own Code', scored: true, count: 1 },
    { id: 'justification', label: 'Tech Choices', scored: true, count: 1 },
    { id: 'testing_limits', label: 'Testing & Limits', scored: true, count: 1 },
    { id: 'contribution', label: 'Contribution', scored: true, count: 1 },
  ],
  coding_dsa: [
    { id: 'clarify', label: 'Clarify', scored: false, count: 1 },
    { id: 'implement', label: 'Implement', scored: true, count: 1 },
    { id: 'complexity', label: 'Test & Complexity', scored: true, count: 1 },
  ],
  system_design: [
    { id: 'requirements', label: 'Requirements', scored: true, count: 1 },
    { id: 'design', label: 'High-Level Design', scored: true, count: 1 },
    { id: 'deep_dive', label: 'Deep Dive', scored: true, count: 1 },
    { id: 'failures', label: 'Failures', scored: true, count: 1 },
  ],
  behavioral: [
    { id: 'intro', label: 'Intro', scored: false, count: 1 },
    { id: 'star', label: 'STAR Scenarios', scored: true, count: 3 },
    { id: 'motivation', label: 'Reflection', scored: true, count: 1 },
  ],
};

export const RUBRIC_WEIGHTS = {
  role_qa: {
    junior: { knowledge: 0.55, problemSolving: 0.25, communication: 0.2 },
    mid: { knowledge: 0.45, problemSolving: 0.3, tradeOffs: 0.15, communication: 0.1 },
    senior: { knowledge: 0.3, problemSolving: 0.25, tradeOffs: 0.35, communication: 0.1 },
  },
  capstone_viva: {
    default: { projectUnderstanding: 0.4, knowledge: 0.3, justification: 0.15, communication: 0.15 },
  },
  coding_dsa: {
    junior: { code: 0.45, problemSolving: 0.3, knowledge: 0.15, communication: 0.1 },
    mid: { code: 0.4, problemSolving: 0.3, knowledge: 0.15, communication: 0.15 },
    senior: { code: 0.35, problemSolving: 0.25, tradeOffs: 0.25, communication: 0.15 },
  },
  system_design: {
    junior: { requirements: 0.2, design: 0.35, knowledge: 0.3, communication: 0.15 },
    mid: { requirements: 0.2, design: 0.3, tradeOffs: 0.35, communication: 0.15 },
    senior: { requirements: 0.15, design: 0.3, tradeOffs: 0.4, communication: 0.15 },
  },
  behavioral: {
    default: { specificity: 0.4, ownership: 0.3, communication: 0.3 },
  },
};

export const DIMENSION_LABELS = {
  knowledge: 'Technical Knowledge',
  problemSolving: 'Problem Solving',
  communication: 'Communication',
  tradeOffs: 'Trade-offs',
  projectUnderstanding: 'Project Understanding',
  justification: 'Design Justification',
  code: 'Code Quality & Tests',
  requirements: 'Requirements',
  design: 'Architecture Design',
  specificity: 'Specificity (STAR)',
  ownership: 'Personal Ownership',
};

export const BARS_ANCHORS = {
  problemSolving: {
    1: 'No workable approach, even after a nudge',
    2: 'Approach has notable gaps the interviewer had to uncover',
    3: 'Clear approach and fixes errors cleanly when probed',
    4: 'Compares options and raises edge cases unprompted',
  },
  communication: {
    1: 'Core idea cannot be reconstructed',
    2: 'Takes effort to follow or wanders off-topic',
    3: 'Ordered and directly answers what was asked',
    4: 'Answer-first, structured, and concise',
  },
  tradeOffs: {
    1: 'Names one option with no reasoning',
    2: 'Names an alternative without concrete criteria',
    3: 'Compares options on concrete criteria',
    4: 'Ties trade-offs to requirements and states when to switch',
  },
  justification: {
    1: 'States choice without rationale',
    2: 'Generic buzzword justification without project fit',
    3: 'Defends choice with concrete constraints and alternatives',
    4: 'Explains trade-offs, limitations, and exact conditions to revisit choice',
  },
  code: {
    1: 'Does not express a working approach',
    2: 'Happy path only or major edge-case flaws',
    3: 'Readable, handles edge cases, right complexity',
    4: 'Verifies with tests and improves or justifies complexity',
  },
  projectUnderstanding: {
    1: 'Cannot trace own data flow',
    2: 'Lists features superficially without explaining mechanics',
    3: 'Traces request to database and back, names real files/modules',
    4: 'Adds limits, failure cases, and concrete next improvements',
  },
  requirements: {
    1: 'Jumps straight to design without clarifying',
    2: 'Asks generic clarifying questions',
    3: 'Establishes functional and scale requirements',
    4: 'Prioritizes constraints and explicitly calls out non-goals',
  },
  design: {
    1: 'Disconnected components',
    2: 'Main components present, unclear data flow',
    3: 'Coherent end-to-end flow and data model',
    4: 'Identifies bottlenecks and failure modes unprompted',
  },
  specificity: {
    1: 'Generic claims with no real event',
    2: 'Action or result missing from the story',
    3: 'Complete STAR for one concrete real event',
    4: 'Measurable result and clear lesson applied later',
  },
  ownership: {
    1: 'Credits everything to "we" with no personal agency',
    2: 'Personal role stays vague',
    3: 'Own decisions and actions are clearly stated',
    4: 'Owns mistakes, trade-offs, and follow-through',
  },
};

export const HINT_PENALTIES = {
  1: 5,
  2: 10,
  3: 20,
  nudge: 5,
  clarify: 0,
};

/**
 * Returns the rubric weight map for the given interview type and seniority.
 *
 * @param {string} interviewType
 * @param {string} difficulty
 * @returns {Record<string, number>}
 */
export function getRubricWeights(interviewType = 'role_qa', difficulty = 'mid') {
  const byType = RUBRIC_WEIGHTS[interviewType] || RUBRIC_WEIGHTS.role_qa;
  return byType[difficulty] || byType.default || byType.mid || RUBRIC_WEIGHTS.role_qa.mid;
}

/**
 * Returns the phase template list for UI progress & blueprint assembly.
 *
 * @param {string} interviewType
 * @returns {Array<{ id: string, label: string, scored: boolean, count: number }>}
 */
export function getPhaseTemplate(interviewType = 'role_qa') {
  return PHASE_TEMPLATES[interviewType] || PHASE_TEMPLATES.role_qa;
}

/**
 * Returns the dimension keys graded via BARS anchors (everything except `knowledge`, which is computed from K_q).
 *
 * @param {string} interviewType
 * @param {string} difficulty
 * @returns {string[]}
 */
export function getAnchorDimensions(interviewType = 'role_qa', difficulty = 'mid') {
  return Object.keys(getRubricWeights(interviewType, difficulty)).filter((k) => k !== 'knowledge');
}

/**
 * Maps numeric overall score (0-100) to both practice-readiness displayLabel and legacy DB rating enum.
 *
 * @param {number} score
 * @param {boolean} [isIncomplete=false]
 * @returns {{ displayLabel: string, legacyRating: string }}
 */
export function mapScoreToLabels(score, isIncomplete = false) {
  if (isIncomplete) {
    return { displayLabel: 'Incomplete', legacyRating: 'Incomplete' };
  }
  if (score >= 80) {
    return { displayLabel: 'Strong', legacyRating: 'Strong Hire' };
  }
  if (score >= 65) {
    return { displayLabel: 'Ready', legacyRating: 'Hire' };
  }
  if (score >= 45) {
    return { displayLabel: 'Needs practice', legacyRating: 'Needs Improvement' };
  }
  return { displayLabel: 'Not ready', legacyRating: 'Unprepared' };
}

/**
 * Maps numeric independence score (0-100) to human label.
 *
 * @param {number} score
 * @returns {string}
 */
export function mapIndependenceLabel(score) {
  if (score >= 90) return 'Independent';
  if (score >= 70) return 'Light support';
  return 'Guided';
}

/**
 * Selects a neutral acknowledgment string deterministically, avoiding back-to-back repeats.
 *
 * @param {string} [previous='']
 * @returns {string}
 */
export function pickNeutralAck(previous = '') {
  const idx = NEUTRAL_ACKS.indexOf(previous);
  return NEUTRAL_ACKS[(idx + 1) % NEUTRAL_ACKS.length];
}
