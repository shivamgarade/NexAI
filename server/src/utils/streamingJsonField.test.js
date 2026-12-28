import { describe, it, expect } from 'vitest';
import { createJsonSayExtractor } from './streamingJsonField.js';

describe('createJsonSayExtractor', () => {
  it('streams decoded say field across arbitrary chunk boundaries and escaped characters', () => {
    const chunks = [
      '{"intent":"answer","marks":[],"action":"PROBE","sa',
      'y":"Why does ',
      '\\"options\\" trigger ',
      'a re-ren',
      'der?\\nCheck deps."}',
    ];
    const extractor = createJsonSayExtractor();
    let streamed = '';
    for (const c of chunks) {
      streamed += extractor.push(c);
    }
    expect(streamed).toBe('Why does "options" trigger a re-render?\nCheck deps.');
    expect(JSON.parse(extractor.getFullJson()).intent).toBe('answer');
  });

  it('handles empty say string and unicode escapes cleanly', () => {
    const extractor = createJsonSayExtractor();
    const out =
      extractor.push('{"intent":"skip","say":""}') +
      extractor.push('   ');
    expect(out).toBe('');

    const uExt = createJsonSayExtractor();
    expect(uExt.push('{"say":"OK \\u2713"}')).toBe('OK ✓');
  });
});
