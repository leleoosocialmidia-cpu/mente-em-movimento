import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, Share, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown, FadeInLeft, FadeInRight, FadeOut } from 'react-native-reanimated';

import type { SetReviewItem } from '@/data/types.ts';
import { parseNumeric } from '@/domain/answers.ts';
import { localDateIn } from '@/domain/dates.ts';
import { PAST_EXERCISE_LIMIT } from '@/domain/past-exercises.ts';
import { buildHelpMessage } from '@/lib/help-message.ts';
import { newIdempotencyKey, PremiumRequiredError } from '@/services/daily-service.ts';
import { useApp } from '@/state/app-context.tsx';
import { Calculator } from '@/ui/calculator.tsx';
import { playEffect, useBackgroundMusic } from '@/services/sound.ts';
import { Icon } from '@/ui/icon.tsx';
import { Appear, FadeSwap, Feedback, FillBar, Stamp, useCountUp, useHaptics, useMotionAllowed } from '@/ui/motion.tsx';
import { SoundToggle } from '@/ui/sound-toggle.tsx';
import { QuestionInput } from '@/ui/question-input.tsx';
import { Button, Card, ErrorState, Loading, Notice, Screen, T, friendlyError, useAsync } from '@/ui/kit.tsx';
import { goHome } from '@/ui/nav.ts';
import { openPaywall } from '@/ui/premium-gate.ts';
import { levelColors, space } from '@/ui/theme.ts';

const DIFF = ['', 'Muito fácil', 'Fácil', 'Médio', 'Difícil', 'Desafiador'];

