import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { diagnosticLevel } from '@/domain/progression.ts';
import type { Content } from '@/data/types.ts';
import { newIdempotencyKey } from '@/services/daily-service.ts';
import { useApp } from '@/state/app-context.tsx';
import { QuestionInput } from '@/ui/question-input.tsx';
import { Button, Card, ErrorState, Loading, Notice, Screen, T, useAsync } from '@/ui/kit.tsx';
import { READING_WIDTH, space } from '@/ui/theme.ts';

/** Uma questão por nível: a mais fácil do banco manual. O servidor só corrige estas (diagnostic_question_ids). */
function pickDiagnostic(c: Content) {
  const levelOf = new Map(c.topics.map((t) => [t.id, t.levelId]));
  return c.levels
    .map((l) =>
      c.questions
        .filter((q) => q.source === 'manual' && levelOf.get(q.topicId) === l.id)
        .sort((a, b) => a.difficulty - b.difficulty || (a.id < b.id ? -1 : 1))[0],
    )
    .filter(Boolean)
    .map((q) => ({ q, levelId: levelOf.get(q.topicId)! }));
}

export default function Diagnostic() {
  const { repo, service, updateProfile, colors } = useApp();
  const content = useAsync(() => repo!.getContent(), [repo]);
  const items = useMemo(() => (content.data ? pickDiagnostic(content.data) : []), [content.data]);
  const [i, setI] = useState(0);
  const [answer, setAnswer] = useState('');
  const [results, setResults] = useState<{ levelId: number; correct: boolean }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  if (content.loading) return <Loading />;
  if (content.error) return <ErrorState message={content.error} onRetry={content.reload} />;

  const done = results.length === items.length && items.length > 0;
  if (done) {
    const rec = diagnosticLevel(results);
    const level = content.data!.levels.find((l) => l.id === rec)!;
    return (
      <Screen width={READING_WIDTH}>
        <Card tone="math">
          <T v="label" color={colors.math}>Resultado</T>
          <T v="title">Sugestão: nível {rec} — {level.name}</T>
          <T>Você acertou {results.filter((r) => r.correct).length} de {results.length}. Começar no primeiro nível com lacuna ajuda a consolidar a base; você pode mudar quando quiser.</T>
          <Button
            title={`Começar no nível ${rec}`}
            onPress={async () => {
              await updateProfile({ mathLevel: rec, onboarded: true });
              router.replace('/');
            }}
          />
          <Button title="Escolher outro nível" kind="ghost" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        </Card>
      </Screen>
    );
  }

  const { q, levelId } = items[i];
  async function submit() {
    setBusy(true);
    setError(undefined);
    try {
      const r = await service!.submit({ idempotencyKey: newIdempotencyKey(), questionId: q.id, answer, hintsUsed: 0, kind: 'diagnostic' });
      setResults((rs) => [...rs, { levelId, correct: r.correct }]);
      setAnswer('');
      setI((n) => Math.min(n + 1, items.length - 1));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen width={READING_WIDTH}>
      <T v="small" role="status">Questão {i + 1} de {items.length} · sem limite de tempo · não conta no seu histórico diário</T>
      <Card tone="math">
        <T v="reading">{q.statement}</T>
        <QuestionInput question={q} value={answer} onChange={setAnswer} onSubmit={submit} />
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
          <Button title="Responder" onPress={submit} busy={busy} disabled={!answer} />
          <Button title="Não sei" kind="ghost" onPress={() => { setResults((rs) => [...rs, { levelId, correct: false }]); setI((n) => Math.min(n + 1, items.length - 1)); }} />
        </View>
      </Card>
    </Screen>
  );
}
