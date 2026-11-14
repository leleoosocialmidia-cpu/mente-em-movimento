/// <reference types="node" />
// Gera o pacote web de produção em pasta temporária, com Supabase fictício, e falha se ele trouxer
// conteúdo, gabarito ou geradores. Uso: npm run check:bundle
// Controle: `npm run check:bundle -- --demo` exporta com EXPO_PUBLIC_DEMO=1 e exige achar TODAS as marcas,
// o que prova que a busca funciona e que a demonstração continua levando o conteúdo.
import { execSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { QUESTIONS } from '../src/content/math.ts';
import { REFLECTIONS_QUEUE } from '../src/content/fila/index.ts';
import { REFLECTIONS } from '../src/content/reflections.ts';
import { GENERATORS } from '../src/domain/generators.ts';

const demo = process.argv.includes('--demo');

// Variantes geradas não têm texto literal no pacote: quem as denuncia são os geradores e as regex.
const manual = QUESTIONS.filter((q) => q.source === 'manual');
const texts = [
  ...manual.flatMap((q) => [q.statement, ...q.explanation, ...q.hints]),
  ...manual.flatMap((q) => (q.answer.kind === 'choice' ? (q.options ?? []).filter((o) => o.id === (q.answer as { correctOptionId: string }).correctOptionId).map((o) => o.text) : [])),
  ...REFLECTIONS.flatMap((r) => [r.title, r.body]),
].filter((s) => s.length >= 20); // texto curto ("x = 2") daria falso positivo
// A fila em revisão não pode aparecer nem na produção nem na demonstração.
const queue = REFLECTIONS_QUEUE.flatMap((r) => [r.title, r.body]);
// Nomes de gerador só contam como definição (`nome:{topicId`), pois alguns são palavras comuns.
const names = ['variantById', 'moreVariants', 'generateVariant'];
const patterns = [
  /\bgen\.[a-z$]/,
  /kind:['"]numeric['"],value:-?[\d.]/,
  /kind:['"]choice['"],correctOptionId:['"]/,
  ...Object.keys(GENERATORS).map((k) => new RegExp(`${k}['"]?:\\{topicId`)),
];

// O minificador pode escapar acentos e aspas: procura o texto cru e as formas escapadas.
const ascii = (s: string) => s.replace(/[\u0080-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
const forms = (s: string) =>
  [s, JSON.stringify(s).slice(1, -1), s.replace(/'/g, "\\'")].flatMap((b) => [b, ascii(b), ascii(b).replace(/\\u00([0-9a-f]{2})/g, '\\x$1')]);

const root = resolve(import.meta.dirname, '..');
const out = mkdtempSync(join(tmpdir(), 'bundle-check-'));
try {
  // Nunca herda as variáveis reais; EXPO_NO_DOTENV impede a leitura de .env e .env.local.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('EXPO_PUBLIC_')));
  Object.assign(env, {
    EXPO_NO_DOTENV: '1',
    EXPO_PUBLIC_SUPABASE_URL: 'https://ficticio.invalid',
    EXPO_PUBLIC_SUPABASE_KEY: 'chave-ficticia',
    ...(demo ? { EXPO_PUBLIC_DEMO: '1' } : {}),
  });
  // --clear: o cache do Metro não pode reaproveitar um build anterior com outro valor de EXPO_PUBLIC_DEMO.
  execSync(`npx expo export --platform web --clear --output-dir "${out}"`, { cwd: root, env: env as NodeJS.ProcessEnv, stdio: 'inherit' });

  const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name));
  const all = files.map((f) => readFileSync(f, 'latin1') + '\n' + readFileSync(f, 'utf8')).join('\n');
  const found = (s: string) => forms(s).some((f) => all.includes(f));

  const queueHits = queue.filter(found);
  const hits = [...texts.filter(found), ...names.filter((n) => all.includes(n)), ...patterns.filter((p) => p.test(all)).map(String)];
  const missing = [...texts.filter((s) => !found(s)), ...names.filter((n) => !all.includes(n)), ...patterns.filter((p) => !p.test(all)).map(String)];
  console.log(`check:bundle: ${files.length} arquivos, ${texts.length} textos, ${names.length} nomes, ${patterns.length} padrões; encontrados: ${hits.length}; fila em revisão: ${queueHits.length} de ${queue.length}`);

  const bad = [...(demo ? missing : hits), ...queueHits];
  for (const s of bad.slice(0, 20)) console.error(`  ${s.slice(0, 80)}`);
  if (queueHits.length) console.error(`FILA VAZOU: ${queueHits.length} textos de reflexões em revisão no pacote.`);
  if (bad.length) {
    console.error(demo ? `Controle falhou: ${bad.length} marcas não encontradas no pacote de demonstração.` : `VAZAMENTO: ${bad.length} marcas no pacote de produção.`);
    process.exitCode = 1;
  }
} finally {
  rmSync(out, { recursive: true, force: true });
}
