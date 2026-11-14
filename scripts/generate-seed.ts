/// <reference types="node" />
// Gera supabase/seed.sql a partir de src/content (fonte única do conteúdo inicial).
// Uso: npm run seed:generate
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { LEVELS, QUESTIONS, TOPICS } from '../src/content/math.ts';
import { REFLECTIONS as APPROVED } from '../src/content/reflections.ts';
import { REFLECTIONS_QUEUE } from '../src/content/fila/index.ts';
import { validateReflectionForPublish } from '../src/domain/integrity.ts';

const q = (v: unknown) => (v === undefined || v === null ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
const arr = (xs: string[]) => `array[${xs.map(q).join(', ')}]::text[]`;
const json = (v: unknown) => (v === undefined ? 'null' : `${q(JSON.stringify(v))}::jsonb`);

const out: string[] = [
  '-- GERADO por scripts/generate-seed.ts — não edite à mão. Conteúdo de demonstração inicial.',
  'begin;',
];

for (const l of LEVELS) {
  out.push(`insert into public.math_levels (id, slug, name, description) values (${l.id}, ${q(l.slug)}, ${q(l.name)}, ${q(l.description)}) on conflict (id) do nothing;`);
}
TOPICS.forEach((t, i) => {
  out.push(`insert into public.math_topics (id, level_id, unit, name, objectives, position) values (${q(t.id)}, ${t.levelId}, ${q(t.unit)}, ${q(t.name)}, ${arr(t.objectives)}, ${i}) on conflict (id) do nothing;`);
});
for (const x of QUESTIONS) {
  out.push(
    `insert into public.questions (id, topic_id, difficulty, status, source, current_version) values (${q(x.id)}, ${q(x.topicId)}, ${x.difficulty}, 'draft', ${q(x.source)}, ${x.version}) on conflict (id) do nothing;`,
    `insert into public.question_versions (question_id, version, statement, options, hints) values (${q(x.id)}, ${x.version}, ${q(x.statement)}, ${json(x.options)}, ${arr(x.hints)}) on conflict do nothing;`,
    `insert into public.question_answers (question_id, version, answer, explanation, alternative_method) values (${q(x.id)}, ${x.version}, ${json(x.answer)}, ${arr(x.explanation)}, ${q(x.alternativeMethod)}) on conflict do nothing;`,
  );
  if (x.status === 'approved') out.push(`update public.questions set status = 'approved' where id = ${q(x.id)};`);
}

// A fila entra como 'review': só vira 'approved' quando um revisor aprova no painel admin.
const REFLECTIONS = [...APPROVED, ...REFLECTIONS_QUEUE];
const authors = [...new Set(REFLECTIONS.map((r) => r.author).filter(Boolean))] as string[];
for (const a of authors) out.push(`insert into public.authors (name) values (${q(a)}) on conflict (name) do nothing;`);
const works = new Map<string, string | undefined>();
for (const r of REFLECTIONS) for (const s of [...r.sources, ...r.learnMore.furtherReading]) works.set(s.workTitle, s.year);
for (const [title, year] of works) out.push(`insert into public.works (title, year) values (${q(title)}, ${q(year)}) on conflict (title) do nothing;`);

for (const r of REFLECTIONS) {
  const errors = validateReflectionForPublish(r);
  if (errors.length) throw new Error(`${r.id}: ${errors.join('; ')}`);
  const { furtherReading, ...learnMore } = r.learnMore;
  const author = r.author ? `(select id from public.authors where name = ${q(r.author)})` : 'null';
  out.push(
    `insert into public.reflections (id, title, body, quote_kind, quote, translation_note, author_id, inspired_by, area, context, explanation, learn_more, status) values (${q(r.id)}, ${q(r.title)}, ${q(r.body)}, ${q(r.quoteKind)}, ${q(r.quote)}, ${q(r.translationNote)}, ${author}, ${q(r.inspiredBy)}, ${q(r.area)}, ${q(r.context)}, ${q(r.explanation)}, ${json(learnMore)}, 'review') on conflict (id) do nothing;`,
  );
  const sources = [...r.sources.map((s) => ({ ...s, kind: 'source' })), ...furtherReading.map((s) => ({ ...s, kind: 'further_reading' }))];
  sources.forEach((s, i) => {
    out.push(
      `insert into public.reflection_sources (reflection_id, work_id, kind, locator, url, accessed_at, note, position) select ${q(r.id)}, id, ${q(s.kind)}, ${q(s.locator)}, ${q(s.url)}, ${q(s.accessedAt)}, ${q(s.note)}, ${i} from public.works where title = ${q(s.workTitle)} and not exists (select 1 from public.reflection_sources x where x.reflection_id = ${q(r.id)} and x.position = ${i});`,
    );
  });
  if (r.status === 'approved') out.push(`update public.reflections set status = 'approved' where id = ${q(r.id)};`);
}
out.push('commit;', '');

const file = resolve(import.meta.dirname, '../supabase/seed.sql');
writeFileSync(file, out.join('\n'), 'utf8');
console.log(`seed.sql: ${QUESTIONS.length} questões, ${APPROVED.length} reflexões aprovadas + ${REFLECTIONS_QUEUE.length} em revisão, ${authors.length} autores, ${works.size} obras → ${file}`);
