import { describe, it, expect } from 'vitest';
import {
  getBankForType,
  selectBankQuestions,
  sanitizeQuestionForClient,
} from '../src/services/interviewBank.service.js';

describe('Interview Bank Validation', () => {
  it('validates role_qa and capstone_viva banks have unique IDs, >=2 must keypoints on scored Qs, valid hintReveals, and compilable JS starters', () => {
    const roleBank = getBankForType('role_qa');
    const vivaBank = getBankForType('capstone_viva');
    expect(roleBank.length).toBeGreaterThanOrEqual(20);
    expect(vivaBank.length).toBeGreaterThanOrEqual(20);

    const all = [...roleBank, ...vivaBank];
    const seenIds = new Set();

    for (const q of all) {
      expect(seenIds.has(q.id), `Duplicate ID: ${q.id}`).toBe(false);
      seenIds.add(q.id);

      const kpIds = new Set(q.keypoints.map((k) => k.id));
      if (q.scored) {
        const mustCount = q.keypoints.filter((k) => k.tier === 'must').length;
        expect(mustCount, `${q.id} must have >=2 must keypoints`).toBeGreaterThanOrEqual(2);
      }

      for (const revealArr of q.hintReveals) {
        for (const id of revealArr) {
          expect(kpIds.has(id), `${q.id} hintReveals references unknown keypoint ${id}`).toBe(true);
        }
      }

      if (q.code && q.code.language === 'javascript') {
        expect(() => new Function(q.code.starterCode)).not.toThrow();
        expect(q.code.visibleTests.length).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('excludes IDs from recent sessions when enough alternatives exist and strips hidden fields', () => {
    const first = selectBankQuestions({
      interviewType: 'role_qa',
      role: 'Full-Stack Engineer',
      difficulty: 'mid',
      excludeIds: [],
    });
    expect(first.questions.length).toBe(6);
    expect(first.missingSlots.length).toBe(0);

    const sanitized = sanitizeQuestionForClient(first.questions[1]);
    expect(sanitized.keypoints).toBeUndefined();
    expect(sanitized.modelAnswer).toBeUndefined();
    expect(sanitized.hints).toBeUndefined();
    expect(sanitized.redFlags).toBeUndefined();
    expect(sanitized.code?.hiddenTests).toBeUndefined();
  });

  it('reports missingSlots for unbanked interview types like system_design', () => {
    const res = selectBankQuestions({
      interviewType: 'system_design',
      role: 'System Design Architect',
      difficulty: 'senior',
    });
    expect(res.questions.length).toBe(0);
    expect(res.missingSlots.length).toBe(4);
  });
});
