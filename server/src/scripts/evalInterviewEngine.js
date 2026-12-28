import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getBankForType } from '../services/interviewBank.service.js';
import { getAnchorDimensions } from '../services/interviewRubrics.js';
import { computeReport } from '../services/interviewScorer.js';
import { gradeInterviewSession } from '../agents/interview.agent.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FIXTURE_PATH = path.join(__dirname, '..', '..', 'tests', 'fixtures', 'interviews', 'goldenSet.json');

/**
 * Calibration runner: executes goldenSet.json through the real Flash-Lite GRADE step
 * and deterministic scorer, reporting band pass rate and quote verification rate.
 * Usage: npm --workspace=server run eval:interview
 */
async function main() {
  const fixtures = JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf-8'));
  const banks = {
    role_qa: new Map(getBankForType('role_qa').map((q) => [q.id, q])),
    capstone_viva: new Map(getBankForType('capstone_viva').map((q) => [q.id, q])),
  };

  let passed = 0;
  let totalQuotes = 0;
  let verifiedQuotes = 0;

  for (const fx of fixtures) {
    const q = banks[fx.interviewType]?.get(fx.qId);
    if (!q) {
      console.warn(`Skipping ${fx.id}: question ${fx.qId} not found`);
      continue;
    }

    const turnId = `eval-${fx.id}`;
    const anchorDimensions = getAnchorDimensions(fx.interviewType, fx.difficulty);

    const { gradeOutput, graderModel } = await gradeInterviewSession({
      questionsPayload: [
        {
          qId: q.id,
          phase: q.phase,
          scored: true,
          rubric: {
            keypoints: q.keypoints.map((k) => ({ id: k.id, tier: k.tier, text: k.text })),
            redFlags: q.redFlags || [],
          },
          probesAsked: 0,
          candidateTurns: [{ turnId, inputMode: fx.style === 'stt_hinglish' ? 'voice' : 'text', text: fx.answer, code: '' }],
          testResult: null,
        },
      ],
      anchorDimensions,
      role: fx.interviewType === 'capstone_viva' ? 'MSBTE Capstone Viva' : 'Full-Stack Engineer',
      interviewType: fx.interviewType,
      difficulty: fx.difficulty,
    });

    const report = computeReport({
      session: {
        interviewType: fx.interviewType,
        difficulty: fx.difficulty,
        mode: 'strict',
        topic: q.competency,
        turns: [{ turnId, qId: q.id, who: 'user', kind: 'answer', text: fx.answer, code: '' }],
        ledger: [{ qId: q.id, outcome: 'answered', hintLevels: [], nudged: false, revealedKeypoints: [] }],
      },
      blueprint: { targetDifficulty: q.difficulty, questions: [q] },
      gradeOutput,
      graderModel,
    });

    const [lo, hi] = fx.expectedBand;
    const ok = report.overallScore >= lo && report.overallScore <= hi;
    if (ok) passed += 1;
    totalQuotes += 1;
    verifiedQuotes += report.quoteVerificationRate / 100;

    console.log(
      `${ok ? 'PASS' : 'FAIL'} ${fx.id} [${fx.style}] -> ${report.overallScore}/100 (${report.displayLabel}) expected [${lo}-${hi}] quoteRate=${report.quoteVerificationRate}%`,
    );
  }

  console.log(
    `\nSummary: ${passed}/${fixtures.length} inside target band | Avg Quote Verification: ${Math.round((verifiedQuotes / Math.max(1, totalQuotes)) * 100)}%`,
  );
  process.exit(passed === fixtures.length ? 0 : 1);
}

main().catch((err) => {
  console.error('Evaluation failed:', err.message);
  process.exit(1);
});
