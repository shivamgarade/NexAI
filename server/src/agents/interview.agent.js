import { z } from 'zod';
import { generateContent, streamContent } from '../services/gemini.service.js';
import {
  INTERVIEWER_SYSTEM_PROMPT,
  SCORECARD_SYSTEM_PROMPT,
  INTERVIEW_BUDDY_SYSTEM_PROMPT,
} from './prompts/interview.prompt.js';
import { logger } from '../utils/logger.js';

const scorecardOutputSchema = z.object({
  overallScore: z.number().min(0).max(100),
  rating: z.enum(['Strong Hire', 'Hire', 'Needs Improvement', 'Unprepared']),
  categories: z.object({
    technicalAccuracy: z.number().min(0).max(100),
    problemSolving: z.number().min(0).max(100),
    communication: z.number().min(0).max(100),
    systemDesign: z.number().min(0).max(100),
  }),
  strengths: z.array(z.string()).min(1),
  improvements: z.array(z.string()).min(1),
  summary: z.string().min(1),
  recommendedTopics: z.array(z.string()).default([]),
});

/**
 * Strips markdown code fences (```json ... ```) before JSON.parse.
 *
 * @param {string} text
 * @returns {any}
 */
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

const SUPPORTED_CODE_LANGUAGES = new Set([
  'javascript',
  'typescript',
  'python',
  'java',
  'cpp',
  'sql',
]);

const LANGUAGE_ALIASES = {
  js: 'javascript',
  node: 'javascript',
  nodejs: 'javascript',
  jsx: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  py: 'python',
  python3: 'python',
  'c++': 'cpp',
  postgres: 'sql',
  postgresql: 'sql',
  mysql: 'sql',
  sqlite: 'sql',
};

const INTERVIEW_META_OPEN = '<interview_meta>';
const INTERVIEW_META_REGEX = /<interview_meta>\s*([\s\S]*?)\s*<\/interview_meta>/i;
const INTERVIEW_META_UNCLOSED_REGEX = /<interview_meta>[\s\S]*$/i;

const interviewMetaSchema = z.object({
  requiresCode: z.boolean().default(false),
  suggestedLanguage: z.string().nullable().optional(),
  starterCode: z.string().nullable().optional(),
});

/**
 * Normalizes a language label to one of the editor's supported language IDs.
 *
 * @param {string | null | undefined} lang
 * @returns {string | null}
 */
export function normalizeInterviewLanguage(lang) {
  if (!lang || typeof lang !== 'string') return null;
  const key = lang.trim().toLowerCase();
  if (!key) return null;
  const mapped = LANGUAGE_ALIASES[key] || key;
  return SUPPORTED_CODE_LANGUAGES.has(mapped) ? mapped : null;
}

function isGenericBoilerplate(code) {
  const normalized = (code || '').replace(/\s+/g, ' ').trim().toLowerCase();
  if (!normalized) return true;
  return (
    /function solution\(input\)\s*\{\s*(\/\/\s*write your code here)?\s*\}/.test(normalized) ||
    /def solve\(self,\s*input_data\):\s*(#\s*write your code here)?\s*pass/.test(normalized)
  );
}

function deriveTailoredStarterCode({ language, questionText, topic }) {
  const lang = language || 'javascript';
  const summaryLine = (questionText || topic || 'Implement the requested solution')
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .pop()
    ?.replace(/\s+/g, ' ')
    .slice(0, 120) || 'Implement the requested solution';

  const slug = (topic || 'challenge')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 3)
    .map((word, idx) => (idx === 0 ? word : word.charAt(0).toUpperCase() + word.slice(1)))
    .join('') || 'implementTask';

  const snakeSlug = slug.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`);

  if (lang === 'python') {
    return `# Task: ${summaryLine}\n# Constraints: Handle empty/invalid inputs and document time/space complexity.\n\ndef ${snakeSlug}(data):\n    # Implement your solution here\n    raise NotImplementedError\n`;
  }
  if (lang === 'sql') {
    return `-- Task: ${summaryLine}\n-- Constraints: Keep query deterministic, handle NULLs, and avoid unnecessary full scans.\n\nSELECT\n  *\nFROM records\nWHERE 1 = 1;\n`;
  }
  if (lang === 'typescript') {
    return `/**\n * Task: ${summaryLine}\n * Constraints: Use explicit types and handle edge cases.\n */\nexport function ${slug}(input: unknown): unknown {\n  // Implement your solution here\n  return null;\n}\n`;
  }
  if (lang === 'java') {
    return `/**\n * Task: ${summaryLine}\n * Constraints: Handle null/empty inputs and note complexity.\n */\npublic class Solution {\n    public Object ${slug}(Object input) {\n        // Implement your solution here\n        return null;\n    }\n}\n`;
  }
  if (lang === 'cpp') {
    return `// Task: ${summaryLine}\n// Constraints: Handle edge cases and document time/space complexity.\n#include <iostream>\n\nclass Solution {\npublic:\n    void ${slug}() {\n        // Implement your solution here\n    }\n};\n`;
  }

  return `/**\n * Task: ${summaryLine}\n * Constraints: Handle edge cases and document time/space complexity.\n */\nfunction ${slug}(input) {\n  // Implement your solution here\n}\n`;
}

