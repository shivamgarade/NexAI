import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { DIFFICULTY_TO_LEVEL, getPhaseTemplate } from './interviewRubrics.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BANK_DIR = path.join(__dirname, '..', 'data', 'interviewBank');

const testCaseSchema = z.object({
  name: z.string().min(1),
  args: z.array(z.any()),
  expected: z.any(),
});

export const bankQuestionSchema = z.object({
  id: z.string().min(3),
  roleTags: z.array(z.string()).optional(),
  phase: z.string().min(1),
  competency: z.string().min(1),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  scored: z.boolean().default(true),
  spoken: z.string().min(5),
  screen: z.string().default(''),
  keypoints: z
    .array(
      z.object({
        id: z.string().min(1),
        tier: z.enum(['must', 'should', 'bonus']),
        weight: z.number().min(1),
        text: z.string().min(3),
      }),
    )
    .min(1),
  probes: z.record(z.string()).default({}),
  stretch: z.string().default(''),
  redFlags: z.array(z.string()).default([]),
  modelAnswer: z.string().default(''),
  hints: z.array(z.string()).length(3),
  hintReveals: z.array(z.array(z.string())).length(3),
  code: z
    .object({
      language: z.string().min(1),
      starterCode: z.string().min(1),
      entry: z.string().min(1),
      visibleTests: z.array(testCaseSchema).min(1),
      hiddenTests: z.array(testCaseSchema).default([]),
      expectedComplexity: z.string().default(''),
    })
    .optional(),
});

const bankCache = new Map();

function loadJsonBank(filename) {
  if (bankCache.has(filename)) {
    return bankCache.get(filename);
  }
  const fullPath = path.join(BANK_DIR, filename);
  const raw = JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
  const validated = z.array(bankQuestionSchema).parse(raw);
  bankCache.set(filename, validated);
  return validated;
}

export function getBankForType(interviewType) {
  if (interviewType === 'capstone_viva') {
    return loadJsonBank('capstoneViva.bank.json');
  }
  if (interviewType === 'role_qa') {
    return loadJsonBank('roleQa.bank.json');
  }
  return [];
}

function mapRoleToTag(role = '') {
  const r = role.toLowerCase();
  if (r.includes('front') || r.includes('react') || r.includes('ui')) return 'frontend';
  if (r.includes('node') || r.includes('back') || r.includes('api')) return 'backend';
  if (r.includes('full')) return 'full-stack';
  return '';
}

function pickClosestDifficulty(pool, targetLevel) {
  const scored = [...pool].sort((a, b) => {
    const da = Math.abs(a.difficulty - targetLevel);
    const db = Math.abs(b.difficulty - targetLevel);
    return da - db;
  });
  return scored;
}

/**
 * Selects curated questions matching the interview type's phase template,
 * excluding question IDs used in the user's recent sessions.
 * Reports missing slots so `PLAN` LLM only fills gaps (custom roles, unbanked types).
 *
 * @param {Object} params
 * @param {string} params.interviewType
 * @param {string} params.role
 * @param {string} params.difficulty
 * @param {string[]} [params.excludeIds=[]]
 * @returns {{ questions: Array<Object>, missingSlots: Array<{ phase: string, difficulty: number, scored: boolean }>, targetDifficulty: number }}
 */
export function selectBankQuestions({
  interviewType = 'role_qa',
  role = 'Full-Stack Engineer',
  difficulty = 'mid',
  excludeIds = [],
}) {
  const phases = getPhaseTemplate(interviewType);
  const bank = getBankForType(interviewType);
  const targetDifficulty =
    interviewType === 'capstone_viva' ? 2 : DIFFICULTY_TO_LEVEL[difficulty] || 2;
  const roleTag = interviewType === 'role_qa' ? mapRoleToTag(role) : '';
  const excluded = new Set(excludeIds);
  const usedIds = new Set();

  const questions = [];
  const missingSlots = [];

  for (const phaseSpec of phases) {
    let pickedForPhase = 0;

    if (bank.length > 0 && (interviewType === 'capstone_viva' || roleTag)) {
      const roleFilter = (q) =>
        !roleTag || !q.roleTags?.length || q.roleTags.includes(roleTag);

      // Prefer non-excluded questions first, then allow fallback to bank if user exhausted pool
      const freshPool = bank.filter(
        (q) => q.phase === phaseSpec.id && !usedIds.has(q.id) && !excluded.has(q.id) && roleFilter(q),
      );
      const reusePool = bank.filter(
        (q) => q.phase === phaseSpec.id && !usedIds.has(q.id) && roleFilter(q),
      );

      const ordered = [
        ...pickClosestDifficulty(freshPool, targetDifficulty),
        ...pickClosestDifficulty(
          reusePool.filter((q) => !freshPool.some((f) => f.id === q.id)),
          targetDifficulty,
        ),
      ];

      // Ensure at most one JS coding question if phase has 2 applied questions (for Role Q&A realism)
      let pickedCoding = false;
      for (const candidate of ordered) {
        if (pickedForPhase >= phaseSpec.count) break;
        if (candidate.code && pickedCoding && phaseSpec.count > 1) continue;
        if (candidate.code) pickedCoding = true;
        usedIds.add(candidate.id);
        questions.push({
          ...candidate,
          source: { type: 'bank', ref: candidate.id, lines: '' },
        });
        pickedForPhase += 1;
      }
    }

    while (pickedForPhase < phaseSpec.count) {
      missingSlots.push({
        phase: phaseSpec.id,
        difficulty: targetDifficulty,
        scored: phaseSpec.scored,
      });
      pickedForPhase += 1;
    }
  }

  return {
    questions,
    missingSlots,
    targetDifficulty,
  };
}

/**
 * Strips all hidden rubric/answer/hiddenTests fields before returning a question to the client.
 *
 * @param {Object | null | undefined} question
 * @returns {Object | null}
 */
export function sanitizeQuestionForClient(question) {
  if (!question) return null;
  return {
    id: question.id,
    phase: question.phase,
    competency: question.competency,
    difficulty: question.difficulty,
    scored: question.scored !== false,
    spoken: question.spoken,
    screen: question.screen || '',
    hintsAvailable: Array.isArray(question.hints) ? question.hints.length : 0,
    hasCode: Boolean(question.code),
    code: question.code
      ? {
          language: question.code.language || 'javascript',
          starterCode: question.code.starterCode || '',
          entry: question.code.entry || '',
          visibleTests: question.code.visibleTests || [],
          expectedComplexity: question.code.expectedComplexity || '',
        }
      : null,
  };
}
