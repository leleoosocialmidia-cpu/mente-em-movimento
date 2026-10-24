// Operações da área administrativa. A autorização é verificada no banco (require_admin / RLS);
// esconder a tela no app é apenas conveniência.
import type { MathQuestion, Reflection } from '../domain/types.ts';
import { getSupabase } from '../lib/supabase.ts';

type Row = Record<string, any>;

async function call<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data;
}

export const adminOverview = () => call(getSupabase().rpc('admin_overview')) as Promise<Row>;

export async function adminListQuestions() {
  const rows = (await call(
    getSupabase().from('questions').select('*, question_versions(*, question_answers(*))').order('updated_at', { ascending: false }),
  )) as Row[];
  return rows.map((q) => {
    const v = (q.question_versions as Row[]).find((x) => x.version === q.current_version) ?? {};
    const a = (v.question_answers as Row[] | undefined)?.[0] ?? {};
    return {
      id: q.id, topicId: q.topic_id, difficulty: q.difficulty, status: q.status, source: q.source, version: q.current_version,
      statement: v.statement ?? '', options: v.options ?? undefined, hints: v.hints ?? [], answer: a.answer,
      explanation: a.explanation ?? [], alternativeMethod: a.alternative_method ?? undefined,
    } as MathQuestion;
  });
}

export async function adminListReflections() {
  return (await call(
    getSupabase().from('reflections').select('id, title, status, quote_kind, source, publish_from, updated_at').order('updated_at', { ascending: false }),
  )) as Row[];
}

export const adminSaveQuestion = (q: Omit<MathQuestion, 'version' | 'status'>) => call(getSupabase().rpc('admin_save_question', { p: q }));
export const adminSaveReflection = (r: Omit<Reflection, 'status'> & { publishFrom?: string }) =>
  call(getSupabase().rpc('admin_save_reflection', { p: r }));
export const adminSetStatus = (entity: 'question' | 'reflection', id: string, status: string) =>
  call(getSupabase().rpc('admin_set_status', { p_entity: entity, p_id: id, p_status: status }));

export const adminSetPlan = (email: string, premium: boolean) =>
  call(getSupabase().rpc('admin_set_plan', { p_email: email, p_premium: premium }));

/** Pede um rascunho à Edge Function de IA. O resultado entra como 'review' e exige aprovação humana. */
export async function adminGenerateDraft(kind: 'question' | 'reflection', topic: string) {
  const { data, error } = await getSupabase().functions.invoke('generate-draft', { body: { kind, topic } });
  if (error) throw new Error(`IA indisponível: ${error.message}. O conteúdo já aprovado continua funcionando normalmente.`);
  return data as { id: string; status: string };
}
