import { topicMastery } from './progression.ts';
import type { AttemptRecord, LocalDate, MathQuestion, MathTopic, Reflection } from './types.ts';

/** FNV-1a 32 bits: escolha determinística por (usuário, dia), estável entre recarregamentos e dispositivos. */
export function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}


type QuestionLike = Pick<MathQuestion, 'id' | 'topicId' | 'difficulty' | 'status'>;

export const SET_SIZE = 3;

/**
 * Escolhe as 3 questões de um nível para uma data. Nunca repete uma questão já vista (respondida
 * ou atribuída em outro conjunto) enquanto houver inéditas; dentro disso, prefere tópicos
 * diferentes e de menor domínio, com desempate determinístico por (usuário, data, nível).
 * Sem inéditas suficientes, completa com as vistas há mais tempo — `fresh` diz se isso aconteceu,
 * para quem chama ampliar o banco antes (ver moreVariants).
 */
export function pickDailySet<Q extends QuestionLike>(params: {
  questions: Q[];
  topics: MathTopic[];
  attempts: AttemptRecord[];
  /** Questões já atribuídas a outros conjuntos (contam como vistas). */
  seen?: { questionId: string; localDate: LocalDate }[];
  level: number;
  userId: string;
  date: LocalDate;
}): Q[] & { fresh: boolean } {
  const { questions, topics, attempts, level, userId, date } = params;
  const inLevel = new Set(topics.filter((t) => t.levelId === level).map((t) => t.id));
  const lastSeen = new Map<string, LocalDate>();
  for (const a of [...attempts, ...(params.seen ?? [])]) {
    const prev = lastSeen.get(a.questionId);
    if (!prev || prev < a.localDate) lastSeen.set(a.questionId, a.localDate);
  }
  const seenOn = (q: Q) => lastSeen.get(q.id) ?? ''; // '' (inédita) ordena antes de qualquer data
  const mastery = new Map([...inLevel].map((t) => [t, topicMastery(attempts, t).score]));
  const seed = `${userId}|${date}|${level}`;
  const ranked = questions
    .filter((q) => q.status === 'approved' && inLevel.has(q.topicId))
    .sort((a, b) => seenOn(a).localeCompare(seenOn(b)) || mastery.get(a.topicId)! - mastery.get(b.topicId)! || hash(seed + a.id) - hash(seed + b.id));
  // Passadas em ordem de prioridade: inédita + tópico novo → inédita → vista há mais tempo.
  const out: Q[] = [];
  const passes: ((q: Q) => boolean)[] = [
    (q) => !seenOn(q) && !out.some((x) => x.topicId === q.topicId),
    (q) => !seenOn(q),
    () => true,
  ];
  for (const ok of passes) for (const q of ranked) if (out.length < SET_SIZE && !out.includes(q) && ok(q)) out.push(q);
  return Object.assign(out, { fresh: out.length === SET_SIZE && out.every((q) => !seenOn(q)) });
}

/**
 * Reflexão do dia: somente aprovadas. Prioriza as nunca apresentadas ao usuário; se todas já
 * foram vistas, repete a apresentada há mais tempo. Nunca gera conteúdo novo na hora.
 */
export function pickDailyReflection<R extends Pick<Reflection, 'id' | 'status'>>(params: {
  reflections: R[];
  seen: { reflectionId: string; localDate: LocalDate }[];
  userId: string;
  date: LocalDate;
}): R | null {
  const approved = params.reflections
    .filter((r) => r.status === 'approved')
    .sort((a, b) => a.id.localeCompare(b.id));
  if (!approved.length) return null;
  const seenAt = new Map<string, LocalDate>();
  for (const s of params.seen) {
    const prev = seenAt.get(s.reflectionId);
    if (!prev || prev < s.localDate) seenAt.set(s.reflectionId, s.localDate);
  }
  const unseen = approved.filter((r) => !seenAt.has(r.id));
  if (unseen.length) return unseen[hash(`${params.userId}|${params.date}|reflection`) % unseen.length];
  return [...approved].sort((a, b) => (seenAt.get(a.id)! < seenAt.get(b.id)! ? -1 : 1))[0];
}
