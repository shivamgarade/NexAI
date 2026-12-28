const LANGUAGE_COMPLETIONS = {
  javascript: {
    keywords: [
      'async',
      'await',
      'break',
      'case',
      'catch',
      'class',
      'const',
      'continue',
      'default',
      'delete',
      'else',
      'export',
      'extends',
      'false',
      'finally',
      'for',
      'function',
      'if',
      'import',
      'in',
      'instanceof',
      'let',
      'new',
      'null',
      'of',
      'return',
      'static',
      'super',
      'switch',
      'this',
      'throw',
      'true',
      'try',
      'typeof',
      'undefined',
      'while',
      'yield',
    ],
    builtins: [
      'Array',
      'Array.from',
      'Array.isArray',
      'Boolean',
      'Date.now',
      'Error',
      'JSON.parse',
      'JSON.stringify',
      'Map',
      'Math.abs',
      'Math.ceil',
      'Math.floor',
      'Math.max',
      'Math.min',
      'Number',
      'Object.entries',
      'Object.keys',
      'Object.values',
      'Promise',
      'Promise.all',
      'Promise.allSettled',
      'Set',
      'String',
      'console.log',
      'filter',
      'find',
      'flatMap',
      'forEach',
      'includes',
      'indexOf',
      'join',
      'length',
      'map',
      'parseInt',
      'pop',
      'push',
      'reduce',
      'replace',
      'reverse',
      'shift',
      'slice',
      'some',
      'sort',
      'splice',
      'split',
      'startsWith',
      'toLowerCase',
      'toUpperCase',
      'trim',
      'unshift',
    ],
  },
  typescript: {
    keywords: [
      'as',
      'async',
      'await',
      'class',
      'const',
      'else',
      'enum',
      'export',
      'extends',
      'false',
      'for',
      'function',
      'if',
      'implements',
      'import',
      'interface',
      'keyof',
      'let',
      'new',
      'null',
      'of',
      'private',
      'protected',
      'public',
      'readonly',
      'return',
      'true',
      'try',
      'type',
      'typeof',
      'undefined',
      'unknown',
      'void',
      'while',
    ],
    builtins: [
      'Array',
      'Array.from',
      'Array.isArray',
      'Map',
      'Object.entries',
      'Object.keys',
      'Object.values',
      'Partial',
      'Pick',
      'Omit',
      'Promise',
      'Readonly',
      'Record',
      'Required',
      'Set',
      'boolean',
      'console.log',
      'filter',
      'find',
      'map',
      'never',
      'number',
      'reduce',
      'string',
    ],
  },
  python: {
    keywords: [
      'and',
      'as',
      'assert',
      'async',
      'await',
      'break',
      'class',
      'continue',
      'def',
      'elif',
      'else',
      'except',
      'False',
      'finally',
      'for',
      'from',
      'if',
      'import',
      'in',
      'is',
      'lambda',
      'None',
      'not',
      'or',
      'pass',
      'raise',
      'return',
      'self',
      'True',
      'try',
      'while',
      'with',
      'yield',
    ],
    builtins: [
      'abs',
      'all',
      'any',
      'append',
      'collections',
      'defaultdict',
      'deque',
      'dict',
      'enumerate',
      'float',
      'heapq',
      'int',
      'items',
      'join',
      'keys',
      'len',
      'list',
      'max',
      'min',
      'pop',
      'print',
      'range',
      'reversed',
      'set',
      'sorted',
      'split',
      'str',
      'sum',
      'tuple',
      'values',
      'zip',
    ],
  },
  java: {
    keywords: [
      'boolean',
      'break',
      'case',
      'catch',
      'class',
      'continue',
      'default',
      'double',
      'else',
      'extends',
      'false',
      'final',
      'finally',
      'for',
      'if',
      'implements',
      'import',
      'int',
      'interface',
      'long',
      'new',
      'null',
      'private',
      'protected',
      'public',
      'return',
      'static',
      'super',
      'switch',
      'this',
      'throw',
      'throws',
      'true',
      'try',
      'void',
      'while',
    ],
    builtins: [
      'ArrayDeque',
      'ArrayList',
      'Arrays',
      'Collections',
      'HashMap',
      'HashSet',
      'Integer',
      'LinkedList',
      'List',
      'Map',
      'Math.max',
      'Math.min',
      'Object',
      'Optional',
      'PriorityQueue',
      'Queue',
      'Set',
      'String',
      'StringBuilder',
      'System.out.println',
    ],
  },
  cpp: {
    keywords: [
      'auto',
      'bool',
      'break',
      'case',
      'catch',
      'char',
      'class',
      'const',
      'continue',
      'default',
      'double',
      'else',
      'false',
      'for',
      'if',
      'include',
      'int',
      'long',
      'namespace',
      'nullptr',
      'private',
      'public',
      'return',
      'size_t',
      'static',
      'std',
      'struct',
      'switch',
      'template',
      'this',
      'throw',
      'true',
      'try',
      'using',
      'void',
      'while',
    ],
    builtins: [
      'begin',
      'clear',
      'cout',
      'emplace_back',
      'empty',
      'end',
      'endl',
      'find',
      'front',
      'insert',
      'map',
      'max',
      'min',
      'pair',
      'pop_back',
      'priority_queue',
      'push_back',
      'queue',
      'set',
      'size',
      'sort',
      'stack',
      'string',
      'unordered_map',
      'unordered_set',
      'vector',
    ],
  },
  sql: {
    keywords: [
      'AND',
      'AS',
      'ASC',
      'BETWEEN',
      'BY',
      'CASE',
      'CREATE',
      'DELETE',
      'DESC',
      'DISTINCT',
      'ELSE',
      'END',
      'EXISTS',
      'FROM',
      'FULL',
      'GROUP BY',
      'HAVING',
      'ILIKE',
      'IN',
      'INDEX',
      'INNER JOIN',
      'INSERT',
      'INTERVAL',
      'IS',
      'JOIN',
      'LEFT JOIN',
      'LIKE',
      'LIMIT',
      'NOT',
      'NULL',
      'OFFSET',
      'ON',
      'OR',
      'ORDER BY',
      'OVER',
      'PARTITION BY',
      'RIGHT JOIN',
      'SELECT',
      'SET',
      'TABLE',
      'THEN',
      'UNION',
      'UPDATE',
      'VALUES',
      'WHEN',
      'WHERE',
      'WITH',
    ],
    builtins: [
      'AVG',
      'CAST',
      'COALESCE',
      'COUNT',
      'CURRENT_DATE',
      'DENSE_RANK',
      'LAG',
      'LEAD',
      'LOWER',
      'MAX',
      'MIN',
      'NOW',
      'NULLIF',
      'PERCENTILE_CONT',
      'RANK',
      'ROUND',
      'ROW_NUMBER',
      'SUM',
      'UPPER',
    ],
  },
};

