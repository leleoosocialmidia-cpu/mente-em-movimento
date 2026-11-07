import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { formatSavedAt } from '@/lib/format-date.ts';
import { useApp } from '@/state/app-context.tsx';
import { Card, Chip, ErrorState, Loading, Screen, T, TextLink, useAsync } from '@/ui/kit.tsx';
import { openPaywall } from '@/ui/premium-gate.ts';
import { READING_WIDTH, space } from '@/ui/theme.ts';

export default function Notes() {
  const { repo, profile, colors, version } = useApp();
  const [onlyFav, setOnlyFav] = useState(false);
  const premium = profile?.plan === 'premium';
  const data = useAsync(async () => {
    const [content, notes] = await Promise.all([repo!.getContent(), repo!.listNotes()]);
    return notes
      // Favoritas primeiro (Premium), depois as mais recentes.
      .sort((a, b) => Number(b.favorite) - Number(a.favorite) || b.updatedAt.localeCompare(a.updatedAt))
      .map((n) => ({ ...n, reflection: content.reflections.find((r) => r.id === n.reflectionId) }));
  }, [repo, version]);
  if (data.loading) return <Loading />;
  if (data.error) return <ErrorState message={data.error} onRetry={data.reload} />;
  const list = data.data!.filter((n) => !onlyFav || n.favorite);
  return (
    <Screen width={READING_WIDTH}>
      <T v="small">Suas anotações são privadas: nem administradores têm acesso, e elas não são enviadas a serviços de IA.</T>
      {premium ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }} role="radiogroup">
          <Chip label="Todas" selected={!onlyFav} onPress={() => setOnlyFav(false)} />
          <Chip label="★ Favoritas" selected={onlyFav} onPress={() => setOnlyFav(true)} />
        </View>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          <Chip label="Todas" selected />
          <Chip label="Favoritas · Premium" onPress={() => openPaywall('favorites')} />
        </View>
      )}
      {!list.length ? (
        <Card>
          <T v="heading">{onlyFav ? 'Nenhuma anotação favorita' : 'Nenhuma anotação'}</T>
          <T color={colors.muted}>
            {onlyFav ? 'Marque uma anotação como favorita na tela da reflexão.' : 'Escrever é opcional. Quando quiser registrar uma ideia, use o campo de observações de uma reflexão.'}
          </T>
        </Card>
      ) : null}
      {list.map((n) => (
        <Card key={n.reflectionId} tone="reflection">
          <TextLink v="heading" color={colors.text} onPress={() => router.push({ pathname: '/reflection/[id]', params: { id: n.reflectionId } })}>
            {n.favorite ? '★ ' : ''}{n.reflection?.title ?? n.reflectionId}
          </TextLink>
          <T v="small">{formatSavedAt(n.updatedAt)}</T>
          <T v="reading">{n.text}</T>
        </Card>
      ))}
    </Screen>
  );
}
