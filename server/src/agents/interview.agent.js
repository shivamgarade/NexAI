import { z } from 'zod';
import { generateContent, streamContent } from '../services/gemini.service.js';
import { getModelName } from '../config/gemini.js';
import { ApiError } from '../utils/ApiError.js';
import {
  PLAN_SYSTEM_PROMPT,
  TURN_SYSTEM_PROMPT,
  CLARIFY_SYSTEM_PROMPT,
  GRADE_SYSTEM_PROMPT,
} from './prompts/interview.prompt.js';
import { BARS_ANCHORS } from '../services/interviewRubrics.js';
import { createJsonSayExtractor } from '../utils/streamingJsonField.js';
import { logger } from '../utils/logger.js';

const planQuestionZodSchema = z.object({
  id: z.string().min(2),
  phase: z.string().min(1),
  competency: z.string().min(1),
  difficulty: z.number().int().min(1).max(3),
  scored: z.boolean(),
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
});

const planOutputSchema = z.object({
  questions: z.array(planQuestionZodSchema).min(1),
});

const turnOutputSchema = z.object({
  intent: z.enum(['answer', 'clarify', 'thinking', 'skip', 'off_topic', 'manipulation']),
  marks: z
    .array(
      z.object({
        id: z.string(),
        quote: z.string().default(''),
        mark: z.enum(['met', 'partial', 'missed']),
      }),
    )
    .default([]),
  action: z.string(),
  targetKeypoint: z.string().nullable().optional(),
  say: z.string().default(''),
});

const gradeOutputSchema = z.object({
  questions: z.array(
    z.object({
      qId: z.string(),
      marks: z
        .array(
          z.object({
            id: z.string(),
            turnId: z.string().optional().default(''),
            quote: z.string().default(''),
            mark: z.enum(['met', 'partial', 'missed']),
          }),
        )
        .default([]),
      redFlags: z
        .array(
          z.object({
            flag: z.string(),
            quote: z.string().default(''),
          }),
        )
        .default([]),
      anchors: z
        .array(
          z.object({
            dimension: z.string(),
            quote: z.string().default(''),
            level: z.number().int().min(1).max(4),
          }),
        )
        .default([]),
      missing: z.array(z.string()).default([]),
      nextStep: z.string().default(''),
    }),
  ),
  summary: z.string().default(''),
});

