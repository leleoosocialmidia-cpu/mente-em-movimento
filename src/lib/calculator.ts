// Avaliador de expressões da calculadora científica (sem eval). Gramática:
//   expr  = term (('+'|'−') term)*
//   term  = unary (('×'|'÷') unary | unary implícito)*      ex.: 2π, 3(4+1), 2sin(30)
//   unary = '−' unary | power
//   power = post ('^' unary)?                               (associativa à direita)
//   post  = primary ('!' | '%' | '²')*
//   primary = número | π | e | Ans | função '(' expr ')' | '(' expr ')'

export type AngleMode = 'deg' | 'rad';

const FUNCS = ['asin', 'acos', 'atan', 'sin', 'cos', 'tan', 'log', 'ln', '√'] as const;
type Func = (typeof FUNCS)[number];

function tokenize(src: string): string[] {
  const s = src.replace(/\s+/g, '').replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−');
  const out: string[] = [];
  let i = 0;
  while (i < s.length) {
    const num = /^\d+(?:[.,]\d+)?|^[.,]\d+/.exec(s.slice(i));
    if (num) {
      out.push(num[0].replace(',', '.'));
      i += num[0].length;
      continue;
    }
    const word = [...FUNCS, 'Ans', 'π', 'e'].find((w) => s.startsWith(w, i));
    if (word) {
      out.push(word);
      i += word.length;
      continue;
    }
    if ('+−×÷^!%²()'.includes(s[i])) {
      out.push(s[i++]);
      continue;
    }
    throw new Error(`Símbolo inválido: ${s[i]}`);
  }
  return out;
}

function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0 || n > 170) throw new Error('Fatorial só de inteiros entre 0 e 170');
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

export function evaluate(src: string, opts: { angle?: AngleMode; ans?: number } = {}): number {
  const angle = opts.angle ?? 'deg';
  const toRad = (x: number) => (angle === 'deg' ? (x * Math.PI) / 180 : x);
  const fromRad = (x: number) => (angle === 'deg' ? (x * 180) / Math.PI : x);
  const t = tokenize(src);
  let p = 0;
  const peek = () => t[p];
  const take = (tok?: string) => {
    if (tok !== undefined && t[p] !== tok) throw new Error(tok === ')' ? 'Feche os parênteses' : `Esperado ${tok}`);
    return t[p++];
  };
  const startsPrimary = (tok?: string) => tok !== undefined && (/^[\d.]/.test(tok) || tok === '(' || tok === 'π' || tok === 'e' || tok === 'Ans' || (FUNCS as readonly string[]).includes(tok));

  function expr(): number {
    let v = term();
    while (peek() === '+' || peek() === '−') v = take() === '+' ? v + term() : v - term();
    return v;
  }
  function term(): number {
    let v = unary();
    for (;;) {
      if (peek() === '×') { take(); v *= unary(); }
      else if (peek() === '÷') {
        take();
        const d = unary();
        if (d === 0) throw new Error('Divisão por zero');
        v /= d;
      } else if (startsPrimary(peek())) v *= unary();
      else return v;
    }
  }
  function unary(): number {
    if (peek() === '−') { take(); return -unary(); }
    if (peek() === '+') { take(); return unary(); }
    return power();
  }
  function power(): number {
    const base = post();
    if (peek() === '^') { take(); return base ** unary(); }
    return base;
  }
  function post(): number {
    let v = primary();
    for (;;) {
      if (peek() === '!') { take(); v = factorial(v); }
      else if (peek() === '%') { take(); v /= 100; }
      else if (peek() === '²') { take(); v *= v; }
      else return v;
    }
  }
  function primary(): number {
    const tok = take();
    if (tok === undefined) throw new Error('Expressão incompleta');
    if (/^[\d.]/.test(tok)) return Number(tok);
    if (tok === 'π') return Math.PI;
    if (tok === 'e') return Math.E;
    if (tok === 'Ans') return opts.ans ?? 0;
    if (tok === '(') { const v = expr(); take(')'); return v; }
    if ((FUNCS as readonly string[]).includes(tok)) {
      take('(');
      const x = expr();
      take(')');
      return apply(tok as Func, x);
    }
    throw new Error(`Inesperado: ${tok}`);
  }
  function apply(f: Func, x: number): number {
    switch (f) {
      case 'sin': return Math.sin(toRad(x));
      case 'cos': return Math.cos(toRad(x));
      case 'tan': {
        if (angle === 'deg' && Math.abs(x % 180) === 90) throw new Error('tan indefinida');
        return Math.tan(toRad(x));
      }
      case 'asin': case 'acos':
        if (x < -1 || x > 1) throw new Error(`${f} exige valor entre −1 e 1`);
        return fromRad(f === 'asin' ? Math.asin(x) : Math.acos(x));
      case 'atan': return fromRad(Math.atan(x));
      case 'log': case 'ln':
        if (x <= 0) throw new Error('Logaritmo de número não positivo');
        return f === 'log' ? Math.log10(x) : Math.log(x);
      case '√':
        if (x < 0) throw new Error('Raiz de número negativo');
        return Math.sqrt(x);
    }
  }

  const v = expr();
  if (p < t.length) throw new Error(t[p] === ')' ? 'Parêntese sobrando' : `Inesperado: ${t[p]}`);
  if (!Number.isFinite(v)) throw new Error('Resultado fora do alcance');
  // Elimina ruído de ponto flutuante (sin 30° = 0,49999999999999994 → 0,5).
  return Number(v.toPrecision(12));
}

/** Formato pt-BR com até 10 casas, para exibir e para colar na resposta. */
export const formatResult = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 10, useGrouping: false });
