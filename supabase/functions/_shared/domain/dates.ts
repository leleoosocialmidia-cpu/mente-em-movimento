import type { LocalDate } from './types.ts';

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Data real no formato YYYY-MM-DD (recusa `lixo` e 2026-02-30). */
export function isLocalDate(s: unknown): s is LocalDate {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function parts(tz: string, now: Date) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hourCycle: 'h23',
  });
  const out: Record<string, string> = {};
  for (const p of fmt.formatToParts(now)) out[p.type] = p.value;
  return out;
}

/** Data local (YYYY-MM-DD) do instante `now` no fuso `tz`. É a chave do "dia" de cada usuário. */
export function localDateIn(tz: string, now: Date = new Date()): LocalDate {
  const p = parts(tz, now);
  return `${p.year}-${p.month}-${p.day}`;
}

/** Minutos desde a meia-noite local. */
export function localMinutesIn(tz: string, now: Date = new Date()): number {
  const p = parts(tz, now);
  return Number(p.hour) * 60 + Number(p.minute);
}

export function isWeekendIn(tz: string, now: Date = new Date()): boolean {
  const w = parts(tz, now).weekday;
  return w === 'Sat' || w === 'Sun';
}

export function addDays(date: LocalDate, n: number): LocalDate {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(a: LocalDate, b: LocalDate): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** Instante absoluto de "data local + minutos" no fuso `tz` (resolve horário de verão por ajuste). */
export function zonedTime(date: LocalDate, minutes: number, tz: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  const target = Date.UTC(y, m - 1, d, 0, minutes);
  let t = target;
  for (let i = 0; i < 3; i++) {
    const p = parts(tz, new Date(t));
    const seen = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute));
    if (seen === target) break;
    t += target - seen;
  }
  return new Date(t);
}

export function parseHHMM(s: string): number {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(s);
  if (!m) throw new Error(`Horário inválido: ${s}`);
  return Number(m[1]) * 60 + Number(m[2]);
}
