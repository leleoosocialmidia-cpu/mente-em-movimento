import { addDays } from '../domain/dates.ts';
import { isMastered, topicMastery } from '../domain/progression.ts';
import { computeStreak } from '../domain/streaks.ts';
import type { AttemptRecord, LocalDate, MathTopic } from '../domain/types.ts';
import type { DailyChallenge, DailyReflection } from '../data/types.ts';

export interface Stats {
  math: { completed: number; correct: number; started: number; abandoned: number; practiceAttempts: number };
  reflections: { opened: number; completed: number; notes: number; favorites: number };
  streak: { current: number; longest: number; totalActiveDays: number };
  last7: number;
  last30: number;
  byTopic: { topicId: string; name: string; attempts: number; accuracy: number; mastered: boolean }[];
  milestones: string[];
  activeDates: LocalDate[];
}

/** Por nível, numa data: quantos dos 3 exercícios foram respondidos e quantos acertados. */
export function daySummary(challenges: DailyChallenge[], date: LocalDate) {
  const out = new Map<number, { done: number; correct: number }>();
  for (const c of challenges) {
    if (c.localDate !== date || c.status !== 'completed') continue;
    const s = out.get(c.level) ?? { done: 0, correct: 0 };
    s.done++;
    if (c.correct) s.correct++;
    out.set(c.level, s);
  }
  return out;
}

export type HistoryFilter = 'all' | 'errors' | 'pending';

/** Mantém só os conjuntos que combinam com o filtro e remove os dias que ficam sem nenhum. */
export function filterHistoryDays<D extends { sets: { done: number; correct: number }[] }>(days: D[], filter: HistoryFilter): D[] {
  if (filter === 'all') return days;
  return days
    .map((d) => ({ ...d, sets: d.sets.filter((s) => (filter === 'errors' ? s.done > s.correct : s.done < 3)) }))
    .filter((d) => d.sets.length > 0);
}

/**
 * Indicadores pessoais. "Concluído" exige resposta enviada (matemática) ou conclusão marcada
 * (reflexão); abrir a tela não conta. "Abandonado" = iniciado/atribuído em dia que já passou.
 */
export function computeStats(input: {
  today: LocalDate;
  topics: MathTopic[];
  attempts: (AttemptRecord & { kind: string })[];
  challenges: DailyChallenge[];
  reflections: DailyReflection[];
  notes: number;
  favorites: number;
}): Stats {
  const { today, topics, challenges, reflections } = input;
  const attempts = input.attempts.filter((a) => a.kind !== 'diagnostic');
  const done = challenges.filter((c) => c.status === 'completed');
  const reflDone = reflections.filter((r) => r.status === 'completed');
  const activeDates = [...new Set([...done.map((c) => c.localDate), ...reflDone.map((r) => r.localDate)])].sort();
  const within = (n: number) => activeDates.filter((d) => d > addDays(today, -n) && d <= today).length;

  const byTopic = topics
    .map((t) => {
      const ta = attempts.filter((a) => a.topicId === t.id);
      return {
        topicId: t.id,
        name: t.name,
        attempts: ta.length,
        accuracy: ta.length ? ta.filter((a) => a.correct).length / ta.length : 0,
        mastered: isMastered(topicMastery(attempts, t.id)),
      };
    })
    .filter((t) => t.attempts > 0);

  const streak = computeStreak(activeDates, today);
  const milestones: string[] = [];
  if (done.length >= 1) milestones.push('Primeiro desafio resolvido');
  if (done.length >= 10) milestones.push('10 desafios resolvidos');
  if (done.length >= 50) milestones.push('50 desafios resolvidos');
  if (byTopic.some((t) => t.mastered)) milestones.push('Primeiro tópico dominado');
  if (reflDone.length >= 7) milestones.push('7 reflexões concluídas');
  if (streak.longest >= 7) milestones.push('Uma semana de prática contínua');

  return {
    math: {
      completed: done.length,
      correct: done.filter((c) => c.correct).length,
      started: challenges.filter((c) => c.status !== 'assigned').length,
      // Aberto e não respondido em dia que já passou (ainda pode ser feito depois).
      abandoned: challenges.filter((c) => c.status === 'started' && c.localDate < today).length,
      practiceAttempts: attempts.filter((a) => a.isPractice).length,
    },
    reflections: {
      opened: reflections.filter((r) => r.status !== 'assigned').length,
      completed: reflDone.length,
      notes: input.notes,
      favorites: input.favorites,
    },
    streak,
    last7: within(7),
    last30: within(30),
    byTopic,
    milestones,
    activeDates,
  };
}
