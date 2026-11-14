import { describe, expect, it } from 'vitest';

import { validateReflectionForPublish } from '../../../domain/integrity.ts';
import { REFLECTIONS } from '../../reflections.ts';
import { REFLECTIONS_QUEUE } from '../index.ts';

describe('fila de reflexões em revisão', () => {
  it('tem 72 itens, todos em revisão e sem o campo verify', () => {
    expect(REFLECTIONS_QUEUE).toHaveLength(72);
    for (const r of REFLECTIONS_QUEUE) {
      expect(r.status, r.id).toBe('review');
      expect('verify' in r, r.id).toBe(false);
    }
  });

  it.each(REFLECTIONS_QUEUE.map((r) => [r.id, r] as const))('%s passa nas regras de publicação', (_id, r) => {
    expect(validateReflectionForPublish(r)).toEqual([]);
  });

  it('ids únicos (também contra as 19 atuais) e no formato aceito pelo banco', () => {
    const ids = [...REFLECTIONS, ...REFLECTIONS_QUEUE].map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of REFLECTIONS_QUEUE) expect(r.id).toMatch(/^[a-z0-9-]+$/);
  });

  it('toda citação literal tem fonte on-line com https e data de consulta', () => {
    for (const r of REFLECTIONS_QUEUE.filter((x) => x.quoteKind === 'literal')) {
      expect(r.sources.some((s) => s.url?.startsWith('https://') && s.accessedAt), r.id).toBe(true);
    }
  });
});
