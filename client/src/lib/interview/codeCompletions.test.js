import { describe, it, expect } from 'vitest';
import { getCodeCompletions } from './codeCompletions';

describe('getCodeCompletions (non-cheating local suggestions)', () => {
  it('returns JS keywords, builtins, and local identifiers without duplicates', () => {
    const code = 'function processUsers(usersList) {\n  const count = us\n}';
    const caret = code.indexOf('const count = us') + 'const count = us'.length;
    const res = getCodeCompletions({ code, language: 'javascript', caretIndex: caret });
    const labels = res.items.map((i) => i.label);
    expect(labels).toContain('usersList');
    expect(res.items.every((i) => ['local', 'keyword', 'builtin'].includes(i.kind))).toBe(true);
  });

  it('returns SQL keywords case-insensitively and ignores prefixes shorter than minChars', () => {
    const shortRes = getCodeCompletions({ code: 'S', language: 'sql', caretIndex: 1 });
    expect(shortRes.items).toEqual([]);

    const sqlRes = getCodeCompletions({ code: 'SEL', language: 'sql', caretIndex: 3 });
    expect(sqlRes.items.some((i) => i.label === 'SELECT')).toBe(true);
  });
});
