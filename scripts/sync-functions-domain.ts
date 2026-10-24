/// <reference types="node" />
// Copia src/domain (TypeScript puro, sem dependências) para supabase/functions/_shared/domain,
// para que as Edge Functions (Deno) usem exatamente as mesmas regras do app.
// O teste tests/functions-domain.test.ts falha se as cópias divergirem.
import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

const src = resolve(import.meta.dirname, '../src/domain');
const dst = resolve(import.meta.dirname, '../supabase/functions/_shared/domain');
mkdirSync(dst, { recursive: true });
const files = readdirSync(src).filter((f) => f.endsWith('.ts'));
for (const f of files) copyFileSync(resolve(src, f), resolve(dst, f));
console.log(`${files.length} arquivos copiados para ${dst}`);
