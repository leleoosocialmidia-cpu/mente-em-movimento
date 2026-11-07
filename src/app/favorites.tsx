import { Redirect, router } from 'expo-router';

import { useApp } from '@/state/app-context.tsx';
import { Card, ErrorState, Loading, Screen, T, TextLink, useAsync } from '@/ui/kit.tsx';
import { READING_WIDTH } from '@/ui/theme.ts';

export default function Favorites() {
  const { repo, profile, colors, version } = useApp();
  const data = useAsync(async () => {
    const [content, favs] = await Promise.all([repo!.getContent(), repo!.listFavorites()]);
    return content.reflections.filter((r) => favs.includes(r.id));
  }, [repo, version]);
  if (profile?.plan !== 'premium') return <Redirect href={{ pathname: '/premium', params: { reason: 'favorites' } }} />;
  if (data.loading) return <Loading />;
  if (data.error) return <ErrorState message={data.error} onRetry={data.reload} />;
  return (
    <Screen width={READING_WIDTH}>
      {!data.data!.length ? (
        <Card><T v="heading">Nenhum favorito ainda</T><T color={colors.muted}>Toque em “Favoritar” numa reflexão para guardá-la aqui.</T></Card>
      ) : null}
      {data.data!.map((r) => (
        <Card key={r.id} tone="reflection">
          <TextLink v="heading" color={colors.text} onPress={() => router.push({ pathname: '/reflection/[id]', params: { id: r.id } })}>{r.title}</TextLink>
          <T v="small">{r.author ?? 'Elaboração do app'} · {r.area}</T>
        </Card>
      ))}
    </Screen>
  );
}
