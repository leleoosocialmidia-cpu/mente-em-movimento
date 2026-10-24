import { describe, expect, it } from 'vitest';

import { evaluate, formatResult } from '../src/lib/calculator.ts';

describe('calculadora científica', () => {
  it.each([
    ['2+3×4', 14], ['(2+3)×4', 20], ['18−3×(4+2)÷9', 16], ['2^3^2', 512], ['−2^2', -4], ['2^−1', 0.5],
    ['5!', 120], ['50%', 0.5], ['3²', 9], ['√(81)', 9], ['2π', 2 * Math.PI], ['3(4+1)', 15],
    ['log(1000)', 3], ['ln(e)', 1], ['1,5×2', 3], ['10/4', 2.5], ['2*3-1', 5],
    ['sin(30)+cos(60)', 1], ['tan(45)', 1], ['asin(1)', 90], ['2sin(30)', 1],
  ])('%s = %s (graus)', (src, v) => expect(evaluate(src)).toBeCloseTo(v, 10));

  it('modo radianos e Ans', () => {
    expect(evaluate('sin(π÷2)', { angle: 'rad' })).toBe(1);
    expect(evaluate('Ans×2', { ans: 21 })).toBe(42);
  });

  it.each([['1÷0', 'Divisão por zero'], ['(2+3', 'Feche os parênteses'], ['2+3)', 'Parêntese sobrando'], ['√(−4)', 'Raiz'], ['log(0)', 'Logaritmo'],
    ['2.5!', 'Fatorial'], ['2+', 'incompleta'], ['tan(90)', 'tan'], ['2$3', 'inválido']])('erro em %s', (src, msg) => {
    expect(() => evaluate(src)).toThrow(msg);
  });

  it('formata em pt-BR sem ruído', () => {
    expect(formatResult(evaluate('1÷3'))).toBe('0,3333333333');
    expect(formatResult(evaluate('sin(30)'))).toBe('0,5');
    expect(formatResult(1234567)).toBe('1234567');
  });
});