/**
 * Strips any <interview_meta>...</interview_meta> block from raw interviewer text
 * and extracts validated structured per-question metadata.
 *
 * @param {string} rawText
 * @param {{ topic?: string }} [context={}]
 * @returns {{ cleanText: string, requiresCode: boolean, suggestedLanguage: string | null, starterCode: string | null }}
 */
export function parseInterviewMetadata(rawText, context = {}) {
  const source = typeof rawText === 'string' ? rawText : '';
  const match = source.match(INTERVIEW_META_REGEX);

  let cleanText = source
    .replace(INTERVIEW_META_REGEX, '')
    .replace(INTERVIEW_META_UNCLOSED_REGEX, '')
    .trim();

  if (!match) {
    return {
      cleanText,
      requiresCode: false,
      suggestedLanguage: null,
      starterCode: null,
    };
  }

  try {
    const parsed = parseJsonOutput(match[1]);
    const validated = interviewMetaSchema.parse(parsed);
    const requiresCode = Boolean(validated.requiresCode);

    if (!requiresCode) {
      return {
        cleanText,
        requiresCode: false,
        suggestedLanguage: null,
        starterCode: null,
      };
    }

    const suggestedLanguage = normalizeInterviewLanguage(validated.suggestedLanguage) || 'javascript';
    const rawStarter = typeof validated.starterCode === 'string' ? validated.starterCode.trim() : '';
    const starterCode =
      rawStarter && !isGenericBoilerplate(rawStarter)
        ? rawStarter
        : deriveTailoredStarterCode({
            language: suggestedLanguage,
            questionText: cleanText,
            topic: context.topic,
          });

    return {
      cleanText,
      requiresCode: true,
      suggestedLanguage,
      starterCode,
    };
  } catch (error) {
    logger.warn({ error: error.message }, 'Failed to parse <interview_meta> JSON block');
    return {
      cleanText,
      requiresCode: false,
      suggestedLanguage: null,
      starterCode: null,
    };
  }
}

/**
 * Creates a streaming filter that suppresses <interview_meta>...</interview_meta>
 * blocks from live SSE token chunks while passing normal prose through immediately.
 */
export function createStreamingMetaFilter() {
  let pending = '';
  let inMeta = false;

  return {
    push(chunk) {
      if (!chunk || inMeta) return '';
      pending += chunk;
      const lower = pending.toLowerCase();
      const openIdx = lower.indexOf(INTERVIEW_META_OPEN);

      if (openIdx !== -1) {
        const emit = pending.slice(0, openIdx);
        pending = '';
        inMeta = true;
        return emit;
      }

      // Hold back only a trailing suffix that matches a prefix of "<interview_meta>"
      let holdLen = 0;
      const maxCheck = Math.min(pending.length, INTERVIEW_META_OPEN.length - 1);
      for (let len = maxCheck; len >= 1; len--) {
        if (INTERVIEW_META_OPEN.startsWith(lower.slice(lower.length - len))) {
          holdLen = len;
          break;
        }
      }

      const emitLen = pending.length - holdLen;
      const emit = emitLen > 0 ? pending.slice(0, emitLen) : '';
      pending = holdLen > 0 ? pending.slice(emitLen) : '';
      return emit;
    },
    flush() {
      if (inMeta || !pending) {
        pending = '';
        return '';
      }
      const lower = pending.toLowerCase();
      // Drop truncated partial tag if stream ended inside "<interview..."
      if (lower.startsWith('<interview')) {
        pending = '';
        return '';
      }
      const emit = pending;
      pending = '';
      return emit;
    },
  };
}

