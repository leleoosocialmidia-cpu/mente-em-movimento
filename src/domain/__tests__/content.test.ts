import { describe, expect, it } from 'vitest';

import { checkAnswer } from '../answers.ts';
import { GENERATORS, generateVariant } from '../generators.ts';
import { QUESTIONS, TOPICS, diagnosticQuestions } from '../../content/math.ts';

// Soluções independentes, calculadas aqui por outro caminho (força bruta / fórmula alternativa),
// para cada questão manual. Uma questão nova sem entrada aqui faz o teste falhar.
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const fact = (n: number): number => (n <= 1 ? 1 : n * fact(n - 1));
const SOLVERS: Record<string, () => number | string> = {
  'f-cont-1': () => range(15, 23).length,
  'f-comp-1': () => ['a', 'b', 'c', 'd'][[4083, 4308, 4038, 4380].indexOf(Math.max(4083, 4308, 4038, 4380))],
  'f-op-1': () => range(1, 4 * 5).length * 38,
  'b-frac-1': () => 0.5 + 1 / 3,
  'b-frac-2': () => 1 - 0.375 - 0.25,
  'b-dec-1': () => (25 * 4) / 100,
  'b-pct-1': () => 80 * 1.1 * 0.9,
  'i-razao-1': () => range(1, 30).filter((i) => i % 5 < 3).length, // 3 de cada 5
  'i-r3-1': () => (6 * 10) / 4,
  'i-pot-1': () => 2 ** 5 - Math.sqrt(81),
  'i-expr-1': () => 18 - (3 * (4 + 2)) / 9,
  'a-eq-1': () => range(-100, 100).find((x) => 3 * x - 7 === 11)!,
  'a-ineq-1': () => {
    const sat = (x: number) => -2 * x + 5 > 1;
    const opts: Record<string, (x: number) => boolean> = { a: (x) => x > 2, b: (x) => x < 2, c: (x) => x > -2, d: (x) => x < -2 };
    const xs = range(-50, 50).map((x) => x / 5);
    return Object.keys(opts).find((k) => xs.every((x) => opts[k](x) === sat(x)))!;
  },
  'a-prod-1': () => {
    const [a, b] = [2, 5]; // raízes de t² − 7t + 10
    return a * a + b * b;
  },
  'a-sis-1': () => range(-50, 50).find((x) => range(-50, 50).some((y) => x + y === 10 && x - y === 4))!,
  'g-per-1': () => 7 + 7 + 7 + 7,
  'g-area-1': () => (10 * 6) / 2,
  'g-vol-1': () => 4 * 5 * 3,
  'g-ang-1': () => 180 - 48 - 67,
  'av-func-1': () => 2 * 9 - 9 + 1,
  'av-log-1': () => Math.log2(64),
  'av-exp-1': () => range(-10, 10).find((x) => 2 ** (x + 1) === 32)!,
  'av-trig-1': () => Math.sin(Math.PI / 6) + Math.cos(Math.PI / 3),
  'av-calc-1': () => ((2 + 1e-6) ** 3 - 8) / 1e-6, // derivada numérica
  'r-comb-1': () => new Set(perms('AMOR')).size,
  'r-comb-2': () => fact(6) / (fact(2) * fact(4)),
  'r-prob-1': () => range(0, 7).filter((m) => [1, 2, 4].filter((b) => m & b).length === 2).length / 8,
  'r-est-1': () => (4 + 8 + 6 + 10 + 7) / 5,
  'r-est-2': () => {
    const s = [3, 9, 1, 7, 5, 11].sort((a, b) => a - b);
    return (s[2] + s[3]) / 2;
  },
  'r-log-1': () => 'b',
};
function perms(s: string): string[] {
  if (s.length <= 1) return [s];
  return [...s].flatMap((c, i) => perms(s.slice(0, i) + s.slice(i + 1)).map((p) => c + p));
}

