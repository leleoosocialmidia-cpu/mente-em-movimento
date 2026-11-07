import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';

import type { SourceRef } from '@/domain/types.ts';
import { formatSavedAt } from '@/lib/format-date.ts';
import { shouldSaveNote } from '@/lib/note-save.ts';
import { useApp } from '@/state/app-context.tsx';
import { Button, Card, ErrorState, Field, Loading, Notice, Screen, T, TextLink, friendlyError, useAsync } from '@/ui/kit.tsx';
import { playEffect, useBackgroundMusic } from '@/services/sound.ts';
import { Appear, Pop } from '@/ui/motion.tsx';
import { goHome } from '@/ui/nav.ts';
import { handlePremiumError, openPaywall } from '@/ui/premium-gate.ts';
import { SoundToggle } from '@/ui/sound-toggle.tsx';
import { READING_WIDTH, space } from '@/ui/theme.ts';

function Source({ s }: { s: SourceRef }) {
  const { colors } = useApp();
  const text = [s.workTitle, s.year && `(${s.year})`, s.locator && `— ${s.locator}`].filter(Boolean).join(' ');
  return (
    <View style={{ gap: 2 }}>
      <T v="small" color={colors.text}>• {text}</T>
      {s.note ? <T v="small">{s.note}</T> : null}
      {s.url ? (
        <TextLink color={colors.reflection} onPress={() => Linking.openURL(s.url!)}>
          {s.url} (consultado em {s.accessedAt})
        </TextLink>
      ) : null}
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: space.xs }}>
      <T v="heading">{title}</T>
      {children}
    </View>
  );
}