/** Os 3 exercícios de (data, nível). Gabarito e resolução só aparecem depois dos 3 respondidos. */
export default function Challenge() {
  const params = useLocalSearchParams<{ date?: string; level?: string }>();
  const { service, repo, profile, colors, scheme, bump } = useApp();
  useBackgroundMusic('math');
  const date = params.date ?? localDateIn(profile!.exerciseTimezone ?? profile!.timezone);
  const level = Number(params.level ?? profile!.mathLevel);
  const wide = useWindowDimensions().width >= 1000;
  const allowed = useMotionAllowed();
  const haptic = useHaptics();

  const data = useAsync(async () => {
    try {
      const [set, content] = await Promise.all([service!.ensureSet(date, level), repo!.getContent()]);
      return { set, content };
    } catch (e) {
      // Plano gratuito chegando por link/histórico ao 4º exercício do dia: troca esta tela pela de assinatura.
      if (e instanceof PremiumRequiredError) router.replace({ pathname: '/premium', params: { reason: e.reason } });
      throw e;
    }
  }, [service, repo, date, level]);

  const [index, setIndexRaw] = useState<number | null>(null);
  const [dir, setDir] = useState(1); // direção da última troca de exercício: 1 = avançou, -1 = voltou
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [hints, setHints] = useState<Record<string, number>>({});
  const [results, setResults] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [unreadable, setUnreadable] = useState<string>(); // id do exercício cuja resposta não deu para ler
  const [showCalc, setShowCalc] = useState(false);
  const [help, setHelp] = useState<{ position: number; tone: 'success' | 'danger'; text: string }>();
  // Chave por exercício: reenviar após falha de rede não duplica a resposta.
  const keys = useRef<Record<string, string>>({});

  const items = data.data?.set.items ?? [];
  const statusOf = (id: string, fallback: boolean | null, done: boolean) =>
    id in results ? { done: true, correct: results[id] } : { done, correct: fallback };
  const states = items.map(({ challenge: c }) => statusOf(c.id, c.correct, c.status === 'completed'));
  const allDone = items.length === 3 && states.every((s) => s.done);
  const firstPending = Math.max(0, states.findIndex((s) => !s.done));
  const i = index ?? (allDone ? 3 : firstPending); // 3 = tela de resolução
  const item = items[i];
  const setIndex = (next: number) => {
    if (next !== i) setDir(next > i ? 1 : -1);
    setIndexRaw(next);
  };
  const quota = data.data?.set.quota;
  const balance = quota ? PAST_EXERCISE_LIMIT - quota.unlocked.length : 0;

  const review = useAsync(async () => (allDone ? repo!.getSetReview(date, level) : null), [allDone, repo, date, level]);

  useEffect(() => {
    if (item && !item.locked && item.challenge.status === 'assigned' && !(item.challenge.id in results)) {
      repo!.markChallengeStarted(item.challenge.id).catch(() => undefined);
    }
  }, [item, repo, results]);

  if (data.loading) return <Loading />;
  if (data.error) {
    return (
      <Screen>
        <Button title="Início" icon="home" kind="ghost" size="sm" style={{ alignSelf: 'flex-start' }} onPress={goHome} accessibilityLabel="Voltar para o início" />
        <ErrorState message={data.error} onRetry={data.reload} />
      </Screen>
    );
  }
  const levelName = data.data!.content.levels.find((l) => l.id === level)?.name;
  const color = levelColors[scheme][level - 1];

  async function submit() {
    if (!item) return;
    const id = item.challenge.id;
    const answer = (answers[id] ?? '').trim();
    if (!answer) return;
    // Texto que não é número não é enviado: não conta como erro e a pessoa pode tentar de novo.
    if (!item.question.options?.length && parseNumeric(answer) === null) return setUnreadable(id);
    setBusy(true);
    setError(undefined);
    try {
      keys.current[id] ??= newIdempotencyKey();
      const r = await service!.submit({ idempotencyKey: keys.current[id], questionId: item.question.id, answer, hintsUsed: hints[id] ?? 0, kind: 'daily', dailyId: id });
      setIndex(i); // fica no exercício para mostrar o resultado; avança só pelo botão Próximo
      setResults((x) => ({ ...x, [id]: r.correct }));
      playEffect(r.correct ? 'correct' : 'wrong');
      haptic(r.correct ? 'ok' : 'bad');
      if (states.filter((s) => s.done).length + 1 === 3) {
        setTimeout(() => { playEffect('complete'); haptic('done'); }, 650); // conjunto concluído
      }
      bump();
    } catch (e) {
      if (e instanceof PremiumRequiredError) return data.reload(); // o dia virou com a tela aberta: volta a mostrar o saldo
      setError(friendlyError((e as Error).message));
    } finally {
      setBusy(false);
    }
  }

  async function unlock() {
    setBusy(true);
    setError(undefined);
    try {
      await service!.unlockPast(item!.challenge.id);
      data.reload();
    } catch (e) {
      if (e instanceof PremiumRequiredError) return data.reload(); // outra aba gastou o saldo
      setError(friendlyError((e as Error).message));
    } finally {
      setBusy(false);
    }
  }

  const answerText = (r: SetReviewItem) =>
    items.find((x) => x.question.id === r.questionId)?.question.options?.find((o) => o.id === r.answer)?.text ?? r.answer;

  // Só abre a folha de compartilhar do sistema: quem envia, e para quem, é o usuário.
  async function askHelp(r: SetReviewItem) {
    const message = buildHelpMessage({ statement: r.statement, yourAnswer: answerText(r), correctAnswer: r.correctAnswer });
    setHelp(undefined);
    try {
      await Share.share({ message });
    } catch (e) {
      if ((e as Error).name === 'AbortError') return; // a pessoa desistiu de compartilhar
      try {
        if (Platform.OS !== 'web') throw e;
        await navigator.clipboard.writeText(message);
        setHelp({ position: r.position, tone: 'success', text: 'Mensagem copiada. Cole no aplicativo que preferir.' });
      } catch {
        setHelp({ position: r.position, tone: 'danger', text: 'Não foi possível compartilhar agora. Tente de novo.' });
      }
    }
  }

  const nav = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, justifyContent: 'space-between', borderTopWidth: 1, borderColor: colors.border, paddingTop: space.md }}>
      <Button title="Anterior" icon="chevron_left" kind="ghost" size="sm" disabled={i === 0} onPress={() => { setError(undefined); setIndex(i - 1); }} />
      {i < 2 ? <Button title="Próximo" iconRight="chevron_right" kind="ghost" size="sm" onPress={() => { setError(undefined); setIndex(i + 1); }} /> : null}
      {i === 2 ? <Button title={allDone ? 'Ver como resolver' : 'Resumo'} iconRight="chevron_right" kind="ghost" size="sm" onPress={() => setIndex(3)} /> : null}
    </View>
  );

  const steps = (
    <View role="tablist" style={{ flexDirection: 'row', gap: space.xs }}>
      {states.map((s, n) => (
        <Button key={n} title={`${n + 1}`} size="sm" kind={n === i ? 'primary' : 'secondary'}
          icon={s.done ? (s.correct ? 'check_circle' : 'cancel') : items[n].locked ? 'lock' : undefined}
          accessibilityLabel={`Exercício ${n + 1}${s.done ? (s.correct ? ', acertou' : ', errou') : items[n].locked ? ', bloqueado' : ', pendente'}`}
          accessibilityState={{ selected: n === i }} onPress={() => setIndex(n)} />
      ))}
    </View>
  );

  const header = (
    <View style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: space.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap', maxWidth: '100%' }}>
          <Button title="Início" icon="home" kind="ghost" size="sm" onPress={goHome} accessibilityLabel="Voltar para o início" />
          <SoundToggle musicLabel="Clássica (Bach)" />
        </View>
        {steps}
      </View>
      {/* Progresso de relance; os botões 1, 2 e 3 acima continuam com ícone de acerto/erro (cor não é o único sinal). */}
      <View style={{ flexDirection: 'row', gap: space.xs }}>
        {states.map((s, n) => <FillBar key={n} filled={s.done} color={s.correct ? colors.success : colors.danger} track={colors.surfaceAlt} />)}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
        <T v="label" color={colors.text} style={{ flexShrink: 1 }}>Nível {level} · {levelName} · {new Date(`${date}T12:00:00Z`).toLocaleDateString('pt-BR', { timeZone: 'UTC' })}</T>
      </View>
      {quota ? <T v="small" role="status">Saldo de dias anteriores: {balance} de {PAST_EXERCISE_LIMIT} hoje</T> : null}
    </View>
  );

  // ---------- resumo / resolução (posição 4)
  if (i === 3) {
    const correct = states.filter((s) => s.correct).length;
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Resolução' }} />
        {header}
        {!allDone ? (
          <Card>
            <T v="heading">Faltam {states.filter((s) => !s.done).length} exercício(s)</T>
            <T>A resolução aparece quando os 3 exercícios forem respondidos.</T>
            <Button title="Ir para o pendente" onPress={() => setIndex(firstPending)} />
          </Card>
        ) : (
          <>
            <Card accent={color}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                <Stamp>
                  <View style={{ width: 52, height: 52, borderRadius: 26, borderWidth: 2, borderColor: color, backgroundColor: colors.mathSoft, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name={correct === 3 ? 'celebration' : 'emoji_events'} size={28} color={colors.math} />
                  </View>
                </Stamp>
                <View style={{ flex: 1 }}>
                  <T v="label">Conjunto concluído</T>
                  <Score correct={correct} />
                </View>
              </View>
              <T>{correct === 3 ? 'Excelente! Veja abaixo outras formas de pensar cada um.' : 'Veja abaixo como resolver cada tipo de exercício.'}</T>
            </Card>
            {review.loading ? <Loading /> : null}
            {review.error ? <ErrorState message={review.error} onRetry={review.reload} /> : null}
            {(review.data ?? []).map((r) => (
              <Appear key={r.position} order={r.position}>
              <Card>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                  <Icon name={r.correct ? 'check_circle' : 'cancel'} size={20} color={r.correct ? colors.success : colors.danger} />
                  <T v="label" color={r.correct ? colors.success : colors.danger} style={{ flexShrink: 1 }}>Exercício {r.position} · {r.correct ? 'você acertou' : 'você errou'}</T>
                </View>
                <T v="reading">{r.statement}</T>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                  <T v="small" style={{ backgroundColor: colors.surfaceAlt, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 }}>
                    Sua resposta: {answerText(r)}
                  </T>
                  <T v="small" color={colors.success} style={{ backgroundColor: colors.successSoft, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, fontWeight: '700' }}>
                    Correta: {r.correctAnswer}
                  </T>
                </View>
                <T v="heading">Como resolver</T>
                {r.explanation.map((s, n) => (
                  <View key={n} style={{ flexDirection: 'row', gap: space.sm }}>
                    <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: colors.mathSoft, alignItems: 'center', justifyContent: 'center' }}>
                      <T v="small" color={colors.math} style={{ fontWeight: '700' }}>{n + 1}</T>
                    </View>
                    <T style={{ flex: 1 }}>{s}</T>
                  </View>
                ))}
                {r.alternativeMethod ? <Notice><T v="small"><T v="small" style={{ fontWeight: '700' }}>Outra forma: </T>{r.alternativeMethod}</T></Notice> : null}
                <Button title="Pedir ajuda" icon="share" kind="ghost" size="sm" style={{ alignSelf: 'flex-start' }} onPress={() => askHelp(r)} />
                {help?.position === r.position ? <Notice tone={help.tone}>{help.text}</Notice> : null}
              </Card>
              </Appear>
            ))}
            <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap', justifyContent: 'space-between' }}>
              <Button title="Anterior" icon="chevron_left" kind="ghost" onPress={() => setIndex(2)} />
              <Button title="Voltar para o início" icon="home" onPress={goHome} />
            </View>
          </>
        )}
      </Screen>
    );
  }

  // ---------- exercício
  if (!item) return <ErrorState message="Exercício indisponível no momento." onRetry={data.reload} />;
  const id = item.challenge.id;
  const st = states[i];
  const usedHints = hints[id] ?? 0;
  // Troca direcional ("eixo compartilhado"): entra 25 px do lado para onde se andou. Sem `exiting`, para não manter dois cartões.
  const exercise = (
    <Animated.View key={`ex-${i}`} style={{ flex: wide ? 1 : undefined }}
      entering={allowed ? (dir > 0 ? FadeInRight : FadeInLeft).duration(220) : undefined}>
    <Card accent={color}>
      <T v="label">Exercício {i + 1} de 3 · {DIFF[item.question.difficulty]} · sem limite de tempo</T>
      {item.locked ? null : <FadeSwap key={`q-${id}`}><T v="reading" style={{ fontSize: 22, lineHeight: 34 }}>{item.question.statement}</T></FadeSwap>}
      {item.locked ? (
        balance > 0 ? (
          <>
            <T v="heading">Este exercício é de um dia anterior</T>
            <T>Liberar usa 1 do seu saldo de hoje. Depois de liberado, reabrir hoje não gasta de novo. O saldo renova amanhã e não acumula.</T>
            {error ? <Notice tone="danger">{error}</Notice> : null}
            <Button title="Liberar este exercício" icon="lock" onPress={unlock} busy={busy} style={{ alignSelf: 'flex-start' }} />
          </>
        ) : (
          <>
            <Notice tone="danger">{`Você já usou os ${PAST_EXERCISE_LIMIT} exercícios de dias anteriores de hoje. O saldo renova amanhã. Com o Premium, não há limite.`}</Notice>
            <Button title="Conhecer o Premium" icon="workspace_premium" onPress={() => openPaywall('past')} style={{ alignSelf: 'flex-start' }} />
          </>
        )
      ) : st.done ? (
        <Feedback key={`fb-${id}`} kind={st.correct ? 'success' : 'error'}>
          <Notice tone={st.correct ? 'success' : 'danger'}>
            {st.correct ? 'Você acertou!' : 'Você errou. A resolução aparece depois do terceiro exercício.'}
          </Notice>
        </Feedback>
      ) : (
        <>
          <QuestionInput question={item.question} value={answers[id] ?? ''} onSubmit={submit} disabled={busy}
            error={unreadable === id ? 'Digite só o número, ex.: 12,5' : undefined}
            onChange={(v) => { setUnreadable(undefined); setAnswers((x) => ({ ...x, [id]: v })); }} />
          {item.question.hints.slice(0, usedHints).map((h, n) => (
            <Notice key={n}><T v="small"><T v="small" style={{ fontWeight: '700' }}>Dica {n + 1}: </T>{h}</T></Notice>
          ))}
          {error ? <Notice tone="danger">{error}</Notice> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            <Button title="Confirmar resposta" icon="check" onPress={submit} busy={busy} disabled={!(answers[id] ?? '').trim()} />
            {usedHints < item.question.hints.length ? (
              <Button title={usedHints ? 'Outra dica' : 'Pedir uma dica'} icon="lightbulb" kind="ghost" accessibilityHint="Mostra uma orientação, não a solução"
                onPress={() => setHints((x) => ({ ...x, [id]: usedHints + 1 }))} />
            ) : null}
          </View>
        </>
      )}
      {nav}
    </Card>
    </Animated.View>
  );
  const calc = <Calculator onUse={st.done || item.locked || item.question.options?.length ? undefined : (v) => setAnswers((x) => ({ ...x, [id]: v }))} />;

  return (
    <Screen>
      <Stack.Screen options={{ title: `Exercício ${i + 1} de 3` }} />
      {header}
      {wide ? (
        <View style={{ flexDirection: 'row', gap: space.lg, alignItems: 'flex-start' }}>
          {exercise}
          <View style={{ width: 380 }}>{calc}</View>
        </View>
      ) : (
        <>
          {exercise}
          <Button title={showCalc ? 'Esconder calculadora' : 'Mostrar calculadora'} icon="calculate" kind="secondary" onPress={() => setShowCalc((s) => !s)}
            accessibilityState={{ expanded: showCalc }} />
          {showCalc ? (
            <Animated.View entering={allowed ? FadeInDown.duration(220) : undefined} exiting={allowed ? FadeOut.duration(150) : undefined}>{calc}</Animated.View>
          ) : null}
        </>
      )}
    </Screen>
  );
}

/** "N de 3 acertos" contando de 0 até N. O leitor de tela ouve só o valor final. */
function Score({ correct }: { correct: number }) {
  const n = useCountUp(correct);
  const label = `${correct} de 3 acertos`;
  // A contagem visível fica escondida do leitor de tela; um texto oculto com o valor final é o único anunciado.
  return (
    <View>
      <T v="display" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {n} de 3 acertos
      </T>
      <T role="status" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 }}>{label}</T>
    </View>
  );
}