describe('banco de questões', () => {
  const manual = QUESTIONS.filter((q) => q.source === 'manual');

  it.each(manual.map((q) => [q.id, q] as const))('%s: resposta confere com solução independente', (id, q) => {
    const solver = SOLVERS[id];
    expect(solver, `sem solução independente para ${id}`).toBeDefined();
    const expected = solver();
    if (q.answer.kind === 'choice') expect(q.answer.correctOptionId).toBe(expected);
    else expect(Math.abs(q.answer.value - Number(expected))).toBeLessThanOrEqual(q.answer.tolerance ?? 1e-5);
  });

  it('IDs únicos, tópicos existentes, dica e explicação presentes', () => {
    expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(QUESTIONS.length);
    const topicIds = new Set(TOPICS.map((t) => t.id));
    for (const q of QUESTIONS) {
      expect(topicIds.has(q.topicId), q.id).toBe(true);
      expect(q.hints.length, q.id).toBeGreaterThan(0);
      expect(q.explanation.length, q.id).toBeGreaterThan(0);
      if (q.answer.kind === 'choice') expect(q.options?.some((o) => o.id === (q.answer as { correctOptionId: string }).correctOptionId)).toBe(true);
    }
  });

  it('todo nível tem questão de diagnóstico', () => expect(diagnosticQuestions()).toHaveLength(7));

  it('variações geradas são verificadas e aceitas pela correção automática', () => {
    for (const g of Object.keys(GENERATORS)) {
      for (let seed = 1; seed <= 200; seed++) {
        const q = generateVariant(g, seed);
        expect(q.status, `${g}#${seed}`).toBe('approved');
        // Como o usuário digita no Brasil: vírgula decimal ("2.125" seria lido como dois mil cento e vinte e cinco).
        if (q.answer.kind === 'numeric') expect(checkAnswer(q.answer, String(q.answer.value).replace('.', ',')), `${g}#${seed}`).toBe(true);
      }
    }
  });

  // Modelos de enunciado: trocando os números por #, sobram ao menos 3 textos diferentes.
  it.each(['soma-subtracao', 'contagem-intervalo', 'porcentagem', 'regra-de-tres', 'divisao-proporcional'])(
    '%s tem 3 ou mais modelos de enunciado',
    (g) => {
      const shapes = new Set(Array.from({ length: 200 }, (_, i) => generateVariant(g, i + 1).statement.replace(/\d+([.,]\d+)*/g, '#')));
      expect(shapes.size).toBeGreaterThanOrEqual(3);
    },
  );

  // Problemas de 2 a 3 etapas: nível certo e resposta "limpa" (no máximo 2 casas decimais).
  const MULTI_STEP: Record<string, number> = {
    'troco-compras': 1, 'desconto-acrescimo': 2, 'porcentagem-de-porcentagem': 2, 'escala-mapa': 3,
    'velocidade-tempo': 3, 'mistura-concentracao': 4, 'caixas-piso': 5, 'juros-simples-compostos': 6,
    'pa-poupanca': 6, 'media-ponderada': 7,
  };
  it.each(Object.entries(MULTI_STEP))('%s: nível %i e respostas limpas', (g, level) => {
    expect(TOPICS.find((tp) => tp.id === GENERATORS[g]?.topicId)?.levelId).toBe(level);
    for (let seed = 1; seed <= 200; seed++) {
      const a = generateVariant(g, seed).answer;
      const v = a.kind === 'numeric' ? a.value : NaN;
      expect(Math.abs(v * 100 - Math.round(v * 100)), `${g}#${seed}`).toBeLessThan(1e-6);
    }
  });

  it('enunciados sem exemplo que seja a resposta, sem "1x", "+ 0" e com milhar formatado nos tipos novos', () => {
    for (const g of Object.keys(GENERATORS)) {
      for (let seed = 1; seed <= 200; seed++) {
        const q = generateVariant(g, seed);
        const ex = /ex\.: (\d+)\/(\d+)/.exec(q.statement);
        if (ex && q.answer.kind === 'numeric') expect(Math.abs(Number(ex[1]) / Number(ex[2]) - q.answer.value), `${g}#${seed}`).toBeGreaterThan(1e-9);
        expect(q.statement, `${g}#${seed}`).not.toMatch(/(^|[^\d,.])1x|[+−] 0(?![\d,])|[+−] −/);
        if (g in MULTI_STEP) expect([q.statement, ...q.explanation, q.alternativeMethod ?? ''].join(' '), `${g}#${seed}`).not.toMatch(/(^|[^\d,])\d{4}/);
      }
    }
  });

  it('variação não verificável fica em revisão', () => {
    const original = GENERATORS.porcentagem.verify;
    GENERATORS.porcentagem.verify = () => false;
    try {
      expect(generateVariant('porcentagem', 1).status).toBe('review');
    } finally {
      GENERATORS.porcentagem.verify = original;
    }
  });
});
