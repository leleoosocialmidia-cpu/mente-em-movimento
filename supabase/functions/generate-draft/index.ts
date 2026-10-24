// Gera RASCUNHO de questão ou reflexão com IA, apenas para administradores.
// Nada é publicado aqui: o conteúdo entra como 'review' e a aprovação exige revisão humana
// (o banco recusa aprovar conteúdo de IA sem reviewed_by). Dados de usuários nunca são enviados.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { z } from 'npm:zod@4';

import { getProvider } from '../_shared/ai.ts';
import { checkAnswer } from '../_shared/domain/answers.ts';
import { validateReflectionForPublish } from '../_shared/domain/integrity.ts';

const env = (k: string) => Deno.env.get(k) ?? undefined;
const cors = {
  'Access-Control-Allow-Origin': env('ALLOWED_ORIGIN') ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const Source = z.object({ workTitle: z.string(), year: z.string().optional(), locator: z.string().optional() });
const QuestionDraft = z.object({
  topicId: z.string(),
  difficulty: z.number().int().min(1).max(5),
  statement: z.string(),
  answer: z.number(),
  hints: z.array(z.string()).min(1),
  explanation: z.array(z.string()).min(1),
});
const ReflectionDraft = z.object({
  title: z.string(), body: z.string(),
  quoteKind: z.enum(['paraphrase', 'original']), // IA não propõe citações literais: risco de inventar
  author: z.string().optional(), inspiredBy: z.string().optional(),
  area: z.enum(['filosofia', 'psicologia', 'sociologia', 'ética', 'outras']),
  context: z.string(), explanation: z.string(),
  learnMore: z.object({
    meaning: z.string(), origin: z.string(), school: z.string(), authorPosition: z.string(),
    everyday: z.array(z.string()), critiques: z.array(z.string()), furtherReading: z.array(Source),
  }),
  sources: z.array(Source),
});
const Body = z.object({ kind: z.enum(['question', 'reflection']), topic: z.string().trim().min(3).max(200) });

const json = (b: unknown, status = 200) => Response.json(b, { status, headers: cors });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const auth = req.headers.get('Authorization') ?? '';
  const asUser = createClient(env('SUPABASE_URL')!, env('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
  const admin = createClient(env('SUPABASE_URL')!, env('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  const { data: user } = await asUser.auth.getUser();
  const { data: isAdmin } = await asUser.rpc('is_admin');
  if (!user?.user || !isAdmin) return json({ error: 'acesso restrito a administradores' }, 403);

  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return json({ error: 'pedido inválido' }, 400);

  const provider = getProvider(env);
  if (!provider) return json({ error: 'IA desativada nesta instalação (configure AI_PROVIDER e AI_API_KEY)' }, 503);

  // Limite diário de chamadas (app_settings.ai_daily_limit) para controlar custo.
  const { data: limitRow } = await admin.from('app_settings').select('value').eq('key', 'ai_daily_limit').single();
  const { count } = await admin.from('ai_usage').select('id', { count: 'exact', head: true }).gte('created_at', new Date(Date.now() - 86_400_000).toISOString());
  if ((count ?? 0) >= Number(limitRow?.value ?? 20)) return json({ error: 'limite diário de geração atingido' }, 429);

  const log = (ok: boolean, extra: Record<string, unknown>) =>
    admin.from('ai_usage').insert({ actor: user.user!.id, provider: provider.name, purpose: body.data.kind, ok, ...extra });

  try {
    if (body.data.kind === 'question') {
      const { data: topics } = await admin.from('math_topics').select('id, name');
      // Pesquisa na web por abordagens e fórmulas; o exercício em si é original (não copiado).
      const web = await provider.research(`Pesquise abordagens didáticas, fórmulas e tipos de problema sobre "${body.data.topic}" para o ensino de matemática.`);
      const r = await provider.generate({
        schema: QuestionDraft,
        system: 'Você cria exercícios ORIGINAIS de matemática em português do Brasil, com resposta numérica exata, dicas que orientam sem revelar a solução e explicação passo a passo. Use a pesquisa apenas como inspiração; não copie enunciados.',
        prompt: `Crie um exercício sobre: ${body.data.topic}. Use um destes topicId: ${(topics ?? []).map((t) => t.id).join(', ')}.\n\nPesquisa:\n${web.notes}`,
      });
      r.data.explanation.push(...web.urls.slice(0, 3).map((u) => `Referência consultada: ${u}`));
      const q = r.data;
      if (!topics?.some((t) => t.id === q.topicId)) throw new Error(`tópico desconhecido: ${q.topicId}`);
      if (!checkAnswer({ kind: 'numeric', value: q.answer }, String(q.answer))) throw new Error('gabarito inválido');
      const id = `ai.${crypto.randomUUID().slice(0, 8)}`;
      const { error } = await asUser.rpc('admin_save_question', {
        p: { id, topicId: q.topicId, difficulty: q.difficulty, statement: q.statement, hints: q.hints, explanation: q.explanation, answer: { kind: 'numeric', value: q.answer }, source: 'ai' },
      });
      if (error) throw new Error(error.message);
      await log(true, { model: r.model, input_tokens: (r.inputTokens ?? 0) + (web.inputTokens ?? 0), output_tokens: (r.outputTokens ?? 0) + (web.outputTokens ?? 0) });
      return json({ id, status: 'review' });
    }

    const web = await provider.research(`Pesquise em fontes acadêmicas e enciclopédias filosóficas sobre: ${body.data.topic}. Indique obras, autores e onde as ideias aparecem.`);
    const r = await provider.generate({
      schema: ReflectionDraft,
      system:
        'Você prepara reflexões em português do Brasil a partir de filosofia, psicologia e sociologia. Nunca invente citações: não use aspas; apresente ideias como paráfrase atribuída (quoteKind=paraphrase, com obra real em sources) ou como pergunta original do app (quoteKind=original, com inspiredBy e sem author). Cite apenas obras que você tem certeza de que existem; inclua críticas e interpretações alternativas.',
      prompt: `Tema: ${body.data.topic}\n\nPesquisa na web (use como base e cite as obras correspondentes):\n${web.notes}`,
    });
    const d = r.data;
    const id = `ai-${crypto.randomUUID().slice(0, 8)}`;
    const today = new Date().toISOString().slice(0, 10);
    // URLs consultadas entram como leituras sugeridas com data de consulta (exigência de auditoria).
    const webRefs = web.urls.slice(0, 5).map((url) => ({ workTitle: `Página consultada: ${new URL(url).hostname}`, url, accessedAt: today }));
    const draft = {
      ...d, id, author: d.quoteKind === 'original' ? undefined : d.author, status: 'review' as const,
      learnMore: { ...d.learnMore, furtherReading: [...d.learnMore.furtherReading, ...webRefs] },
    };
    const problems = validateReflectionForPublish(draft);
    const { error } = await asUser.rpc('admin_save_reflection', { p: { ...draft, source: 'ai' } });
    if (error) throw new Error(error.message);
    await log(true, { model: r.model, input_tokens: (r.inputTokens ?? 0) + (web.inputTokens ?? 0), output_tokens: (r.outputTokens ?? 0) + (web.outputTokens ?? 0) });
    // Fontes sugeridas pela IA precisam de conferência humana mesmo sem pendências formais.
    return json({ id, status: 'review', problems });
  } catch (e) {
    await log(false, { error: String((e as Error).message).slice(0, 500) });
    return json({ error: (e as Error).message }, 502);
  }
});
