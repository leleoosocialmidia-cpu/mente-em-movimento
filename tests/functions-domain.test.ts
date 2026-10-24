/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

it('Edge Functions usam a mesma versão das regras de domínio (rode npm run functions:sync)', () => {
  const src = resolve(import.meta.dirname, '../src/domain');
  const dst = resolve(import.meta.dirname, '../supabase/functions/_shared/domain');
  for (const f of readdirSync(src).filter((x) => x.endsWith('.ts'))) {
    expect(readFileSync(resolve(dst, f), 'utf8'), f).toBe(readFileSync(resolve(src, f), 'utf8'));
  }
});
