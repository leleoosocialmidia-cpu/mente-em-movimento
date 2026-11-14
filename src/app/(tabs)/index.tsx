import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useWindowDimensions, View, type LayoutRectangle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { addDays } from '@/domain/dates.ts';
import { daySummary } from '@/services/stats.ts';
import { useApp } from '@/state/app-context.tsx';
import { Icon } from '@/ui/icon.tsx';
import { HomeSkeleton } from '@/ui/home-skeleton.tsx';
import { Button, Card, ErrorState, Notice, Screen, Section, T, Tap, useAsync } from '@/ui/kit.tsx';
import { MUSIC, useBackgroundMusic, useSoundPrefs } from '@/services/sound.ts';
import { Appear, EASE_ENTER, FadeSwap, useHaptics, useMotionAllowed } from '@/ui/motion.tsx';
import { openPaywall } from '@/ui/premium-gate.ts';
import { SoundToggle } from '@/ui/sound-toggle.tsx';
import { ProgressPanel } from '@/ui/progress-panel.tsx';
import { levelColors, motion, radius, space } from '@/ui/theme.ts';

const fmtDate = (d: string) =>
  new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${d}T12:00:00Z`));

export default function Home() {
  const { service, colors, scheme, version, profile, updateProfile } = useApp();
  const width = useWindowDimensions().width;
  const wide = width >= 900;
  const state = useAsync(() => service!.today(), [service, version]);
  useFocusEffect(useCallback(() => state.reload(), [])); // eslint-disable-line react-hooks/exhaustive-deps
  const [picked, setPicked] = useState<string | null>(null);
  const { homeTrack } = useSoundPrefs();
  useBackgroundMusic(homeTrack);
  const haptic = useHaptics();
  // Posição de cada item do seletor de nível, medida uma vez por layout, para o marcador deslizante.
  const [rects, setRects] = useState<Record<number, LayoutRectangle>>({});

  if (state.loading && !state.data) return <HomeSkeleton />;
  if (state.error) return <ErrorState message={state.error} onRetry={state.reload} />;
  const t = state.data!;
  const date = picked ?? t.date;
  const isToday = date === t.date;
  const level = profile!.mathLevel;
  const levels = t.content.levels;
  const summary = daySummary(t.challenges, date);
  const set = t.challenges.filter((c) => c.localDate === date && c.level === level).sort((a, b) => a.position - b.position);
  const done = set.filter((c) => c.status === 'completed').length;
  // Plano gratuito: um conjunto por dia. Se já existe em outro nível, este fica bloqueado.
  const usedLevel = profile!.plan !== 'premium' ? t.challenges.find((c) => c.localDate === date && c.level !== level)?.level : undefined;
  const colorOf = (l: number) => levelColors[scheme][l - 1];
  const onColor = scheme === 'dark' ? colors.bg : '#FFFFFF';
  const current = levels.find((l) => l.id === level);
  const firstName = profile!.displayName.split(' ')[0];

  const dayNav = (
    <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, backgroundColor: colors.surface }}>
      <Tap role="button" accessibilityLabel="Dia anterior" disabled={date <= addDays(t.date, -365)} onPress={() => setPicked(addDays(date, -1))}
        style={{ alignItems: 'center' }}>
        <Icon name="chevron_left" color={colors.text} />
      </Tap>
      <Tap role="button" accessibilityLabel="Voltar para hoje" disabled={isToday} onPress={() => setPicked(null)}
        style={{ paddingHorizontal: space.md, borderLeftWidth: 1, borderRightWidth: 1, borderColor: colors.border }}>
        <T v="small" color={isToday ? colors.muted : colors.math} style={{ fontWeight: '700' }}>Hoje</T>
      </Tap>
      <Tap role="button" accessibilityLabel="Próximo dia" disabled={isToday} onPress={() => setPicked(addDays(date, 1))}
        style={{ alignItems: 'center', opacity: isToday ? 0.35 : 1 }}>
        <Icon name="chevron_right" color={colors.text} />
      </Tap>
    </View>
  );

  const marker = rects[level];
  const levelItem = (l: (typeof levels)[number]) => {
    const sel = l.id === level;
    const s = summary.get(l.id);
    return (
      <Tap key={l.id} role="radio" accessibilityState={{ checked: sel }}
        accessibilityLabel={`Nível ${l.id}, ${l.name}${s ? `, ${s.correct} de 3 acertos neste dia` : ''}`}
        onLayout={(e) => {
          const r = e.nativeEvent.layout;
          const old = rects[l.id];
          if (!old || old.x !== r.x || old.y !== r.y || old.width !== r.width || old.height !== r.height) setRects((x) => ({ ...x, [l.id]: r }));
        }}
        onPress={() => {
          if (sel) return;
          haptic('tap');
          updateProfile({ mathLevel: l.id });
        }}
        style={({ hovered }: { hovered?: boolean }) => ({
          flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: 10, paddingHorizontal: space.sm,
          // no celular os 7 dividem uma linha: placar embaixo do círculo, sem padding lateral
          ...(wide ? null : { flex: 1, minWidth: 0, flexDirection: 'column' as const, gap: 2, paddingHorizontal: 0 }),
          // Medido, o marcador deslizante desenha a seleção; antes disso, o próprio item desenha.
          borderRadius: radius.md, borderWidth: 1.5, borderColor: sel && !marker ? colorOf(l.id) : 'transparent',
          backgroundColor: sel ? (marker ? 'transparent' : colors.surface) : hovered ? colors.surfaceAlt : 'transparent',
        })}>
        <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: colorOf(l.id), alignItems: 'center', justifyContent: 'center' }}>
          <T v="small" color={onColor} style={{ fontWeight: '700' }}>{l.id}</T>
        </View>
        {wide ? <T v="small" color={colors.text} style={{ flex: 1, fontWeight: sel ? '700' : '500' }} numberOfLines={2}>{l.name}</T> : null}
        {s ? <T v="small" color={colors.text} style={{ fontWeight: '700' }}>{s.correct}/3</T> : null}
      </Tap>
    );
  };

  const stepTile = (n: number) => {
    const c = set.find((x) => x.position === n);
    const st = !c || c.status !== 'completed' ? 'pending' : c.correct ? 'right' : 'wrong';
    return (
      <View key={n} style={{ flex: 1, minWidth: 130, flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm + 4,
        borderRadius: radius.md, backgroundColor: colors.surfaceAlt }}>
        <Icon name={st === 'right' ? 'check_circle' : st === 'wrong' ? 'cancel' : 'radio_button_unchecked'} size={22}
          color={st === 'right' ? colors.success : st === 'wrong' ? colors.danger : colors.muted} />
        <View>
          <T v="small" color={colors.text} style={{ fontWeight: '600' }}>Exercício {n}</T>
          <T v="small" style={{ fontSize: 12 }}>{st === 'right' ? 'acertou' : st === 'wrong' ? 'errou' : 'pendente'}</T>
        </View>
      </View>
    );
  };

  return (
    <Screen>
      <Appear style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: space.md, flexWrap: 'wrap' }}>
        <FadeSwap key={date} style={{ flexShrink: 1 }}>
          <T v="label">{isToday ? (firstName ? `Olá, ${firstName}` : 'Hoje') : 'Dia anterior'}</T>
          <T v="display" style={{ fontSize: width < 600 ? 26 : 32, lineHeight: width < 600 ? 32 : 40 }}>{fmtDate(date)}</T>
        </FadeSwap>
        {dayNav}
      </Appear>

      <Appear order={1}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, flexWrap: 'wrap', paddingVertical: space.sm, paddingHorizontal: space.md,
          borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <Icon name="headphones" size={20} color={colors.math} />
            <T v="heading" style={{ fontSize: 15 }}>Música para foco</T>
          </View>
          <SoundToggle musicLabel={MUSIC[homeTrack].label} chooser />
        </View>
      </Appear>

      <View style={{ flexDirection: wide ? 'row' : 'column', gap: space.lg, alignItems: 'flex-start' }}>
        {wide ? (
          <Appear order={1} style={{ width: 220, gap: 2 }}>
            <View role="radiogroup" accessibilityLabel="Nível de dificuldade" style={{ gap: 2 }}>
              {marker ? <LevelMarker rect={marker} color={colorOf(level)} background={colors.surface} /> : null}
              <T v="label" style={{ marginBottom: space.sm }}>Dificuldade</T>
              {levels.map(levelItem)}
            </View>
          </Appear>
        ) : (
          <View role="radiogroup" accessibilityLabel="Nível de dificuldade" style={{ flexDirection: 'row', gap: space.xs, alignSelf: 'stretch' }}>
            {marker ? <LevelMarker rect={marker} color={colorOf(level)} background={colors.surface} /> : null}
            {levels.map(levelItem)}
          </View>
        )}

        <View style={{ flex: 1, gap: space.xl, alignSelf: 'stretch' }}>
          <Appear order={2}>
          <Card accent={colorOf(level)}>
            <FadeSwap key={`${level}-${date}`} style={{ gap: 2 }}>
              <T v="label" color={colorOf(level)}>Nível {level} · {current?.name}</T>
              <T v="title">{isToday ? 'Seus exercícios de hoje' : 'Exercícios deste dia'}</T>
              <T v="small">{current?.description}</T>
            </FadeSwap>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>{[1, 2, 3].map(stepTile)}</View>
            {!set.length && usedLevel ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, flexWrap: 'wrap' }}>
                <Button title={`Voltar ao nível ${usedLevel}`} kind="ghost" onPress={() => updateProfile({ mathLevel: usedLevel })} />
                {/* 4º exercício do dia no plano gratuito: leva à tela de assinatura */}
                <Button title="Começar" icon="lock" onPress={() => openPaywall('limit')} accessibilityHint="Exige o plano Premium" />
              </View>
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, flexWrap: 'wrap' }}>
                <T v="heading" role="status">{summary.get(level)?.correct ?? 0} de 3 acertos</T>
                <Button
                  title={done === 3 ? 'Ver como resolver' : done ? 'Continuar' : 'Começar'}
                  iconRight="arrow_forward"
                  onPress={() => router.push({ pathname: '/challenge', params: { date, level: String(level) } })}
                />
              </View>
            )}
          </Card>
          </Appear>

          <Appear order={3}>
          <Section label="Seu dia por dificuldade">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {levels.map((l) => {
                const s = summary.get(l.id);
                return (
                  <View key={l.id} accessibilityLabel={`Nível ${l.id}: ${s ? `${s.correct} de 3 acertos, ${s.done} de 3 feitos` : 'não feito'}`}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999,
                      borderWidth: 1, borderColor: s ? colorOf(l.id) : colors.border, backgroundColor: s ? colors.surface : 'transparent' }}>
                    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colorOf(l.id), opacity: s ? 1 : 0.35 }} />
                    <T v="small" color={s ? colors.text : colors.muted} style={{ fontWeight: '700' }}>N{l.id} {s ? `${s.correct}/3` : '—'}</T>
                  </View>
                );
              })}
            </View>
          </Section>
          </Appear>

          {isToday ? (
            <Appear order={4}>
            <Card tone="reflection">
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                <Icon name="format_quote" size={20} color={colors.reflection} />
                <T v="label" color={colors.reflection}>Reflexão do dia</T>
              </View>
              {t.dailyReflection && t.reflection ? (
                <>
                  <T v="title" style={{ fontSize: 22, lineHeight: 30 }}>{t.reflection.title}</T>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, flexWrap: 'wrap' }}>
                    <T v="small">{t.reflection.author ?? 'Elaboração do app'} · {t.reflection.area}{t.dailyReflection.status === 'completed' ? ' · concluída ✓' : ''}</T>
                    <Button tone="reflection" kind={t.dailyReflection.status === 'completed' ? 'secondary' : 'primary'} iconRight="arrow_forward"
                      title={t.dailyReflection.status === 'completed' ? 'Ler de novo' : 'Ler e refletir'}
                      onPress={() => router.push({ pathname: '/reflection/[id]', params: { id: t.reflection!.id, daily: t.dailyReflection!.id } })} />
                  </View>
                </>
              ) : (
                <Notice>Nenhuma reflexão aprovada disponível agora.</Notice>
              )}
            </Card>
            </Appear>
          ) : null}

          <Appear order={5}>
            <ProgressPanel today={t.date} challenges={t.challenges} onPickDate={(d) => setPicked(d === t.date ? null : d)} />
          </Appear>
        </View>
      </View>
    </Screen>
  );
}

/** Moldura do nível escolhido, atrás dos itens: desliza até o novo nível em 250 ms. Decorativa. */
function LevelMarker({ rect, color, background }: { rect: LayoutRectangle; color: string; background: string }) {
  const allowed = useMotionAllowed();
  const x = useSharedValue(rect.x);
  const y = useSharedValue(rect.y);
  useEffect(() => {
    const to = (v: number) => (allowed ? withTiming(v, { duration: motion.base, easing: EASE_ENTER }) : v);
    x.value = to(rect.x);
    y.value = to(rect.y);
  }, [rect.x, rect.y, allowed, x, y]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }] }));
  return (
    <Animated.View aria-hidden
      style={[{ position: 'absolute', pointerEvents: 'none', left: 0, top: 0, width: rect.width, height: rect.height, borderRadius: radius.md, borderWidth: 1.5, borderColor: color, backgroundColor: background }, style]} />
  );
}
