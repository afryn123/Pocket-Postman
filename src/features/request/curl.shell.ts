/** Parses shell quoting as data. Never executes commands or expands variables. */
export function tokenizeCurl(input: string): string[] {
  if (!input.trim()) throw new Error('Paste a cURL command first.');
  if (input.length > 1_000_000 || input.includes('\0')) {
    throw new Error('The cURL command is too large or contains binary data.');
  }
  const tokens: string[] = [];
  let token = '';
  let started = false;
  let quote = '';
  const flush = () => {
    if (started) tokens.push(token);
    token = '';
    started = false;
  };
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (quote === "'") {
      if (char === "'") quote = '';
      else token += char;
      continue;
    }
    if (char === '\\') {
      const next = input[i + 1];
      if (next === '\n' || (next === '\r' && input[i + 2] === '\n')) {
        i += next === '\r' ? 2 : 1;
        continue;
      }
      if (next === undefined)
        throw new Error('Incomplete escape in cURL command.');
      if (!quote || /["\\$`]/.test(next)) {
        token += next;
        started = true;
        i++;
      } else token += char;
      continue;
    }
    if (!quote && char === '$' && input[i + 1] === "'") {
      const result = readAnsiString(input, i + 2);
      token += result.value;
      started = true;
      i = result.end;
      continue;
    }
    if (char === '$' || char === '`') {
      throw new Error(
        'Shell variables and command substitutions are not supported. Paste literal values or use {{variables}}.',
      );
    }
    if (quote === '"') {
      if (char === '"') quote = '';
      else token += char;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      started = true;
    } else if (/\s/.test(char)) flush();
    else if (/[;|&<>^]/.test(char)) {
      throw new Error(
        'Use a single Bash-style cURL command. Quote URLs and values containing shell operators.',
      );
    } else {
      token += char;
      started = true;
    }
  }
  if (quote) throw new Error('Unclosed quote in cURL command.');
  flush();
  if (tokens.length > 10_000) throw new Error('Too many cURL arguments.');
  return tokens;
}

function readAnsiString(
  input: string,
  start: number,
): { value: string; end: number } {
  let value = '';
  const escapes: Record<string, string> = {
    n: '\n',
    r: '\r',
    t: '\t',
    b: '\b',
    f: '\f',
    v: '\v',
    '\\': '\\',
    "'": "'",
    '"': '"',
  };
  for (let i = start; i < input.length; i++) {
    const char = input[i];
    if (char === "'") return { value, end: i };
    if (char !== '\\') {
      value += char;
      continue;
    }
    const escapedChar = input[++i] ?? '';
    if (typeof escapes[escapedChar] === 'string') value += escapes[escapedChar];
    else {
      const length =
        escapedChar === 'x'
          ? 2
          : escapedChar === 'u'
            ? 4
            : escapedChar === 'U'
              ? 8
              : 0;
      const digits = input.slice(i + 1, i + 1 + length);
      if (!length || digits.length !== length || !/^[\da-f]+$/i.test(digits)) {
        throw new Error('Unsupported escape in Bash quoted string.');
      }
      const code = Number.parseInt(digits, 16);
      if (code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) {
        throw new Error('Binary data is not supported by this importer.');
      }
      value += String.fromCodePoint(code);
      i += length;
    }
  }
  throw new Error('Unclosed Bash quoted string.');
}

export function quoteShell(value: string): string {
  if (value.includes('\0'))
    throw new Error('Binary data cannot be exported as cURL.');
  return `'${value.replace(/'/g, `'"'"'`)}'`;
}
