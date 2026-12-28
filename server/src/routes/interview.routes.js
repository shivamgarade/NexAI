import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { auth } from '../middleware/auth.js';
import { creditCheck } from '../middleware/creditCheck.js';
import { validate } from '../middleware/validate.js';
import {
  startInterviewSchema,
  respondInterviewSchema,
  interviewHintSchema,
  interviewClarifySchema,
  interviewBuddySchema,
  interviewIdParamSchema,
  interviewTtsSchema,
} from '../validators/interview.validator.js';
import {
  startInterview,
  respondInterview,
  requestInterviewHint,
  clarifyInterviewQuestion,
  askInterviewBuddy,
  concludeInterview,
  retryGradeInterview,
  getInterviews,
  getInterviewById,
  synthesizeInterviewSpeech,
} from '../controllers/interview.controller.js';

const router = Router();

const aiLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) =>
    process.env.NODE_ENV === 'test' ||
    req.body?.isSimulation === true ||
    req.headers?.['x-simulation'] === 'true' ||
    req.body?.action === 'skip' ||
    req.body?.action === 'repeat',
  message: {
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'Too many AI requests from this IP, please try again shortly',
      details: null,
    },
  },
});

router.use(auth);

router.get('/', getInterviews);
router.post('/start', aiLimiter, creditCheck, validate({ body: startInterviewSchema }), startInterview);
router.get('/:id', validate({ params: interviewIdParamSchema }), getInterviewById);
router.post(
  '/:id/respond',
  aiLimiter,
  validate({ params: interviewIdParamSchema, body: respondInterviewSchema }),
  // Bypass creditCheck on 0-token Skip/Repeat actions
  (req, res, next) => {
    if (req.body?.action === 'skip' || req.body?.action === 'repeat') return next();
    return creditCheck(req, res, next);
  },
  respondInterview,
);
router.post(
  '/:id/hint',
  validate({ params: interviewIdParamSchema, body: interviewHintSchema }),
  requestInterviewHint,
);
router.post(
  '/:id/clarify',
  aiLimiter,
  creditCheck,
  validate({ params: interviewIdParamSchema, body: interviewClarifySchema }),
  clarifyInterviewQuestion,
);
// Legacy buddy alias redirected cleanly onto rubric-free clarify
router.post(
  '/:id/buddy',
  aiLimiter,
  creditCheck,
  validate({ params: interviewIdParamSchema, body: interviewBuddySchema }),
  askInterviewBuddy,
);
router.post(
  '/:id/conclude',
  aiLimiter,
  creditCheck,
  validate({ params: interviewIdParamSchema }),
  concludeInterview,
);
router.post(
  '/:id/retry-grade',
  aiLimiter,
  creditCheck,
  validate({ params: interviewIdParamSchema }),
  retryGradeInterview,
);
router.post(
  '/tts',
  aiLimiter,
  validate({ body: interviewTtsSchema }),
  // Edge Neural TTS is the free default (0 credits), even when engine is omitted
  (req, res, next) => {
    if (!req.body?.engine || req.body.engine === 'edge') return next();
    return creditCheck(req, res, next);
  },
  synthesizeInterviewSpeech,
);

export default router;