const IDENTIFIER_REGEX = /[A-Za-z_$][A-Za-z0-9_$]{1,40}/g;

/**
 * Extracts unique identifiers from the candidate's current code buffer
 * so local variable/function names appear in basic autocomplete.
 *
 * @param {string} code
 * @param {string} excludePrefix
 * @returns {string[]}
 */
export function extractLocalIdentifiers(code = '', excludePrefix = '') {
  const seen = new Set();
  const excludedLower = excludePrefix.toLowerCase();
  const matches = code.match(IDENTIFIER_REGEX) || [];
  for (const token of matches) {
    if (token.length < 2) continue;
    if (token.toLowerCase() === excludedLower) continue;
    seen.add(token);
  }
  return Array.from(seen);
}

/**
 * Returns the word prefix immediately before the caret along with its replace range.
 *
 * @param {string} text
 * @param {number} caretIndex
 * @returns {{ prefix: string, replaceStart: number, replaceEnd: number }}
 */
export function getTokenAtCaret(text = '', caretIndex = 0) {
  const safeCaret = Math.max(0, Math.min(caretIndex, text.length));
  let start = safeCaret;
  while (start > 0 && /[A-Za-z0-9_$.]/.test(text[start - 1])) {
    start -= 1;
  }
  const full = text.slice(start, safeCaret);
  const dotIdx = full.lastIndexOf('.');
  const prefix = dotIdx >= 0 ? full.slice(dotIdx + 1) : full;
  const replaceStart = dotIdx >= 0 ? start + dotIdx + 1 : start;
  return {
    prefix,
    replaceStart,
    replaceEnd: safeCaret,
  };
}

/**
 * Computes non-cheating local autocomplete suggestions (keywords, builtins, buffer identifiers).
 * Zero API calls and never suggests problem solutions.
 *
 * @param {{ code: string, language: string, caretIndex: number, minChars?: number, limit?: number }} params
 * @returns {{ items: Array<{ label: string, insertText: string, kind: 'keyword' | 'builtin' | 'local' }>, prefix: string, replaceStart: number, replaceEnd: number }}
 */
export function getCodeCompletions({
  code = '',
  language = 'javascript',
  caretIndex = 0,
  minChars = 2,
  limit = 8,
}) {
  const { prefix, replaceStart, replaceEnd } = getTokenAtCaret(code, caretIndex);
  if (prefix.length < minChars) {
    return { items: [], prefix, replaceStart, replaceEnd };
  }

  const lowerPrefix = prefix.toLowerCase();
  const langKey = (language || 'javascript').toLowerCase();
  const config = LANGUAGE_COMPLETIONS[langKey] || LANGUAGE_COMPLETIONS.javascript;
  const locals = extractLocalIdentifiers(code, prefix);

  const candidates = [];
  const seen = new Set();

  const pushCandidate = (label, kind) => {
    const dedupeKey = label.toLowerCase();
    if (seen.has(dedupeKey)) return;
    if (dedupeKey === lowerPrefix) return;
    if (!dedupeKey.startsWith(lowerPrefix)) return;
    seen.add(dedupeKey);
    candidates.push({ label, insertText: label, kind });
  };

  for (const name of locals) pushCandidate(name, 'local');
  for (const kw of config.keywords) pushCandidate(kw, 'keyword');
  for (const fn of config.builtins) pushCandidate(fn, 'builtin');

  candidates.sort((a, b) => {
    const rank = { local: 0, keyword: 1, builtin: 2 };
    if (rank[a.kind] !== rank[b.kind]) return rank[a.kind] - rank[b.kind];
    return a.label.localeCompare(b.label);
  });

  return {
    items: candidates.slice(0, limit),
    prefix,
    replaceStart,
    replaceEnd,
  };
}