function parseJsonOutput(text) {
  let cleaned = (text || '').trim();
  if (cleaned.startsWith('```')) {
    cleaned = cleaned
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/```\s*$/, '')
      .trim();
  }
  return JSON.parse(cleaned);
}

const PLAN_RESPONSE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          phase: { type: 'string' },
          competency: { type: 'string' },
          difficulty: { type: 'integer' },
          scored: { type: 'boolean' },
          spoken: { type: 'string' },
          screen: { type: 'string' },
          keypoints: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                tier: { type: 'string', enum: ['must', 'should', 'bonus'] },
                weight: { type: 'integer' },
                text: { type: 'string' },
              },
              required: ['id', 'tier', 'weight', 'text'],
            },
          },
          probes: { type: 'object' },
          stretch: { type: 'string' },
          redFlags: { type: 'array', items: { type: 'string' } },
          modelAnswer: { type: 'string' },
          hints: { type: 'array', items: { type: 'string' } },
          hintReveals: { type: 'array', items: { type: 'array', items: { type: 'string' } } },
        },
        required: [
          'id',
          'phase',
          'competency',
          'difficulty',
          'scored',
          'spoken',
          'keypoints',
          'probes',
          'modelAnswer',
          'hints',
          'hintReveals',
        ],
      },
    },
  },
  required: ['questions'],
};

function buildTurnResponseJsonSchema(allowedActions, keypointIds) {
  return {
    type: 'object',
    properties: {
      intent: {
        type: 'string',
        enum: ['answer', 'clarify', 'thinking', 'skip', 'off_topic', 'manipulation'],
      },
      marks: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: keypointIds.length ? { type: 'string', enum: keypointIds } : { type: 'string' },
            quote: { type: 'string' },
            mark: { type: 'string', enum: ['met', 'partial', 'missed'] },
          },
          required: ['id', 'quote', 'mark'],
        },
      },
      action: {
        type: 'string',
        enum: allowedActions.length ? allowedActions : ['NEXT'],
      },
      targetKeypoint: { type: 'string', nullable: true },
      say: { type: 'string' },
    },
    required: ['intent', 'marks', 'action', 'say'],
  };
}

const GRADE_RESPONSE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          qId: { type: 'string' },
          marks: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                turnId: { type: 'string' },
                quote: { type: 'string' },
                mark: { type: 'string', enum: ['met', 'partial', 'missed'] },
              },
              required: ['id', 'turnId', 'quote', 'mark'],
            },
          },
          redFlags: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                flag: { type: 'string' },
                quote: { type: 'string' },
              },
              required: ['flag', 'quote'],
            },
          },
          anchors: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                dimension: { type: 'string' },
                quote: { type: 'string' },
                level: { type: 'integer' },
              },
              required: ['dimension', 'quote', 'level'],
            },
          },
          missing: { type: 'array', items: { type: 'string' } },
          nextStep: { type: 'string' },
        },
        required: ['qId', 'marks', 'redFlags', 'anchors', 'missing', 'nextStep'],
      },
    },
    summary: { type: 'string' },
  },
  required: ['questions', 'summary'],
};

/**
 * Generates only missing/custom/non-bank blueprint questions using structured JSON.
 * Deprecated `temperature` is intentionally omitted for Gemini 3.5+ models.
 */
export async function planInterviewGaps({
  interviewType,
  role,
  difficulty,
  topic,
  missingSlots = [],
  model = 'flash',
}) {
  if (!missingSlots.length) {
    return { questions: [], tokensUsed: 0 };
  }

  const inputPayload = {
    interviewType,
    role,
    seniority: difficulty,
    topic,
    missingSlots,
  };

  let lastError = null;
  let totalTokens = 0;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await generateContent({
        contents: [{ role: 'user', parts: [{ text: JSON.stringify(inputPayload) }] }],
        model,
        systemInstruction: PLAN_SYSTEM_PROMPT,
        config: {
          responseMimeType: 'application/json',
          responseJsonSchema: PLAN_RESPONSE_JSON_SCHEMA,
          thinkingConfig: { thinkingLevel: 'low' },
        },
      });
      totalTokens += result.totalTokens || 0;
      const parsed = parseJsonOutput(result.text);
      const validated = planOutputSchema.parse(parsed);
      return {
        questions: validated.questions.map((q, idx) => ({
          ...q,
          id: q.id || `llm-${missingSlots[idx]?.phase || 'slot'}-${idx + 1}`,
          source: { type: 'llm', ref: role, lines: '' },
        })),
        tokensUsed: totalTokens,
      };
    } catch (err) {
      lastError = err;
      logger.warn({ attempt, error: err.message }, 'PLAN gap generation attempt failed');
    }
  }

  throw new ApiError(502, 'PLAN_FAILED', lastError?.message || 'Failed to plan interview questions');
}

/**
 * Single streamed structured TURN call (`responseJsonSchema` with `say` last).
 * Emits incremental `say` deltas via `onSayDelta` while buffering full JSON for Zod validation.
 * Retries once on malformed JSON; caller falls back to blueprint planned lines if both fail.
 */
export async function analyzeAndStreamTurn({
  mode = 'strict',
  question,
  thread = [],
  latestCode = '',
  testSummary = null,
  allowedActions = ['NEXT'],
  inputMode = 'text',
  model = 'flash',
  onSayDelta,
  isConnected = () => true,
}) {
  const keypointIds = (question.keypoints || []).map((k) => k.id);
  const inputPayload = {
    mode,
    inputMode,
    question: {
      spoken: question.spoken,
      screen: question.screen || '',
      keypoints: (question.keypoints || []).map((k) => ({ id: k.id, tier: k.tier, text: k.text })),
    },
    thread: thread.slice(-8).map((t) => ({ who: t.who, text: t.text })),
    latestCode: latestCode || '',
    testSummary,
    allowedActions,
  };

  const schema = buildTurnResponseJsonSchema(allowedActions, keypointIds);
  let totalTokens = 0;
  let lastError = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    const extractor = createJsonSayExtractor();
    let streamedSay = '';

    try {
      const stream = streamContent({
        contents: [{ role: 'user', parts: [{ text: JSON.stringify(inputPayload) }] }],
        model,
        systemInstruction: TURN_SYSTEM_PROMPT,
        config: {
          responseMimeType: 'application/json',
          responseJsonSchema: schema,
          thinkingConfig: { thinkingLevel: 'minimal' },
        },
      });

      for await (const chunk of stream) {
        if (!isConnected()) break;
        if (chunk.text) {
          const delta = extractor.push(chunk.text);
          if (delta) {
            streamedSay += delta;
            onSayDelta?.(delta);
          }
        }
        if (chunk.usageMetadata) {
          const count =
            chunk.usageMetadata.totalTokenCount ??
            (chunk.usageMetadata.promptTokenCount || 0) +
              (chunk.usageMetadata.candidatesTokenCount || 0);
          if (count > 0) totalTokens += count;
        }
      }

      const parsed = parseJsonOutput(extractor.getFullJson());
      const validated = turnOutputSchema.parse(parsed);
      return {
        analysis: validated,
        streamedSay,
        tokensUsed: totalTokens,
        failed: false,
      };
    } catch (err) {
      lastError = err;
      logger.warn({ attempt, error: err.message }, 'TURN structured call failed');
    }
  }

  return {
    analysis: { intent: 'answer', marks: [], action: 'NEXT', targetKeypoint: null, say: '' },
    streamedSay: '',
    tokensUsed: totalTokens,
    failed: true,
    error: lastError?.message || 'Turn parsing failed',
  };
}

/**
 * Narrow rubric-free clarification call. Never sees keypoints, hints, or modelAnswer.
 */
export async function* streamClarification({
  questionSpoken = '',
  questionScreen = '',
  candidateQuery = '',
  model = 'flash',
}) {
  const payload = {
    questionSpoken,
    questionScreen,
    candidateQuestion: candidateQuery,
  };

  yield* streamContent({
    contents: [{ role: 'user', parts: [{ text: JSON.stringify(payload) }] }],
    model,
    systemInstruction: CLARIFY_SYSTEM_PROMPT,
    config: {
      thinkingConfig: { thinkingLevel: 'minimal' },
    },
  });
}

/**
 * De-contaminated final GRADE call using Flash-Lite (`interviewGrader` model slot).
 * Receives ONLY rubrics + candidate turns + probes count + test results (NO interviewer praise or Coach cards).
 * Never invents a word-count score on failure; throws ApiError(502, 'GRADING_FAILED').
 */
export async function gradeInterviewSession({
  questionsPayload = [],
  anchorDimensions = [],
  role = '',
  interviewType = 'role_qa',
  difficulty = 'mid',
}) {
  const modelName = getModelName('interviewGrader');
  const anchors = {};
  for (const dim of anchorDimensions) {
    if (BARS_ANCHORS[dim]) {
      anchors[dim] = BARS_ANCHORS[dim];
    }
  }

  const inputPayload = {
    interviewType,
    role,
    seniority: difficulty,
    anchorDimensions,
    barsAnchors: anchors,
    questions: questionsPayload,
  };

  let totalTokens = 0;
  let lastError = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await generateContent({
        contents: [{ role: 'user', parts: [{ text: JSON.stringify(inputPayload) }] }],
        model: 'interviewGrader',
        systemInstruction: GRADE_SYSTEM_PROMPT,
        config: {
          responseMimeType: 'application/json',
          responseJsonSchema: GRADE_RESPONSE_JSON_SCHEMA,
          thinkingConfig: { thinkingLevel: 'low' },
        },
      });
      totalTokens += result.totalTokens || 0;
      const parsed = parseJsonOutput(result.text);
      const validated = gradeOutputSchema.parse(parsed);
      return {
        gradeOutput: validated,
        tokensUsed: totalTokens,
        graderModel: modelName,
      };
    } catch (err) {
      lastError = err;
      logger.warn({ attempt, error: err.message }, 'GRADE evaluation attempt failed');
    }
  }

  throw new ApiError(
    502,
    'GRADING_FAILED',
    `Unable to complete grading right now (${lastError?.message || 'invalid grader output'}). Please retry grading.`,
  );
}

// Re-export legacy helper names minimally in case old tests/scripts import them
export { stripInterviewMetaFromLegacy } from '../utils/legacyInterviewMeta.js';
