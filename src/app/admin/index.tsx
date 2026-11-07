import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { adminGenerateDraft, adminListQuestions, adminListReflections, adminOverview, adminSetPlan, adminSetStatus } from '@/data/admin.ts';
import { useApp } from '@/state/app-context.tsx';
import { Button, Card, Chip, ErrorState, Field, Loading, Notice, Screen, T, friendlyError, useAsync } from '@/ui/kit.tsx';
import { space } from '@/ui/theme.ts';

const STATUS: Record<string, string> = { draft: 'rascunho', review: 'em revisão', approved: 'publicado', archived: 'arquivado' };

const counts = (o?: Record<string, number> | null) =>
  Object.entries(o ?? {}).map(([k, n]) => `${n} ${STATUS[k] ?? k}`).join(', ') || 'nenhum';

export default function Admin() {
  const { profile, repo, colors } = useApp();
  const [filter, setFilter] = useState<string>('review');
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string }>();
  const [aiTopic, setAiTopic] = useState('');
  const [planEmail, setPlanEmail] = useState('');
  const data = useAsync(async () => {
    const [overview, questions, reflections] = await Promise.all([adminOverview(), adminListQuestions(), adminListReflections()]);
    return { overview, questions, reflections };
  }, []);
  useFocusEffect(useCallback(() => data.reload(), [])); // eslint-disable-line react-hooks/exhaustive-deps

  if (repo?.mode !== 'supabase' || !profile?.isAdmin) return <ErrorState message="Área restrita a administradores com conta." />;
  if (data.loading && !data.data) return <Loading />;
  if (data.error) return <ErrorState message={data.error} onRetry={data.reload} />;
  const { overview: o, questions, reflections } = data.data!;

  async function act(fn: () => Promise<unknown>, ok: string) {
    setMsg(undefined);
    try {
      await fn();
      setMsg({ tone: 'success', text: ok });
      data.reload();
    } catch (e) {
      setMsg({ tone: 'danger', text: friendlyError((e as Error).message) });
    }
  }

  const statusButtons = (entity: 'question' | 'reflection', id: string, status: string) => (
    <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
      {status !== 'approved' ? <Button title="Aprovar" kind="secondary" size="sm" onPress={() => act(() => adminSetStatus(entity, id, 'approved'), 'Publicado.')} /> : null}
      {status !== 'archived' ? <Button title="Arquivar" kind="secondary" size="sm" onPress={() => act(() => adminSetStatus(entity, id, 'archived'), 'Arquivado.')} /> : null}
      <Button title="Editar" kind="secondary" size="sm" onPress={() => router.push({ pathname: entity === 'question' ? '/admin/question' : '/admin/reflection', params: { id } })} />
    </View>
  );

  return (
    <Screen>
      <Card>
        <T v="heading">Indicadores</T>
        <T v="small">
          Usuários: {o.users} · ativos nas últimas 24h: {o.active_today} · questões: {counts(o.questions)} · reflexões: {counts(o.reflections)} · notificações 24h: {counts(o.notifications_24h)}
        </T>
        {(o.notification_errors as any[]).map((e, i) => <T key={i} v="small" color={colors.danger}>Notificação {e.slot}: {e.error}</T>)}
        {(o.ai_errors as any[]).map((e, i) => <T key={`ai${i}`} v="small" color={colors.danger}>IA ({e.purpose}): {e.error}</T>)}
      </Card>

      <Card>
        <T v="heading">Novo conteúdo</T>
        <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
          <Button title="Nova questão" kind="secondary" onPress={() => router.push('/admin/question')} />
          <Button title="Nova reflexão" kind="secondary" tone="reflection" onPress={() => router.push('/admin/reflection')} />
        </View>
        <Field label="Rascunho com IA (opcional)" hint="Ex.: 'porcentagem com descontos' ou 'Hannah Arendt e o juízo'. O rascunho entra em revisão; nada é publicado sem aprovação humana." value={aiTopic} onChangeText={setAiTopic} />
        <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
          <Button title="Gerar questão" kind="secondary" size="sm" onPress={() => act(() => adminGenerateDraft('question', aiTopic), 'Rascunho criado e enviado para revisão.')} />
          <Button title="Gerar reflexão" kind="secondary" size="sm" tone="reflection" onPress={() => act(() => adminGenerateDraft('reflection', aiTopic), 'Rascunho criado e enviado para revisão.')} />
        </View>
      </Card>
      <Card>
        <T v="heading">Plano Premium</T>
        <T v="small">Concede ou retira o Premium pelo e-mail da conta (até haver integração de pagamento).</T>
        <Field label="E-mail do usuário" value={planEmail} onChangeText={setPlanEmail} autoCapitalize="none" inputMode="email" />
        <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
          <Button title="Ativar Premium" kind="secondary" size="sm" onPress={() => act(() => adminSetPlan(planEmail, true), 'Premium ativado.')} />
          <Button title="Retirar Premium" kind="secondary" size="sm" onPress={() => act(() => adminSetPlan(planEmail, false), 'Premium retirado.')} />
        </View>
      </Card>
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}

      <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
        {['review', 'draft', 'approved', 'archived'].map((s) => <Chip key={s} label={STATUS[s]} selected={filter === s} onPress={() => setFilter(s)} />)}
      </View>

      <Card tone="math">
        <T v="heading">Questões ({STATUS[filter]})</T>
        {questions.filter((q) => q.status === filter).slice(0, 100).map((q) => (
          <View key={q.id} style={{ gap: space.xs, paddingVertical: space.sm, borderBottomWidth: 1, borderColor: colors.border }}>
            <T v="small">{q.id} · v{q.version} · {q.topicId} · dif. {q.difficulty} · {q.source}</T>
            <T>{q.statement}</T>
            {statusButtons('question', q.id, q.status)}
          </View>
        ))}
      </Card>
      <Card tone="reflection">
        <T v="heading">Reflexões ({STATUS[filter]})</T>
        {reflections.filter((r) => r.status === filter).map((r) => (
          <View key={r.id} style={{ gap: space.xs, paddingVertical: space.sm, borderBottomWidth: 1, borderColor: colors.border }}>
            <T v="small">{r.id} · {r.quote_kind} · {r.source}{r.publish_from ? ` · agendada para ${r.publish_from}` : ''}</T>
            <T>{r.title}</T>
            {statusButtons('reflection', r.id, r.status)}
          </View>
        ))}
      </Card>
    </Screen>
  );
}