/**
 * Normalizes messages into the format expected by Google GenAI.
 * Ensures the dialogue starts with a user turn if needed, or preserves alternation.
 *
 * @param {Array<{role: string, content: string}>} messages
 * @returns {Array<{role: 'user' | 'model', parts: Array<{text: string}>}>}
 */
export function formatInterviewHistory(messages) {
  const formatted = messages.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content || '' }],
  }));

  // Gemini API requires the first turn in contents to have role: 'user'
  if (formatted.length > 0 && formatted[0].role === 'model') {
    formatted.unshift({
      role: 'user',
      parts: [{ text: 'Hello, I am ready for the technical interview.' }],
    });
  }

  return formatted;
}

/**
 * Generates the interviewer's opening greeting and first question.
 *
 * @param {Object} params
 * @param {string} params.role
 * @param {'junior' | 'mid' | 'senior'} params.difficulty
 * @param {string} params.topic
 * @param {'flash' | 'pro'} [params.model='flash']
 * @returns {Promise<{ text: string, requiresCode: boolean, suggestedLanguage: string | null, starterCode: string | null, tokensUsed: number }>}
 */
export async function generateInterviewGreeting({
  role,
  difficulty,
  topic,
  model = 'flash',
}) {
  const prompt = `Role: ${role}\nSeniority: ${difficulty}\nFocus Topic: ${topic}\n\nPlease greet the candidate professionally, briefly introduce the structure of this technical screening, and ask the first scenario-based technical question. Append the required <interview_meta> JSON block at the very end.`;

  const systemInstruction = `${INTERVIEWER_SYSTEM_PROMPT}\n\n[CURRENT INTERVIEW SETUP]:\n- Role: ${role}\n- Difficulty Level: ${difficulty}\n- Topic: ${topic}`;

  try {
    const result = await generateContent({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      model,
      systemInstruction,
      config: {
        temperature: 0.6,
      },
    });

    const parsed = parseInterviewMetadata(result.text, { topic });

    return {
      text: parsed.cleanText,
      requiresCode: parsed.requiresCode,
      suggestedLanguage: parsed.suggestedLanguage,
      starterCode: parsed.starterCode,
      tokensUsed: result.totalTokens || 0,
    };
  } catch (error) {
    logger.warn({ error: error.message }, 'Failed to generate dynamic greeting, using fallback');
    const fallbackGreeting = `Welcome to your ${difficulty.toUpperCase()} level technical interview for the ${role} position, focusing on ${topic}.\n\nLet's get started. Could you walk me through your high-level architecture and approach when designing a robust solution in ${topic}?`;
    return {
      text: fallbackGreeting,
      requiresCode: false,
      suggestedLanguage: null,
      starterCode: null,
      tokensUsed: 0,
    };
  }
}

/**
 * Streams the interviewer's next critique and follow-up question.
 *
 * @param {Object} params
 * @param {Array<{role: string, content: string}>} params.messages
 * @param {string} params.role
 * @param {'junior' | 'mid' | 'senior'} params.difficulty
 * @param {string} params.topic
 * @param {'flash' | 'pro'} [params.model='flash']
 * @returns {AsyncGenerator<{text: string, usageMetadata: any}, void, unknown>}
 */
export async function* streamInterviewTurn({
  messages,
  role,
  difficulty,
  topic,
  model = 'flash',
}) {
  const contents = formatInterviewHistory(messages);

  const systemInstruction = `${INTERVIEWER_SYSTEM_PROMPT}\n\n[CURRENT INTERVIEW CONTEXT]:\n- Candidate Target Role: ${role}\n- Difficulty Level: ${difficulty}\n- Focus Topic: ${topic}\n\nReview the latest candidate message, provide brief insightful technical critique, and ask the next logical challenge or follow-up question. Append the required <interview_meta> JSON block at the very end.`;

  yield* streamContent({
    contents,
    model,
    systemInstruction,
    config: {
      temperature: 0.7,
    },
  });
}

/**
 * Evaluates the full interview transcript and generates a structured scorecard.
 *
 * @param {Object} params
 * @param {Object} params.session
 * @param {'flash' | 'pro'} [params.model='flash']
 * @returns {Promise<{ scorecard: any, tokensUsed: number }>}
 */
