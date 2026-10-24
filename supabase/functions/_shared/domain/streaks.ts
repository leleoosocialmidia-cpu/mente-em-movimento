import { addDays } from './dates.ts';
import type { LocalDate } from './types.ts';

/**
 * Sequência de dias ativos. Um dia sem atividade apenas zera a sequência atual; o histórico
 * e a maior sequência permanecem. A sequência "atual" continua válida até o fim do dia seguinte
 * (o usuário ainda pode fazer a atividade de hoje).
 */
export function computeStreak(activeDates: LocalDate[], today: LocalDate) {
  const set = new Set(activeDates);
  const sorted = [...set].sort();
  let longest = 0;
  let run = 0;
  let prev: LocalDate | undefined;
  for (const d of sorted) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    longest = Math.max(longest, run);
    prev = d;
  }
  let current = 0;
  let cursor = set.has(today) ? today : addDays(today, -1);
  while (set.has(cursor)) {
    current++;
    cursor = addDays(cursor, -1);
  }
  return { current, longest, totalActiveDays: set.size };
}
