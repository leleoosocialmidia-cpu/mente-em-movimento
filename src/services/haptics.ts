// Vibração leve só nos momentos-chave: acerto, erro, troca de nível e conclusão. Nunca em cada tecla.
// Na web é no-op. Use pelo `useHaptics()` (ui/motion.tsx), que também respeita "Reduzir animações".
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { getSoundPrefs } from './sound.ts';

export type HapticKind = 'tap' | 'ok' | 'bad' | 'done';

const PLAY: Record<HapticKind, () => Promise<void>> = {
  tap: () => Haptics.selectionAsync(),
  ok: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  bad: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
  done: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
};

/** Nunca lança erro: vibração é complemento e não pode quebrar o fluxo. */
export function vibrate(kind: HapticKind) {
  if (Platform.OS === 'web' || !getSoundPrefs().haptics) return;
  try {
    PLAY[kind]().catch(() => undefined);
  } catch {
    /* aparelho sem motor de vibração */
  }
}
