import { describe, expect, it } from 'vitest';

import { formatSavedAt } from '../src/lib/format-date.ts';

describe('formatSavedAt', () => {
  it('respeita o fuso informado', () => {
    expect(formatSavedAt('2026-11-06T23:30:00Z', 'UTC')).toContain('23:30');
    expect(formatSavedAt('2026-11-06T23:30:00Z', 'America/Sao_Paulo')).toContain('20:30');
  });
});
