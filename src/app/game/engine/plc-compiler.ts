/**
 * Compiler for the PLC's boolean statement language. One statement per line,
 * `//` starts a comment:
 *
 *   Q0.0 = (I0.0 OR Q0.0) AND NOT I0.1
 *   SET M0.0 = I0.2
 *   RESET M0.0 = I0.3
 *   Q0.1 = TON(I0.4, 2s)
 *   Q0.2 = TOF(I0.5, 500ms)
 *
 * Operators AND OR XOR NOT (or & | ^ ! ~), parentheses, TRUE/FALSE/1/0.
 */

/** Process image the program reads and writes during one scan. */
export interface ScanContext {
  I: Record<string, boolean>;
  Q: Record<string, boolean>;
  M: Record<string, boolean>;
  /** Timer state by timer index; `a` is the accumulated time in ms. */
  T: Record<number, { a: number }>;
  /** Time since the previous scan, in ms. */
  dt: number;
}

export interface CompiledProgram {
  errs: string[];
  /** Number of statements. */
  n: number;
  /** Runs one scan, or null when the program has errors. */
  fn: ((c: ScanContext) => void) | null;
}

type Expr = (c: ScanContext) => boolean;
type Mode = '=' | 'S' | 'R';

const TOKEN = /\s*([IQM]\d+\.[0-7]|\d+(?:ms|s)?|[A-Z_]+|:=|[=()!&|^,~])/iy;
const ADDRESS = /^[IQM]\d+\.[0-7]$/;
const TARGET = /^[QM]\d+\.[0-7]$/;

function tokenize(s: string): string[] {
  const tk: string[] = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < s.length) {
    const at = TOKEN.lastIndex;
    const m = TOKEN.exec(s);
    if (!m) throw `unexpected “${s.slice(at).trim()[0]}”`;
    tk.push(m[1].toUpperCase());
  }
  return tk;
}

export function compile(src: string): CompiledProgram {
  const stm: [Mode, string, Expr][] = [];
  const errs: string[] = [];
  let timers = 0;

  src.split('\n').forEach((line, li) => {
    const s = line.replace(/\/\/.*$/, '').trim();
    if (!s) return;
    try {
      const tk = tokenize(s);
      let i = 0;
      const peek = () => tk[i];
      const next = () => tk[i++];
      const expect = (t: string) => {
        if (tk[i] !== t) throw `expected “${t}”`;
        i++;
      };

      const or = (): Expr => {
        let a = xor();
        while (peek() === 'OR' || peek() === '|') {
          i++;
          const l = a, r = xor();
          a = (c) => { const x = l(c), y = r(c); return x || y; };
        }
        return a;
      };
      const xor = (): Expr => {
        let a = and();
        while (peek() === 'XOR' || peek() === '^') {
          i++;
          const l = a, r = and();
          a = (c) => l(c) !== r(c);
        }
        return a;
      };
      // Both sides are always evaluated so timers keep running.
      const and = (): Expr => {
        let a = not();
        while (peek() === 'AND' || peek() === '&') {
          i++;
          const l = a, r = not();
          a = (c) => { const x = l(c), y = r(c); return x && y; };
        }
        return a;
      };
      const not = (): Expr => {
        if (['NOT', '!', '~'].includes(peek())) {
          i++;
          const a = not();
          return (c) => !a(c);
        }
        return prim();
      };
      const prim = (): Expr => {
        const t = next();
        if (t === undefined) throw 'the expression ends too early';
        if (t === '(') {
          const a = or();
          expect(')');
          return a;
        }
        if (t === 'TRUE' || t === '1') return () => true;
        if (t === 'FALSE' || t === '0') return () => false;
        if (ADDRESS.test(t)) {
          const area = t[0] as 'I' | 'Q' | 'M';
          return (c) => !!c[area][t];
        }
        if (t === 'TON' || t === 'TOF') {
          expect('(');
          const a = or();
          expect(',');
          const m = /^(\d+)(MS|S)?$/.exec(next() ?? '');
          if (!m) throw 'a timer needs a time, like 2s or 500ms';
          const pt = +m[1] * (m[2] === 'MS' ? 1 : 1000);
          const id = timers++;
          expect(')');
          return t === 'TON'
            ? (c) => {
                const T = c.T[id] ?? (c.T[id] = { a: 0 });
                T.a = a(c) ? Math.min(T.a + c.dt, pt) : 0;
                return T.a >= pt;
              }
            : (c) => {
                const T = c.T[id] ?? (c.T[id] = { a: pt });
                if (a(c)) {
                  T.a = 0;
                  return true;
                }
                T.a = Math.min(T.a + c.dt, pt);
                return T.a < pt;
              };
        }
        throw `unknown word “${t}”`;
      };

      let mode: Mode = '=';
      if (peek() === 'SET' || peek() === 'S') { mode = 'S'; i++; }
      else if (peek() === 'RESET' || peek() === 'R') { mode = 'R'; i++; }
      const target = next();
      if (!TARGET.test(target ?? '')) throw 'start with an output or memory bit, like Q0.0 =';
      if (peek() === ':=' || peek() === '=') i++;
      else throw 'expected “=” after ' + target;
      const expr = or();
      if (i < tk.length) throw `unexpected “${tk[i]}”`;
      stm.push([mode, target, expr]);
    } catch (e) {
      errs.push(`Line ${li + 1}: ${e}`);
    }
  });

  return {
    errs,
    n: stm.length,
    fn: errs.length
      ? null
      : (c) => {
          for (const [mode, tg, expr] of stm) {
            const v = expr(c);
            const image = c[tg[0] as 'Q' | 'M'];
            if (mode === '=') image[tg] = v;
            else if (v) image[tg] = mode === 'S';
          }
        },
  };
}