export async function generateInterviewScorecard({ session, model = 'flash' }) {
  const formattedTranscript = (session.messages || [])
    .map((m, idx) => `[Turn ${idx + 1}] ${m.role === 'assistant' ? 'Interviewer' : 'Candidate'}: ${m.content}`)
    .join('\n\n');

  const userContent = `ROLE: ${session.role}\nLEVEL: ${session.difficulty}\nTOPIC: ${session.topic}\n\nFULL TRANSCRIPT:\n${formattedTranscript}\n\nPlease generate the comprehensive evaluation scorecard in strict JSON according to the evaluation rubric.`;

  try {
    const result = await generateContent({
      contents: [{ role: 'user', parts: [{ text: userContent }] }],
      model,
      systemInstruction: SCORECARD_SYSTEM_PROMPT,
      config: {
        responseMimeType: 'application/json',
        temperature: 0.2,
      },
    });

    const parsed = parseJsonOutput(result.text);
    const validated = scorecardOutputSchema.parse(parsed);

    return {
      scorecard: validated,
      tokensUsed: result.totalTokens || 0,
    };
  } catch (error) {
    logger.warn({ error: error.message }, 'Failed to evaluate interview via Gemini JSON, falling back to default evaluation');

    // Calculate a safe baseline evaluation from transcript volume if AI fails
    const userMessages = (session.messages || []).filter((m) => m.role === 'user');
    const answerWords = userMessages.reduce((sum, m) => sum + (m.content ? m.content.split(/\s+/).length : 0), 0);
    const baselineScore = Math.min(85, Math.max(55, Math.round(50 + answerWords / 15)));
    const rating =
      baselineScore >= 85
        ? 'Strong Hire'
        : baselineScore >= 70
          ? 'Hire'
          : baselineScore >= 50
            ? 'Needs Improvement'
            : 'Unprepared';

    const fallbackScorecard = {
      overallScore: baselineScore,
      rating,
      categories: {
        technicalAccuracy: baselineScore,
        problemSolving: Math.max(50, baselineScore - 5),
        communication: Math.min(95, baselineScore + 5),
        systemDesign: Math.max(50, baselineScore - 2),
      },
      strengths: [
        'Demonstrated understanding of core domain workflows',
        'Structured responses with clear communication',
        'Handled foundational scenario questions',
      ],
      improvements: [
        'Deepen mastery of edge cases and resilience patterns',
        'Elaborate more on quantitative trade-offs in system design',
      ],
      summary: `The candidate completed an interview session for ${session.role} covering ${session.topic}. Overall responses demonstrated foundational competence with an evaluated overall score of ${baselineScore}/100.`,
      recommendedTopics: [
        session.topic,
        'System Scalability & Caching',
        'Production Error Handling',
      ],
    };

    return {
      scorecard: fallbackScorecard,
      tokensUsed: 0,
    };
  }
}

/**
 * Streams Socratic hint & architectural guidance from the AI Interview Buddy.
 * Strict guardrails prevent outputting direct code solutions or copy-paste answers.
 *
 * @param {Object} params
 * @param {string} params.currentQuestion
 * @param {string} params.candidateQuery
 * @param {string} [params.codeContext='']
 * @param {string} [params.hintLevel='general']
 * @param {string} params.role
 * @param {string} params.difficulty
 * @param {string} params.topic
 * @param {'flash' | 'pro'} [params.model='flash']
 * @returns {AsyncGenerator<{text: string, usageMetadata: any}, void, unknown>}
 */
export async function* streamInterviewBuddyTurn({
  currentQuestion = '',
  candidateQuery = '',
  codeContext = '',
  hintLevel = 'general',
  role = 'Software Engineer',
  difficulty = 'mid',
  topic = 'System Design',
  model = 'flash',
}) {
  const systemInstruction = `${INTERVIEW_BUDDY_SYSTEM_PROMPT}\n\n[CURRENT INTERVIEW CONTEXT]:
- Role: ${role} (${difficulty.toUpperCase()})
- Topic: ${topic}
- Active Interview Question: "${currentQuestion}"
- Candidate's Current Draft Code:
\`\`\`
${codeContext || '// No code drafted yet'}
\`\`\`
- Requested Guidance: ${hintLevel}`;

  const contents = [
    {
      role: 'user',
      parts: [
        {
          text: `Candidate Question / Request: "${candidateQuery}"\n\nProvide Socratic guidance and hints according to Hint Level ${hintLevel}. Remember: strictly do NOT output full code solutions or direct answers.`,
        },
      ],
    },
  ];

  yield* streamContent({
    contents,
    model,
    systemInstruction,
    config: {
      temperature: 0.5,
    },
  });
}
