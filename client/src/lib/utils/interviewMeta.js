const INTERVIEW_META_REGEX = /<interview_meta>\s*[\s\S]*?\s*<\/interview_meta>/gi;
const INTERVIEW_META_UNCLOSED_REGEX = /<interview_meta>[\s\S]*$/i;

export const SUPPORTED_CODE_LANGUAGE_IDS = [
  'javascript',
  'typescript',
  'python',
  'java',
  'cpp',
  'sql',
];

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

/**
 * Strips any <interview_meta>...</interview_meta> block (or trailing unclosed tag)
 * from displayed prose and TTS text as client-side defense in depth.
 */
export function stripInterviewMeta(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(INTERVIEW_META_REGEX, '')
    .replace(INTERVIEW_META_UNCLOSED_REGEX, '')
    .trim();
}

/**
 * Normalizes a language identifier/alias to one of the code editor's supported IDs.
 */
export function normalizeLanguage(lang) {
  if (!lang || typeof lang !== 'string') return null;
  const key = lang.trim().toLowerCase();
  if (!key) return null;
  const mapped = LANGUAGE_ALIASES[key] || key;
  return SUPPORTED_CODE_LANGUAGE_IDS.includes(mapped) ? mapped : null;
}

/**
 * Conservative heuristic ONLY for older saved sessions missing explicit `requiresCode`.
 * Defaults to false for conceptual, architecture, system-design, and viva questions.
 */
export function inferRequiresCode(message) {
  if (!message) return false;
  if (typeof message.requiresCode === 'boolean') {
    return message.requiresCode;
  }

  const text = stripInterviewMeta(message.content || '').toLowerCase();
  if (!text) return false;

  const explicitCodingPatterns = [
    /\b(write|implement|code|build|complete)\s+(a|an|the)\s+(function|method|class|algorithm|react\s+component|component|sql\s+query|query|script|endpoint|handler|hook)\b/i,
    /\bwrite\s+(a\s+)?(postgresql|mysql|sqlite|sql)\s+query\b/i,
    /\b(refactor|debug|fix)\s+(this|the)\s+(function|snippet|code|query|component)\b/i,
    /\bgiven\s+(an?\s+)?(array|string|linked\s+list|binary\s+tree|matrix|graph|table)\b[\s\S]{0,120}\b(return|find|compute|write|implement)\b/i,
    /\bcomplete\s+the\s+(starter\s+code|implementation|signature)\b/i,
  ];

  return explicitCodingPatterns.some((pattern) => pattern.test(text));
}

/**
 * Returns true if the code buffer is empty/whitespace or matches any untouched starter template.
 */
export function isUntouchedStarter(code, templates = []) {
  const normalized = (code || '').trim();
  if (!normalized) return true;
  return templates.some((tpl) => typeof tpl === 'string' && tpl.trim() === normalized);
}
