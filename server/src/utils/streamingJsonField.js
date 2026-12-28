/**
 * Incrementally extracts the string contents of `"say": "..."` from concatenated
 * partial JSON chunks returned by Gemini `generateContentStream` with `responseJsonSchema`.
 * Handles escaped quotes, newlines, backslashes, and unicode escapes without crashing mid-token.
 */
export function createJsonSayExtractor() {
  let buffer = '';
  let valueStartIndex = -1;
  let emittedLength = 0;
  let finished = false;

  const findSayStart = () => {
    const match = buffer.match(/"say"\s*:\s*"/);
    if (!match || match.index === undefined) return -1;
    return match.index + match[0].length;
  };

  const decodeAvailable = () => {
    let out = '';
    let i = valueStartIndex + emittedLength;
    while (i < buffer.length) {
      const ch = buffer[i];
      if (ch === '"') {
        finished = true;
        emittedLength = i - valueStartIndex;
        break;
      }
      if (ch === '\\') {
        if (i + 1 >= buffer.length) {
          // Wait for next chunk
          break;
        }
        const next = buffer[i + 1];
        if (next === 'n') {
          out += '\n';
          i += 2;
        } else if (next === 'r') {
          out += '\r';
          i += 2;
        } else if (next === 't') {
          out += '\t';
          i += 2;
        } else if (next === '"' || next === '\\' || next === '/') {
          out += next;
          i += 2;
        } else if (next === 'u') {
          if (i + 5 >= buffer.length) {
            break;
          }
          const hex = buffer.slice(i + 2, i + 6);
          const code = parseInt(hex, 16);
          out += Number.isNaN(code) ? '' : String.fromCharCode(code);
          i += 6;
        } else {
          out += next;
          i += 2;
        }
      } else {
        out += ch;
        i += 1;
      }
      emittedLength = i - valueStartIndex;
    }
    return out;
  };

  return {
    push(chunk = '') {
      if (!chunk) return '';
      buffer += chunk;
      if (finished) return '';
      if (valueStartIndex === -1) {
        valueStartIndex = findSayStart();
      }
      if (valueStartIndex === -1) return '';
      return decodeAvailable();
    },
    getFullJson() {
      return buffer;
    },
  };
}
