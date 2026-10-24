// Amplia o banco de um nível com novas variações VERIFICADAS (geradores do domínio), para que os
// usuários não repitam exercícios. Chamado pelo app quando faltam questões inéditas.
// Só grava questões cuja resposta passou na verificação independente; nada de conteúdo externo.
import { createClient } from 'npm:@supabase/supabase-js@2';

import { moreVariants } from '../_shared/domain/generators.ts';

const env = (k: string) => Deno.env.get(k) ?? '';
const cors = {
  'Access-Control-Allow-Origin': env('ALLOWED_ORIGIN') || '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (b: unknown, status = 200) => Response.json(b, { status, headers: cors });
const MAX_GENERATED_PER_LEVEL = 5000; // teto de segurança contra uso abusivo

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const asUser = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
  const { data: user } = await asUser.auth.getUser();
  if (!user?.user) return json({ error: 'não autenticado' }, 401);

  const level = Number((await req.json().catch(() => ({})))?.level);
  if (!Number.isInteger(level) || level < 1 || level > 20) return json({ error: 'nível inválido' }, 400);

  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const { data: topics } = await db.from('math_topics').select('id').eq('level_id', level);
  const topicIds = (topics ?? []).map((t) => t.id as string);
  const { data: existing, error } = await db
    .from('questions')
    .select('id, question_versions(statement)')
    .in('topic_id', topicIds);
  if (error) return json({ error: error.message }, 500);
  if ((existing ?? []).filter((q) => q.id.startsWith('gen.')).length >= MAX_GENERATED_PER_LEVEL) return json({ added: 0 });

  const fresh = moreVariants({
    topicIds,
    existingIds: new Set((existing ?? []).map((q) => q.id)),
    existingStatements: new Set((existing ?? []).flatMap((q) => (q.question_versions as { statement: string }[]).map((v) => v.statement))),
  });

  let added = 0;
  for (const q of fresh) {
    // Mesma sequência do seed: rascunho → versão → gabarito → aprovado (o gatilho exige gabarito).
    const { data: ins } = await db.from('questions')
      .upsert({ id: q.id, topic_id: q.topicId, difficulty: q.difficulty, status: 'draft', source: 'generator', current_version: 1 }, { onConflict: 'id', ignoreDuplicates: true })
      .select('id');
    if (!ins?.length) continue; // outra chamada concorrente já criou
    await db.from('question_versions').insert({ question_id: q.id, version: 1, statement: q.statement, options: q.options ?? null, hints: q.hints });
    await db.from('question_answers').insert({ question_id: q.id, version: 1, answer: q.answer, explanation: q.explanation, alternative_method: q.alternativeMethod ?? null });
    const { error: e } = await db.from('questions').update({ status: 'approved' }).eq('id', q.id);
    if (!e) added++;
  }
  return json({ added });
});
