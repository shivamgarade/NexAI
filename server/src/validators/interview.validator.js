import { z } from 'zod';

const consentFlagsSchema = z
  .object({
    useResume: z.boolean().optional().default(false),
    useProjectFiles: z.boolean().optional().default(false),
    usePastWeaknesses: z.boolean().optional().default(false),
  })
  .optional();

export const startInterviewSchema = z.object({
  interviewType: z
    .enum(['role_qa', 'capstone_viva', 'coding_dsa', 'system_design', 'behavioral'])
    .optional()
    .default('role_qa'),
  mode: z.enum(['strict', 'coach']).optional().default('strict'),
  role: z
    .string({ required_error: 'Role is required' })
    .trim()
    .min(2, 'Role must be at least 2 characters')
    .max(100, 'Role must not exceed 100 characters'),
  difficulty: z.enum(['junior', 'mid', 'senior'], {
    required_error: 'Difficulty level is required (junior, mid, senior)',
  }),
  topic: z
    .string({ required_error: 'Topic is required' })
    .trim()
    .min(2, 'Topic must be at least 2 characters')
    .max(200, 'Topic must not exceed 200 characters'),
  durationMinutes: z.number().int().min(5).max(90).optional().default(20),
  consentFlags: consentFlagsSchema,
  model: z.enum(['flash', 'pro']).optional(),
  isSimulation: z.boolean().optional(),
});

export const respondInterviewSchema = z.object({
  turnId: z.string().trim().min(1).max(120).optional(),
  action: z.enum(['answer', 'skip', 'repeat']).optional().default('answer'),
  content: z
    .string()
    .trim()
    .max(8000, 'Response content cannot exceed 8000 characters')
    .optional()
    .default(''),
  codeSolution: z.string().max(30000).optional(),
  language: z.string().max(50).optional(),
  inputMode: z.enum(['text', 'voice']).optional().default('text'),
  runResult: z.record(z.any()).nullable().optional(),
  model: z.enum(['flash', 'pro']).optional(),
  isSimulation: z.boolean().optional(),
}).refine(
  (data) => data.action !== 'answer' || Boolean(data.content?.trim() || data.codeSolution?.trim()),
  { message: 'Response content cannot be empty', path: ['content'] },
);

export const interviewHintSchema = z.object({
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
});

export const interviewClarifySchema = z.object({
  query: z
    .string({ required_error: 'Question is required' })
    .trim()
    .min(1, 'Question cannot be empty')
    .max(1500, 'Question cannot exceed 1500 characters'),
  model: z.enum(['flash', 'pro']).optional(),
  isSimulation: z.boolean().optional(),
});

export const interviewBuddySchema = z.object({
  query: z
    .string({ required_error: 'Query is required for AI Interview Buddy' })
    .trim()
    .min(1, 'Query cannot be empty')
    .max(3000, 'Query cannot exceed 3000 characters'),
  hintLevel: z.string().max(50).optional(),
  codeContext: z.string().max(30000).optional(),
  model: z.enum(['flash', 'pro']).optional(),
  isSimulation: z.boolean().optional(),
});

export const interviewIdParamSchema = z.object({
  id: z
    .string({ required_error: 'Interview ID is required' })
    .regex(/^[0-9a-fA-F]{24}$/, 'Invalid interview ID format'),
});

export const interviewTtsSchema = z.object({
  text: z
    .string({ required_error: 'Text is required for TTS synthesis' })
    .trim()
    .min(1, 'Text cannot be empty')
    .max(5000, 'Text must not exceed 5000 characters'),
  engine: z.enum(['edge', 'gemini']).default('edge').optional(),
  voice: z.string().trim().max(100).optional(),
  style: z.string().trim().max(200).optional(),
  sessionId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid session ID format').optional(),
  isSimulation: z.boolean().optional(),
});
