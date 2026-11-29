// Safe recursive-descent math expression parser (zero eval, zero Function constructor)

type Token =
  | { type: 'num'; value: number }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: string }
  | { type: 'paren'; value: '(' | ')' }
  | { type: 'comma' };

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const normalized = expr
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/\*\*/g, '^');

  while (i < normalized.length) {
    const ch = normalized[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (i < normalized.length && /[0-9.]/.test(normalized[i])) {
        numStr += normalized[i++];
      }
      const val = Number(numStr);
      tokens.push({ type: 'num', value: Number.isFinite(val) ? val : 0 });
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let ident = '';
      while (i < normalized.length && /[a-zA-Z0-9_]/.test(normalized[i])) {
        ident += normalized[i++];
      }
      tokens.push({ type: 'ident', value: ident });
      continue;
    }
    if ('+-*/^'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', value: ch });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma' });
      i++;
      continue;
    }
    // Skip unknown punctuation safely
    i++;
  }
  return tokens;
}

export function evaluateSafeFormula(
  expression: string,
  variables: Record<string, number>
): number | null {
  try {
    const tokens = tokenize(expression);
    if (tokens.length === 0) return null;
    let pos = 0;

    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    const parseExpression = (): number => {
      let left = parseTerm();
      while (peek()?.type === 'op' && (peek() as any).value in { '+': 1, '-': 1 }) {
        const op = (consume() as any).value;
        const right = parseTerm();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    };

    const parseTerm = (): number => {
      let left = parsePower();
      while (peek()?.type === 'op' && (peek() as any).value in { '*': 1, '/': 1 }) {
        const op = (consume() as any).value;
        const right = parsePower();
        if (op === '*') {
          left = left * right;
        } else {
          if (right === 0) return NaN;
          left = left / right;
        }
      }
      return left;
    };

    const parsePower = (): number => {
      const base = parseUnary();
      if (peek()?.type === 'op' && (peek() as any).value === '^') {
        consume();
        const exp = parsePower();
        return Math.pow(base, exp);
      }
      return base;
    };

    const parseUnary = (): number => {
      if (peek()?.type === 'op' && (peek() as any).value === '-') {
        consume();
        return -parseUnary();
      }
      if (peek()?.type === 'op' && (peek() as any).value === '+') {
        consume();
        return parseUnary();
      }
      return parsePrimary();
    };

    const parsePrimary = (): number => {
      const tok = peek();
      if (!tok) return 0;

      if (tok.type === 'num') {
        consume();
        return tok.value;
      }

      if (tok.type === 'ident') {
        consume();
        const name = tok.value;
        // Function call?
        if (peek()?.type === 'paren' && (peek() as any).value === '(') {
          consume();
          const args: number[] = [];
          if (!(peek()?.type === 'paren' && (peek() as any).value === ')')) {
            args.push(parseExpression());
            while (peek()?.type === 'comma') {
              consume();
              args.push(parseExpression());
            }
          }
          if (peek()?.type === 'paren' && (peek() as any).value === ')') {
            consume();
          }
          const fn = name.toLowerCase();
          if (fn === 'pow' && args.length >= 2) return Math.pow(args[0], args[1]);
          if (fn === 'sqrt') return Math.sqrt(args[0] ?? 0);
          if (fn === 'abs') return Math.abs(args[0] ?? 0);
          if (fn === 'round') return Math.round(args[0] ?? 0);
          if (fn === 'min') return Math.min(...args);
          if (fn === 'max') return Math.max(...args);
          if (fn === 'log') return Math.log(args[0] ?? 1);
          return args[0] ?? 0;
        }

        if (Object.prototype.hasOwnProperty.call(variables, name)) {
          return Number(variables[name]) || 0;
        }
        const lowerName = name.toLowerCase();
        for (const [k, v] of Object.entries(variables)) {
          if (k.toLowerCase() === lowerName) {
            return Number(v) || 0;
          }
        }
        return 0;
      }

      if (tok.type === 'paren' && tok.value === '(') {
        consume();
        const val = parseExpression();
        if (peek()?.type === 'paren' && (peek() as any).value === ')') {
          consume();
        }
        return val;
      }

      consume();
      return 0;
    };

    const result = parseExpression();
    return Number.isFinite(result) ? result : null;
  } catch {
    return null;
  }
}