export default function ReflectionScreen() {
  const { id, daily } = useLocalSearchParams<{ id: string; daily?: string }>();
  const { repo, profile, colors, bump } = useApp();
  useBackgroundMusic('reflection');
  const data = useAsync(async () => {
    const [content, favorites, notes, dailies] = await Promise.all([repo!.getContent(), repo!.listFavorites(), repo!.listNotes(), repo!.listDailyReflections()]);
    return {
      reflection: content.reflections.find((r) => r.id === id),
      favorite: favorites.includes(id),
      note: notes.find((n) => n.reflectionId === id)?.text ?? '',
      savedNote: notes.find((n) => n.reflectionId === id),
      daily: dailies.find((d) => d.id === daily),
    };
  }, [repo, id, daily]);

  const [more, setMore] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [favorite, setFavorite] = useState<boolean | null>(null);
  const [noteFavState, setNoteFavState] = useState<boolean | null>(null);
  const [savedAt, setSavedAt] = useState<string | null | undefined>(undefined);
  const [savedText, setSavedText] = useState<string | null>(null);
  const [status, setStatus] = useState<string>();
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string }>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (data.data?.daily && data.data.daily.status === 'assigned') repo!.markReflection(data.data.daily.id, 'opened').catch(() => undefined);
  }, [data.data, repo]);

  if (data.loading) return <Loading />;
  if (data.error) return <ErrorState message={data.error} onRetry={data.reload} />;
  const r = data.data!.reflection;
  if (!r) return <ErrorState message="Reflexão não encontrada ou não publicada." />;
  const noteValue = note ?? data.data!.note;
  const fav = favorite ?? data.data!.favorite;
  const savedNote = data.data!.savedNote;
  const noteFav = noteFavState ?? savedNote?.favorite ?? false;
  const noteSavedAt = savedAt === undefined ? savedNote?.updatedAt : savedAt;
  const noteSaved = !!noteSavedAt;
  const premium = profile?.plan === 'premium';
  const completed = (status ?? data.data!.daily?.status) === 'completed';

  const attribution =
    r.quoteKind === 'literal' ? `Citação de ${r.author}` :
    r.quoteKind === 'paraphrase' ? `Ideia de ${r.author}, em paráfrase do app (não é citação literal)` :
    `Elaboração do app inspirada em: ${r.inspiredBy}`;

  async function run(fn: () => Promise<void>, ok: string) {
    setBusy(true);
    setMsg(undefined);
    try {
      await fn();
      setMsg({ tone: 'success', text: ok });
      bump();
    } catch (e) {
      if (!handlePremiumError(e)) setMsg({ tone: 'danger', text: friendlyError((e as Error).message) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen width={READING_WIDTH}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: space.sm }}>
        <Button title="Início" icon="home" kind="ghost" size="sm" tone="reflection" onPress={goHome} accessibilityLabel="Voltar para o início" />
        <SoundToggle musicLabel="Natureza calma" />
      </View>
      <Appear style={{ gap: space.sm }}>
        <T v="label" color={colors.reflection}>{r.area}</T>
        <T v="display">{r.title}</T>
        <T v="small">{attribution}</T>
      </Appear>

      {r.quoteKind === 'literal' && r.quote ? (
        <View style={{ borderLeftWidth: 3, borderLeftColor: colors.reflection, paddingLeft: space.md, gap: space.xs }}>
          <T v="quote">“{r.quote}”</T>
          <T v="small">— {r.sources[0]?.workTitle}{r.sources[0]?.locator ? `, ${r.sources[0].locator}` : ''}</T>
          {r.translationNote ? <T v="small">{r.translationNote}</T> : null}
        </View>
      ) : null}

      <T v="reading">{r.body}</T>
      <Section title="Contexto"><T>{r.context}</T></Section>
      <Section title="Em poucas palavras"><T>{r.explanation}</T></Section>

      <Button tone="reflection" kind="secondary" icon="menu_book" title={more ? 'Mostrar menos' : 'Saber mais'} onPress={() => setMore((m) => !m)}
        accessibilityState={{ expanded: more }} />
      {more ? (
        <Card style={{ gap: space.lg }}>
          <Section title="Significado"><T>{r.learnMore.meaning}</T></Section>
          <Section title="Como surgiu"><T>{r.learnMore.origin}</T></Section>
          <Section title="Corrente de pensamento"><T>{r.learnMore.school}</T></Section>
          <Section title="Posição do autor"><T>{r.learnMore.authorPosition}</T></Section>
          <Section title="No cotidiano">{r.learnMore.everyday.map((e, i) => <T key={i}>• {e}</T>)}</Section>
          <Section title="Críticas e outras leituras">{r.learnMore.critiques.map((e, i) => <T key={i}>• {e}</T>)}</Section>
          <Section title="Para continuar estudando">{r.learnMore.furtherReading.map((s, i) => <Source key={i} s={s} />)}</Section>
          <Section title="Fontes">{r.sources.map((s, i) => <Source key={i} s={s} />)}</Section>
        </Card>
      ) : null}

      <Card tone="reflection">
        <Field
          label="Suas observações (opcional)"
          hint="Privadas: só você vê. Escreva o quanto quiser — ou nada."
          value={noteValue}
          onChangeText={setNote}
          multiline
          maxLength={20000}
        />
        {noteSavedAt ? <T v="small">Salva em {formatSavedAt(noteSavedAt)}</T> : null}
        {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          <Button tone="reflection" kind="secondary" icon="edit_note" title="Salvar anotação" busy={busy}
            onPress={() => run(async () => { await repo!.saveNote(r.id, noteValue); setSavedText(noteValue); setSavedAt(noteValue.trim() ? new Date().toISOString() : null); },
              noteValue.trim() ? 'Anotação salva.' : 'Anotação removida.')} />
          {/* Favoritar é Premium: no plano gratuito os botões levam à tela de assinatura (o banco também recusa). */}
          <Button tone="reflection" kind="ghost" icon={!premium ? 'lock' : fav ? 'star' : 'kid_star'} title={fav ? 'Reflexão favorita' : 'Favoritar reflexão'}
            accessibilityState={{ selected: fav }} accessibilityHint={premium ? undefined : 'Recurso do plano Premium'}
            onPress={() => (!premium && !fav ? openPaywall('favorites')
              : run(async () => { await repo!.setFavorite(r.id, !fav); setFavorite(!fav); }, fav ? 'Removida dos favoritos.' : 'Adicionada aos favoritos.'))} />
          <Button tone="reflection" kind="ghost" icon={!premium ? 'lock' : noteFav ? 'bookmark' : 'edit_note'} title={noteFav ? 'Anotação favorita' : 'Favoritar anotação'}
            accessibilityState={{ selected: noteFav }} disabled={premium && !noteSaved}
            accessibilityHint={!premium ? 'Recurso do plano Premium' : noteSaved ? undefined : 'Salve a anotação primeiro'}
            onPress={() => (!premium && !noteFav ? openPaywall('favorites')
              : run(async () => { await repo!.setNoteFavorite(r.id, !noteFav); setNoteFavState(!noteFav); },
                noteFav ? 'Anotação removida das favoritas.' : 'Anotação marcada como favorita.'))} />
        </View>
        {data.data!.daily ? (
          completed ? (
            <>
              <Pop><Notice tone="success">Reflexão do dia concluída.</Notice></Pop>
              <Button tone="reflection" icon="home" title="Voltar para o início" onPress={goHome} />
            </>
          ) : (
            <Button tone="reflection" icon="check" title="Concluir reflexão" busy={busy}
              accessibilityHint="Não é preciso escrever nada para concluir"
              onPress={() => run(async () => {
                if (shouldSaveNote(noteValue, savedText ?? data.data!.note)) {
                  await repo!.saveNote(r.id, noteValue);
                  setSavedText(noteValue);
                  setSavedAt(noteValue.trim() ? new Date().toISOString() : null);
                }
                await repo!.markReflection(data.data!.daily!.id, 'completed');
                setStatus('completed');
                playEffect('complete');
              }, 'Reflexão concluída. Até amanhã!')} />
          )
        ) : null}
      </Card>
    </Screen>
  );
}
