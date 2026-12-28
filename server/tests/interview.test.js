import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { InterviewSession } from '../src/models/InterviewSession.js';
import { LibraryItem } from '../src/models/LibraryItem.js';
import { UsageLog } from '../src/models/UsageLog.js';
import { generateAccessToken } from '../src/utils/token.js';
import { ApiError } from '../src/utils/ApiError.js';
import * as interviewAgent from '../src/agents/interview.agent.js';
import * as geminiService from '../src/services/gemini.service.js';
import * as edgeTtsService from '../src/services/edgeTts.service.js';

describe('AI Interview Engine v2 Integration Tests', () => {
  let userA = null;
  let userB = null;
  let tokenA = '';
  let tokenB = '';

  beforeAll(async () => {
    await connectDB();
  });

  const cleanupRecords = async (userIds) => {
    if (!userIds?.length) return;
    await InterviewSession.deleteMany({ userId: { $in: userIds } });
    await LibraryItem.deleteMany({ userId: { $in: userIds } });
    await UsageLog.deleteMany({ userId: { $in: userIds } });
    await User.deleteMany({ _id: { $in: userIds } });
  };

  afterAll(async () => {
    const testUsers = await User.find({ email: /@interviewtest\.nexai\.test$/ }).select('_id');
    await cleanupRecords(testUsers.map((u) => u._id));
    await disconnectDB();
  });

  beforeEach(async () => {
    if (userA || userB) {
      await cleanupRecords([userA?._id, userB?._id].filter(Boolean));
    }

    userA = await User.create({
      email: `user_a_${Date.now()}_${Math.random()}@interviewtest.nexai.test`,
      wallet: { creditsRemaining: 100, tier: 'free', totalTokensConsumed: 0 },
    });

    userB = await User.create({
      email: `user_b_${Date.now()}_${Math.random()}@interviewtest.nexai.test`,
      wallet: { creditsRemaining: 100, tier: 'free', totalTokensConsumed: 0 },
    });

    tokenA = generateAccessToken(userA);
    tokenB = generateAccessToken(userB);
    vi.restoreAllMocks();
  });

  describe('Authentication & User Isolation', () => {
    it('rejects unauthenticated requests with 401', async () => {
      const res = await request(app).get('/api/interview');
      expect(res.status).toBe(401);
    });

    it('isolates interview sessions strictly by userId and never leaks blueprint', async () => {
      const startB = await request(app)
        .post('/api/interview/start')
        .set('Authorization', `Bearer ${tokenB}`)
        .send({
          interviewType: 'role_qa',
          role: 'Frontend React',
          difficulty: 'mid',
          topic: 'React Hooks',
          isSimulation: true,
        });
      expect(startB.status).toBe(201);
      expect(startB.body.session.blueprint).toBeUndefined();
      expect(startB.body.session.activeQuestion?.keypoints).toBeUndefined();
      expect(startB.body.session.activeQuestion?.modelAnswer).toBeUndefined();

      const getAsA = await request(app)
        .get(`/api/interview/${startB.body.session._id}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(getAsA.status).toBe(404);

      const listA = await request(app)
        .get('/api/interview')
        .set('Authorization', `Bearer ${tokenA}`);
      expect(listA.status).toBe(200);
      expect(listA.body.interviews).toHaveLength(0);

      const getAsB = await request(app)
        .get(`/api/interview/${startB.body.session._id}`)
        .set('Authorization', `Bearer ${tokenB}`);
      expect(getAsB.status).toBe(200);
      expect(getAsB.body.interview.blueprint).toBeUndefined();
    });
  });

  describe('POST /api/interview/start (Bank-first & credit gate)', () => {
    it('rejects invalid input payload with 400', async () => {
      const res = await request(app)
        .post('/api/interview/start')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ role: 'X', difficulty: 'invalid', topic: '' });
      expect(res.status).toBe(400);
    });

    it('blocks live session start with 402 when user has 0 credits', async () => {
      await User.findByIdAndUpdate(userA._id, { 'wallet.creditsRemaining': 0 });
      const res = await request(app)
        .post('/api/interview/start')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          interviewType: 'role_qa',
          role: 'Full-Stack Engineer',
          difficulty: 'mid',
          topic: 'Node.js APIs',
        });
      expect(res.status).toBe(402);
    });

    it('starts a bank-first role_qa session with 0 PLAN tokens and hides blueprint', async () => {
      const planSpy = vi.spyOn(interviewAgent, 'planInterviewGaps');
      const res = await request(app)
        .post('/api/interview/start')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          interviewType: 'role_qa',
          mode: 'strict',
          role: 'Full-Stack Engineer',
          difficulty: 'mid',
          topic: 'REST & Auth',
        });
      expect(res.status).toBe(201);
      expect(planSpy).not.toHaveBeenCalled();
      expect(res.body.session.engineVersion).toBe(2);
      expect(res.body.session.blueprint).toBeUndefined();
      expect(res.body.session.activeQuestion?.spoken).toBeTruthy();
      expect(res.body.creditsDeducted).toBe(0);
    });
  });

  describe('Respond, Idempotency, 0-Token Skip/Repeat & Hints', () => {
    it('streams structured TURN response, meters tokens, enforces turnId idempotency, and serves 0-token hints', async () => {
      const startRes = await request(app)
        .post('/api/interview/start')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          interviewType: 'role_qa',
          mode: 'strict',
          role: 'Full-Stack Engineer',
          difficulty: 'mid',
          topic: 'REST APIs',
        });
      const sessionId = startRes.body.session._id;

      // Hint L1 & L2 allowed in Strict (0 credits); L3 locked with 403
      const h1 = await request(app)
        .post(`/api/interview/${sessionId}/hint`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ level: 1 });
      expect(h1.status).toBe(200);
      expect(h1.body.creditsDeducted).toBe(0);
      expect(h1.body.hint).toBeTruthy();

      const h3 = await request(app)
        .post(`/api/interview/${sessionId}/hint`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ level: 3 });
      expect(h3.status).toBe(403);

      // 0-token Repeat even with 0 credits
      await User.findByIdAndUpdate(userA._id, { 'wallet.creditsRemaining': 0 });
      const repeatRes = await request(app)
        .post(`/api/interview/${sessionId}/respond`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ turnId: 'rep-1', action: 'repeat' });
      expect(repeatRes.status).toBe(200);
      expect(repeatRes.text).toContain('event: done');

      // Restore credits for live metered TURN
      await User.findByIdAndUpdate(userA._id, { 'wallet.creditsRemaining': 100 });
      const turnSpy = vi
        .spyOn(interviewAgent, 'analyzeAndStreamTurn')
        .mockImplementation(async ({ onSayDelta }) => {
          onSayDelta?.('Can you explain the root cause?');
          return {
            analysis: {
              intent: 'answer',
              marks: [{ id: 'k1', quote: 'I built auth', mark: 'met' }],
              action: 'NEXT',
              targetKeypoint: null,
              say: '',
            },
            streamedSay: 'Can you explain the root cause?',
            tokensUsed: 300,
            failed: false,
          };
        });

      const first = await request(app)
        .post(`/api/interview/${sessionId}/respond`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ turnId: 'turn-uuid-1', content: 'I built auth middleware and fixed token race.' });
      expect(first.status).toBe(200);
      expect(first.text).toContain('event: done');
      expect(turnSpy).toHaveBeenCalledTimes(1);

      const userAfter = await User.findById(userA._id);
      expect(userAfter.wallet.creditsRemaining).toBe(97);

      // Duplicate turnId replays safely without invoking LLM or double-charging
      const dup = await request(app)
        .post(`/api/interview/${sessionId}/respond`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ turnId: 'turn-uuid-1', content: 'I built auth middleware and fixed token race.' });
      expect(dup.status).toBe(200);
      expect(dup.text).toContain('"duplicate":true');
      expect(turnSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('De-Contaminated Conclude, Honest Grading Failure & Simulation', () => {
    it('keeps status=grading (no fake word-count score) on GRADE failure and recovers via retry-grade', async () => {
      const startRes = await request(app)
        .post('/api/interview/start')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          interviewType: 'capstone_viva',
          role: 'MSBTE Capstone Viva',
          difficulty: 'mid',
          topic: 'Defense',
        });
      const sessionId = startRes.body.session._id;

      // Fail GRADE explicitly
      vi.spyOn(interviewAgent, 'gradeInterviewSession').mockRejectedValueOnce(
        new ApiError(502, 'GRADING_FAILED', 'Bad grader JSON'),
      );

      const failRes = await request(app)
        .post(`/api/interview/${sessionId}/conclude`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(failRes.status).toBe(502);

      const stuck = await InterviewSession.findById(sessionId);
      expect(stuck.status).toBe('grading');
      expect(stuck.scorecard).toBeNull();

      // Retry succeeds with deterministic Report v2
      vi.spyOn(interviewAgent, 'gradeInterviewSession').mockResolvedValueOnce({
        gradeOutput: { questions: [], summary: 'Retry succeeded cleanly.' },
        tokensUsed: 200,
        graderModel: 'gemini-3.5-flash-lite',
      });

      const retryRes = await request(app)
        .post(`/api/interview/${sessionId}/retry-grade`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(retryRes.status).toBe(200);
      expect(retryRes.body.session.scorecard.reportVersion).toBe(2);
      expect(retryRes.body.session.scorecard.displayLabel).toBe('Incomplete');
    });

    it('runs full 0-credit simulation lifecycle producing Report v2 and LibraryItem', async () => {
      await User.findByIdAndUpdate(userA._id, { 'wallet.creditsRemaining': 0 });

      const start = await request(app)
        .post('/api/interview/start')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          interviewType: 'capstone_viva',
          mode: 'coach',
          role: 'MSBTE Capstone Viva',
          difficulty: 'mid',
          topic: 'Defense',
          isSimulation: true,
        });
      expect(start.status).toBe(201);
      const sessionId = start.body.session._id;

      // Answer enough turns to traverse through core Viva phases (probes + advances)
      for (let i = 0; i < 12; i++) {
        const res = await request(app)
          .post(`/api/interview/${sessionId}/respond`)
          .set('Authorization', `Bearer ${tokenA}`)
          .send({
            turnId: `sim-t-${i}`,
            content: 'We built an Express backend with MongoDB Atlas, Zod validation, atomic credit metering, bcrypt auth, JWT refresh cookies, and React client.',
            isSimulation: true,
          });
        expect(res.status).toBe(200);
        if (res.text.includes('"wrapped":true')) break;
      }

      const conclude = await request(app)
        .post(`/api/interview/${sessionId}/conclude`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ isSimulation: true });
      expect(conclude.status).toBe(200);
      expect(conclude.body.session.scorecard.reportVersion).toBe(2);
      expect(conclude.body.session.scorecard.isIncomplete).toBe(false);
      expect(conclude.body.session.scorecard.dimensions.projectUnderstanding).toBeDefined();
      expect(conclude.body.libraryItem).toBeTruthy();

      const userAfter = await User.findById(userA._id);
      expect(userAfter.wallet.creditsRemaining).toBe(0);
    });
  });

  describe('POST /api/interview/tts (Dual-Engine Voice)', () => {
    it('rejects unauthenticated requests with 401', async () => {
      const res = await request(app).post('/api/interview/tts').send({ text: 'Hello' });
      expect(res.status).toBe(401);
    });

    it('rejects empty text with 400', async () => {
      const res = await request(app)
        .post('/api/interview/tts')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ text: '   ' });
      expect(res.status).toBe(400);
    });

    it('returns 204 in simulation mode without invoking TTS', async () => {
      const gemSpy = vi.spyOn(geminiService, 'generateSpeech');
      const edgeSpy = vi.spyOn(edgeTtsService, 'synthesizeEdgeSpeech');
      const res = await request(app)
        .post('/api/interview/tts')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ text: 'Hello candidate', isSimulation: true });
      expect(res.status).toBe(204);
      expect(gemSpy).not.toHaveBeenCalled();
      expect(edgeSpy).not.toHaveBeenCalled();
    });

    it('synthesizes audio via Edge Neural TTS by default with 0 credits even at 0 balance', async () => {
      await User.findByIdAndUpdate(userA._id, { 'wallet.creditsRemaining': 0 });
      const fakeMp3 = Buffer.from('ID3fake_mp3_bytes');
      vi.spyOn(edgeTtsService, 'synthesizeEdgeSpeech').mockResolvedValueOnce({
        audioBuffer: fakeMp3,
        mimeType: 'audio/mpeg',
        voice: 'en-US-ChristopherNeural',
      });

      const res = await request(app)
        .post('/api/interview/tts')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ text: 'Walk me through your API.' });
      expect(res.status).toBe(200);
      expect(res.headers['x-engine']).toBe('edge');
      expect(res.headers['x-credits-deducted']).toBe('0');
    });

    it('synthesizes audio via Gemini TTS and meters credits when engine is gemini', async () => {
      vi.spyOn(geminiService, 'generateSpeech').mockResolvedValueOnce({
        audioBuffer: Buffer.from('RIFFfakewav'),
        mimeType: 'audio/wav',
        totalTokens: 200,
      });

      const res = await request(app)
        .post('/api/interview/tts')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ text: 'Hello', engine: 'gemini' });
      expect(res.status).toBe(200);
      expect(res.headers['x-engine']).toBe('gemini');
      expect(res.headers['x-credits-deducted']).toBe('2');
    });

    it('blocks Gemini TTS with 402 when credits are 0 in strict mode', async () => {
      await User.findByIdAndUpdate(userA._id, { 'wallet.creditsRemaining': 0 });
      const res = await request(app)
        .post('/api/interview/tts')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ text: 'Hello', engine: 'gemini' });
      expect(res.status).toBe(402);
    });
  });
});
