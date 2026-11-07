import type { LocalDate } from './types.ts';

/** Exercícios de dias anteriores por dia no plano gratuito. Cada um gasta 1, então também são no máximo 3 dias diferentes. */
export const PAST_EXERCISE_LIMIT = 3;

export interface PastUnlock {
  usedOn: LocalDate; // dia local em que o saldo foi gasto
  challengeId: string;
}

export type PastAccess = 'open' | 'unlocked' | 'spend' | 'exhausted';

/** O dia do saldo nunca volta: trocar o fuso do perfil para trás não devolve o saldo já gasto. */
export function pastQuotaDay(today: LocalDate, unlocks: PastUnlock[]): LocalDate {
  return unlocks.reduce((day, u) => (u.usedOn > day ? u.usedOn : day), today);
}

/** Ids liberados no dia do saldo atual; os de dias passados não acumulam. */
export function unlockedToday(today: LocalDate, unlocks: PastUnlock[]): string[] {
  const day = pastQuotaDay(today, unlocks);
  return unlocks.filter((u) => u.usedOn === day).map((u) => u.challengeId);
}

export function pastAccess(params: {
  unlimited: boolean; // Premium ou admin
  today: LocalDate;
  challenge: { id: string; localDate: LocalDate; status: string };
  unlocks: PastUnlock[];
}): PastAccess {
  const { unlimited, today, challenge, unlocks } = params;
  if (unlimited || challenge.localDate >= today || challenge.status === 'completed') return 'open';
  const used = unlockedToday(today, unlocks);
  if (used.includes(challenge.id)) return 'unlocked';
  return used.length < PAST_EXERCISE_LIMIT ? 'spend' : 'exhausted';
}
