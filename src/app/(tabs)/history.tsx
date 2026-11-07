import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { filterHistoryDays, type HistoryFilter } from '@/services/stats.ts';
import { useApp } from '@/state/app-context.tsx';
import { Card, Chip, ErrorState, Loading, Screen, T, Tap, TextLink, useAsync } from '@/ui/kit.tsx';
import { levelColors, space } from '@/ui/theme.ts';

const fmt = (d: string) =>
  new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${d}T12:00:00Z`));

export default function History() {
  const { repo, colors, scheme, version } = useApp();
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const data = useAsync(async () => {
    const [content, challenges, reflections] = await Promise.all([repo!.getContent(), repo!.listDailyChallenges(), repo!.listDailyReflections()]);
    const dates = [...new Set([...challenges.map((c) => c.localDate), ...reflections.map((r) => r.localDate)])].sort().reverse();
    return dates.map((d) => {
      const r = reflections.find((x) => x.localDate === d);
      const day = challenges.filter((x) => x.localDate === d);
      const sets = [...new Set(day.map((c) => c.level))].sort().map((level) => {
        const cs = day.filter((c) => c.level === level);
        return {
          level,
          name: content.levels.find((l) => l.id === level)?.name,
          done: cs.filter((c) => c.status === 'completed').length,
          correct: cs.filter((c) => c.correct).length,
        };
      });
      return { date: d, sets, r, reflection: r && content.reflections.find((x) => x.id === r.reflectionId) };
    });
  }, [repo, version]);
  useFocusEffect(useCallback(() => data.reload(), [])); // eslint-disable-line react-hooks/exhaustive-deps

  if (data.loading && !data.data) return <Loading />;
  if (data.error) return <ErrorState message={data.error} onRetry={data.reload} />;

  const list = filterHistoryDays(data.data!, filter);

  return (
    <Screen>
      <T v="title">Histórico</T>
      <View style={{ flexDirection: 'row', gap: space.md }}>
        <TextLink onPress={() => router.push('/favorites')}>Favoritos</TextLink>
        <TextLink onPress={() => router.push('/notes')}>Anotações</TextLink>
      </View>
      {data.data!.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }} role="radiogroup">
          <Chip label="Todos" selected={filter === 'all'} onPress={() => setFilter('all')} />
          <Chip label="Com erros" selected={filter === 'errors'} onPress={() => setFilter('errors')} />
          <Chip label="Pendentes" selected={filter === 'pending'} onPress={() => setFilter('pending')} />
        </View>
      ) : (
        <Card><T v="heading">Seu histórico começa hoje</T><T color={colors.muted}>Cada desafio respondido e cada reflexão concluída aparecem aqui, com a correção para revisar quando quiser.</T></Card>
      )}
      {data.data!.length && !list.length ? (
        <Card><T v="heading">Nada neste filtro</T><T color={colors.muted}>Escolha outro filtro para ver o restante do histórico.</T></Card>
      ) : null}
      {list.map(({ date, sets, r, reflection }) => (
        <Card key={date} style={{ gap: space.sm }}>
          <T v="label">{fmt(date)}</T>
          {sets.map((s) => (
            <Tap key={s.level} role="link" onPress={() => router.push({ pathname: '/challenge', params: { date, level: String(s.level) } })}>
              <T>
                <T color={levelColors[scheme][s.level - 1]} style={{ fontWeight: '700' }}>Nível {s.level} · </T>
                {s.name} — {s.correct}/3 acertos{s.done < 3 ? `, ${3 - s.done} pendente(s)` : ''}
                <T v="small" color={colors.math}>  {s.done < 3 ? 'continuar' : 'rever'} ›</T>
              </T>
            </Tap>
          ))}
          {filter === 'all' && r && reflection ? (
            <Tap role="link" onPress={() => router.push({ pathname: '/reflection/[id]', params: { id: reflection.id, daily: r.id } })}>
              <T>
                <T color={colors.reflection} style={{ fontWeight: '700' }}>Reflexão · </T>
                {reflection.title} — {r.status === 'completed' ? 'concluída' : r.status === 'opened' ? 'lida' : 'não aberta'}
              </T>
            </Tap>
          ) : null}
        </Card>
      ))}
    </Screen>
  );
}
