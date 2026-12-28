/**
 * Lightweight technical term normalizer for en-IN Web Speech API transcripts.
 * Applied visibly inside the editable review-before-send box so users can always inspect or edit.
 */
const TERM_REPLACEMENTS = [
  [/\buse\s+state\b/gi, 'useState'],
  [/\buse\s+effect\b/gi, 'useEffect'],
  [/\buse\s+ref\b/gi, 'useRef'],
  [/\buse\s+memo\b/gi, 'useMemo'],
  [/\buse\s+callback\b/gi, 'useCallback'],
  [/\buse\s+context\b/gi, 'useContext'],
  [/\bset\s+state\b/gi, 'setState'],
  [/\bmango\s*db\b/gi, 'MongoDB'],
  [/\bmongo\s+d\s*b\b/gi, 'MongoDB'],
  [/\bpost\s+grass(?:\s+sql)?\b/gi, 'PostgreSQL'],
  [/\bmy\s+sequel\b/gi, 'MySQL'],
  [/\bsequel\b/gi, 'SQL'],
  [/\bnode\s*(?:dot\s*)?js\b/gi, 'Node.js'],
  [/\breact\s*(?:dot\s*)?js\b/gi, 'React'],
  [/\bnext\s*(?:dot\s*)?js\b/gi, 'Next.js'],
  [/\bj\s*w\s*t\b/gi, 'JWT'],
  [/\ba\s*p\s*i\b/gi, 'API'],
  [/\bs\s*s\s*e\b/gi, 'SSE'],
  [/\ba\s+sync\b/gi, 'async'],
  [/\bo\s+of\s+n\s+squared\b/gi, 'O(n^2)'],
  [/\bo\s+of\s+n\s+log\s+n\b/gi, 'O(n log n)'],
  [/\bo\s+of\s+n\b/gi, 'O(n)'],
  [/\bo\s+of\s+1\b/gi, 'O(1)'],
];

/**
 * Normalizes common phonetic STT mishearings into clean developer terms.
 *
 * @param {string} raw
 * @returns {{ text: string, changed: boolean }}
 */
export function normalizeSpeechTerms(raw = '') {
  if (!raw || typeof raw !== 'string') {
    return { text: '', changed: false };
  }
  let text = raw;
  for (const [pattern, replacement] of TERM_REPLACEMENTS) {
    text = text.replace(pattern, replacement);
  }
  return {
    text,
    changed: text !== raw,
  };
}
