// Evolução (antes na aba Progresso), exibida na tela inicial.
import { View } from 'react-native';

import { addDays } from '../domain/dates.ts';
import { recommend } from '../domain/progression.ts';
import type { DailyChallenge } from '../data/types.ts';
import { computeStats } from '../services/stats.ts';
import { useApp } from '../state/app-context.tsx';
import { Icon, type IconName } from './icon.tsx';
import { Card, T, Tap, useAsync } from './kit.tsx';
import { levelColors, radius, space } from './theme.ts';

const days = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`;

function Stat({ icon, label, value }: { icon: IconName; label: string; value: string | number }) {
  const { colors } = useApp();
  return (
    <View style={{ flexGrow: 1, flexBasis: 150, gap: space.xs, padding: space.md, borderRadius: radius.md, backgroundColor: colors.surfaceAlt }}>
      <Icon name={icon} size={18} color={colors.math} />
      <T v="title" style={{ fontSize: 22, lineHeight: 28 }}>{value}</T>
      <T v="small" style={{ fontSize: 12 }}>{label}</T>
    </View>
  );
}

function Bar({ value, color, track, label }: { value: number; color: string; track: string; label: string }) {
  return (
    <View role="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
      style={{ height: 8, backgroundColor: track, borderRadius: radius.sm, overflow: 'hidden' }}>
      <View style={{ width: `${Math.round(value * 100)}%`, height: '100%', backgroundColor: color }} />
    </View>
  );
}

export function ProgressPanel({ today, challenges, onPickDate }: { today: string; challenges: DailyChallenge[]; onPickDate(d: string): void }) {
  const { repo, profile, colors, scheme, version } = useApp();
  const data = useAsync(async () => {
    const [content, attempts, reflections, notes, favorites] = await Promise.all([
      repo!.getContent(), repo!.listAttempts(), repo!.listDailyReflections(), repo!.listNotes(), repo!.listFavorites(),
    ]);
    const stats = computeStats({ today, topics: content.topics, attempts, challenges, reflections, notes: notes.length, favorites: favorites.length });
    const rec = recommend(content.topics, profile!.mathLevel, attempts.filter((a) => a.kind !== 'diagnostic'), today);
    return { stats, rec, content };
  }, [repo, profile, version, challenges, today]);
  if (!data.data) return null;
  const { stats: s, rec, content } = data.data;
  const recTopic = rec && content.topics.find((t) => t.id === rec.topicId);

  // Nível mais alto concluído em cada dia → cor da célula do calendário.
  const maxLevel = new Map<string, number>();
  for (const c of challenges) if (c.status === 'completed') maxLevel.set(c.localDate, Math.max(maxLevel.get(c.localDate) ?? 0, c.level));
  const cal = Array.from({ length: 35 }, (_, i) => addDays(today, i - 34));

  return (
    <Card>
      <T v="title" style={{ fontSize: 22 }}>Sua evolução</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        <Stat icon="function" label="Exercícios feitos" value={s.math.completed} />
        <Stat icon="check_circle" label="Acertos" value={s.math.completed ? `${Math.round((s.math.correct / s.math.completed) * 100)}%` : '—'} />
        <Stat icon="psychology" label="Reflexões concluídas" value={s.reflections.completed} />
        <Stat icon="local_fire_department" label="Sequência atual" value={days(s.streak.current)} />
        <Stat icon="today" label="Últimos 7 dias" value={days(s.last7)} />
        <Stat icon="trending_up" label="Maior sequência" value={days(s.streak.longest)} />
      </View>

      <T v="label">Últimas 5 semanas · toque num dia para abri-lo</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', maxWidth: 7 * 48 }}>
        {cal.map((d) => {
          const lvl = maxLevel.get(d);
          return (
            // 7 colunas: abaixo de 390 px a célula fica mais estreita que 44, mantendo os 44 de altura.
            <Tap key={d} role="button" onPress={() => onPickDate(d)}
              accessibilityLabel={`${d}${lvl ? `, nível ${lvl} concluído` : ', sem exercícios'}`}
              style={{ width: `${100 / 7}%`, minWidth: 0, padding: 2 }}>
              <View style={{ flex: 1, borderRadius: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: lvl ? levelColors[scheme][lvl - 1] : colors.surfaceAlt }}>
                <T style={{ fontSize: 11, lineHeight: 16 }} color={lvl ? (scheme === 'dark' ? colors.bg : '#FFFFFF') : colors.muted}>{Number(d.slice(8))}</T>
              </View>
            </Tap>
          );
        })}
      </View>

      {recTopic ? (
        <T v="small">
          Próximo foco: {recTopic.name}
          {rec!.reason === 'review' ? ' (revisão de um tópico com mais erros)' : rec!.reason === 'advance' ? ` — você domina seu nível; experimente o nível ${rec!.suggestLevel}` : ''}.
        </T>
      ) : null}
      {s.byTopic.map((t) => (
        <View key={t.topicId} style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.sm }}>
            <T v="small" color={colors.text} style={{ flexShrink: 1 }}>{t.name}{t.mastered ? ' · dominado' : ''}</T>
            <T v="small">{Math.round(t.accuracy * 100)}% de {t.attempts}</T>
          </View>
          <Bar value={t.accuracy} color={colors.math} track={colors.mathSoft} label={`${t.name}: ${Math.round(t.accuracy * 100)}% de acertos`} />
        </View>
      ))}
      {s.milestones.length ? s.milestones.map((m) => <T key={m} v="small">✓ {m}</T>) : null}
    </Card>
  );
}
