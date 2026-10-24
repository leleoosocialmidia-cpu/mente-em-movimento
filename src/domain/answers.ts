import type { AnswerSpec } from './types.ts';

/**
 * Converte a resposta digitada em número. Aceita "1,5", "1.5", "-3", "3/4", "1 1/2", "25%" (→ 25)
 * e separador de milhar "1.000" quando há vírgula decimal ("1.000,5").
 * Retorna null se não for possível interpretar.
 */
export function parseNumeric(raw: string): number | null {
  let s = raw.trim().replace(/\s+/g, ' ').replace(/%$/, '').trim();
  if (!s) return null;

  const mixed = /^(-?)(\d+) (\d+)\/(\d+)$/.exec(s);
  if (mixed) {
    const den = Number(mixed[4]);
    if (den === 0) return null;
    const v = Number(mixed[2]) + Number(mixed[3]) / den;
    return mixed[1] ? -v : v;
  }
  const frac = /^(-?\d+(?:[.,]\d+)?)\/(-?\d+(?:[.,]\d+)?)$/.exec(s);
  if (frac) {
    const num = Number(frac[1].replace(',', '.'));
    const den = Number(frac[2].replace(',', '.'));
    return den === 0 ? null : num / den;
  }
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); // "1.000" = mil
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}

export const DEFAULT_TOLERANCE = 1e-6;

export function checkAnswer(spec: AnswerSpec, input: string): boolean {
  if (spec.kind === 'choice') return input === spec.correctOptionId;
  const n = parseNumeric(input);
  if (n === null) return false;
  return Math.abs(n - spec.value) <= (spec.tolerance ?? DEFAULT_TOLERANCE);
}
