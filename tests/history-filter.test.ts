import { describe, expect, it } from 'vitest';

import { filterHistoryDays } from '../src/services/stats.ts';

const perfect = { level: 1, done: 3, correct: 3 };
const withErrors = { level: 2, done: 3, correct: 1 };
const pending = { level: 3, done: 1, correct: 1 };
const days = [
  { date: '2026-11-03', sets: [perfect, withErrors] },
  { date: '2026-11-02', sets: [pending] },
  { date: '2026-11-01', sets: [perfect] },
  { date: '2026-10-31', sets: [] }, // dia só com reflexão
];

describe('filterHistoryDays', () => {
  it('all devolve tudo, inclusive dia sem conjunto', () => {
    expect(filterHistoryDays(days, 'all')).toEqual(days);
  });

  it('errors mantém só conjuntos com erro e remove dias vazios', () => {
    expect(filterHistoryDays(days, 'errors')).toEqual([{ date: '2026-11-03', sets: [withErrors] }]);
  });

  it('pending mantém só conjuntos incompletos e remove dias vazios', () => {
    expect(filterHistoryDays(days, 'pending')).toEqual([{ date: '2026-11-02', sets: [pending] }]);
  });
});
