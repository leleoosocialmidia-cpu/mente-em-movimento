import { router } from 'expo-router';

import { PremiumRequiredError } from '../services/daily-service.ts';

/** Leva à tela de assinatura. */
export function openPaywall(reason: 'limit' | 'past' | 'favorites') {
  router.push({ pathname: '/premium', params: { reason } });
}

/** Se o erro for "precisa de Premium", abre a tela de assinatura e devolve true. */
export function handlePremiumError(e: unknown): boolean {
  if (!(e instanceof PremiumRequiredError)) return false;
  openPaywall(e.reason);
  return true;
}
