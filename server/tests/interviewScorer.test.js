import { describe, it, expect } from 'vitest';
import {
  verifyQuestionEvidence,
  computeQuestionScore,
  computeIndependence,
  computeReport,
} from '../src/services/interviewScorer.js';

const question = {
  id: 'q1',
  phase: 'fundamentals',
  competency: 'http.rest',
  difficulty: 2,
  scored: true,
  spoken: 'Explain the difference between HTTP 401 and 403 status codes.',
  screen: '',
  hints: ['Think about identity vs permission.'],
  keypoints: [
    { id: 'k1', tier: 'must', weight: 3, text: '401 unauthenticated' },
    { id: 'k2', tier: 'must', weight: 3, text: '403 lacks permission' },
    { id: 'k3', tier: 'should', weight: 2, text: 'Concrete endpoint example' },
    { id: 'k4', tier: 'bonus', weight: 1, text: '404 hides existence' },
  ],
  modelAnswer: '401 is unauthenticated, 403 is forbidden.',
};

describe('interviewScorer (pure quote-verified deterministic engine)', () => {
  it('downgrades unverified/missing quotes to missed and caps revealed keypoints at partial', () => {
    const res = verifyQuestionEvidence({
      question,
      rawMarks: [
        { id: 'k1', quote: '401 means user is not logged in', mark: 'met' },
        { id: 'k2', quote: 'completely hallucinated phrase', mark: 'met' },
        { id: 'k3', quote: '401 means user is not logged in', mark: 'met' },
      ],
      rawRedFlags: [{ flag: 'Swaps codes', quote: 'not in transcript' }],
      candidateTurns: [{ text: '401 means user is not logged in on the server.' }],
      revealedKeypoints: ['k1'],
    });

    expect(res.markMap.k1).toBe('partial'); // revealed by help -> capped at partial
    expect(res.markMap.k2).toBe('missed'); // quote not found
    expect(res.markMap.k3).toBe('met'); // valid quote
    expect(res.verifiedRedFlags).toHaveLength(0);
  });

  it('rejects reusing the same quote more than twice and rejects copying the question prompt', () => {
    const res = verifyQuestionEvidence({
      question,
      rawMarks: [
        { id: 'k1', quote: 'my unique phrasing here', mark: 'met' },
        { id: 'k2', quote: 'my unique phrasing here', mark: 'met' },
        { id: 'k3', quote: 'my unique phrasing here', mark: 'met' },
        { id: 'k4', quote: 'Explain the difference between HTTP 401 and 403 status codes', mark: 'met' },
      ],
      candidateTurns: [
        { text: 'Explain the difference between HTTP 401 and 403 status codes. Also my unique phrasing here.' },
      ],
    });
    expect(res.markMap.k1).toBe('met');
    expect(res.markMap.k2).toBe('met');
    expect(res.markMap.k3).toBe('missed'); // reuse cap = 2
    expect(res.markMap.k4).toBe('missed'); // copied from prompt
  });

  it('applies K_q formula caps (missed must <= 0.60, below target <= 0.70, bonus +0.10, redFlag -0.15)', () => {
    const missedMust = computeQuestionScore({
      question,
      markMap: { k1: 'missed', k2: 'met', k3: 'met', k4: 'met' },
      verifiedRedFlags: [],
      targetDifficulty: 2,
    });
    expect(missedMust).toBeLessThanOrEqual(0.6);

    const belowTarget = computeQuestionScore({
      question: { ...question, difficulty: 1 },
      markMap: { k1: 'met', k2: 'met', k3: 'met', k4: 'met' },
      verifiedRedFlags: [],
      targetDifficulty: 2,
    });
    expect(belowTarget).toBe(0.7);

    const withRedFlag = computeQuestionScore({
      question,
      markMap: { k1: 'met', k2: 'met', k3: 'met', k4: 'missed' },
      verifiedRedFlags: [{ flag: 'swap', quote: 'x' }],
      targetDifficulty: 2,
    });
    expect(withRedFlag).toBeCloseTo(0.85, 2);
  });

  it('computes Independence separately from Performance', () => {
    const ind = computeIndependence([
      { outcome: 'answered', hintLevels: [1, 2], nudged: false }, // 100 - 15 = 85
      { outcome: 'answered', hintLevels: [], nudged: true }, // 100 - 5 = 95
      { outcome: 'not_reached', hintLevels: [3], nudged: false }, // ignored
    ]);
    expect(ind.score).toBe(90);
    expect(ind.label).toBe('Independent');
    expect(ind.hintsUsedCount).toBe(2);
    expect(ind.nudgesUsedCount).toBe(1);
  });

  it('forces Incomplete when fewer than 60% of core questions are reached', () => {
    const report = computeReport({
      session: {
        interviewType: 'capstone_viva',
        difficulty: 'mid',
        mode: 'strict',
        topic: 'Defense',
        turns: [],
        ledger: [
          { qId: 'q1', outcome: 'answered', hintLevels: [], nudged: false, revealedKeypoints: [] },
          { qId: 'q2', outcome: 'not_reached', hintLevels: [], nudged: false, revealedKeypoints: [] },
          { qId: 'q3', outcome: 'not_reached', hintLevels: [], nudged: false, revealedKeypoints: [] },
        ],
      },
      blueprint: {
        targetDifficulty: 2,
        questions: [
          question,
          { ...question, id: 'q2' },
          { ...question, id: 'q3' },
        ],
      },
      gradeOutput: { questions: [], summary: '' },
      graderModel: 'gemini-3.5-flash-lite',
    });
    expect(report.isIncomplete).toBe(true);
    expect(report.displayLabel).toBe('Incomplete');
    expect(report.rating).toBe('Incomplete');
    expect(report.overallScore).toBe(0);
  });
});
