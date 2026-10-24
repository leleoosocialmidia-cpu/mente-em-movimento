import { daysBetween } from './dates.ts';
import type { AttemptRecord, LocalDate, MathTopic } from './types.ts';

export interface TopicMastery {
  topicId: string;
  attempts: number;
  score: number; // 0..1, ponderado pela recência
  lastDate?: LocalDate;
}

const WINDOW = 8;
const DECAY = 0.8;

/** Domínio por tópico: considera recência, dificuldade, uso de dicas e consistência (janela de tentativas). */
export function topicMastery(attempts: AttemptRecord[], topicId: string): TopicMastery {
  const list = attempts
    .filter((a) => a.topicId === topicId)
    .sort((a, b) => (a.localDate < b.localDate ? 1 : -1))
    .slice(0, WINDOW);
  if (!list.length) return { topicId, attempts: 0, score: 0 };
  let num = 0;
  let den = 0;
  list.forEach((a, i) => {
    const w = DECAY ** i * (a.isPractice ? 0.5 : 1);
    const credit = a.correct ? Math.min(1, 0.6 + 0.1 * a.difficulty) * (a.hintsUsed ? 0.7 : 1) : 0;
    num += w * credit;
    den += w;
  });
  return { topicId, attempts: list.length, score: num / den, lastDate: list[0].localDate };
}

export const isMastered = (m: TopicMastery) => m.attempts >= 3 && m.score >= 0.75;
export const needsReview = (m: TopicMastery) => m.attempts >= 2 && m.score < 0.5;

export interface Recommendation {
  topicId: string;
  reason: 'review' | 'practice' | 'advance';
  targetDifficulty: number;
  suggestLevel?: number;
}

const REVIEW_SPACING_DAYS = 3;

/**
 * Próximo tópico do usuário. Ordem: revisão espaçada de tópicos fracos já vistos →
 * primeiro tópico não dominado do nível atual → avanço para o próximo nível.
 */
export function recommend(
  topics: MathTopic[],
  currentLevel: number,
  attempts: AttemptRecord[],
  today: LocalDate,
): Recommendation | null {
  const byLevel = (lvl: number) => topics.filter((t) => t.levelId === lvl);
  const target = (m: TopicMastery) => Math.max(1, Math.min(5, 1 + Math.round(m.score * 4)));

  for (const t of topics.filter((t) => t.levelId <= currentLevel)) {
    const m = topicMastery(attempts, t.id);
    if (needsReview(m) && m.lastDate && daysBetween(m.lastDate, today) >= REVIEW_SPACING_DAYS) {
      return { topicId: t.id, reason: 'review', targetDifficulty: Math.max(1, target(m) - 1) };
    }
  }
  for (const t of byLevel(currentLevel)) {
    const m = topicMastery(attempts, t.id);
    if (!isMastered(m)) return { topicId: t.id, reason: 'practice', targetDifficulty: target(m) };
  }
  const levels = [...new Set(topics.map((t) => t.levelId))].sort((a, b) => a - b);
  const next = levels.find((l) => l > currentLevel);
  if (next !== undefined) {
    return { topicId: byLevel(next)[0].id, reason: 'advance', targetDifficulty: 1, suggestLevel: next };
  }
  const all = byLevel(currentLevel);
  if (!all.length) return null;
  // Último nível dominado: revisa o tópico com menor domínio.
  const weakest = all
    .map((t) => topicMastery(attempts, t.id))
    .sort((a, b) => a.score - b.score)[0];
  return { topicId: weakest.topicId, reason: 'review', targetDifficulty: target(weakest) };
}

/**
 * Avaliação diagnóstica: uma questão por nível, em ordem. Recomenda o primeiro nível com erro
 * (o usuário começa onde há lacuna). Acertando tudo, recomenda o último nível.
 */
export function diagnosticLevel(results: { levelId: number; correct: boolean }[]): number {
  const sorted = [...results].sort((a, b) => a.levelId - b.levelId);
  const firstMiss = sorted.find((r) => !r.correct);
  if (firstMiss) return firstMiss.levelId;
  return sorted.length ? sorted[sorted.length - 1].levelId : 1;
}
