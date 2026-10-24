import { useEffect } from 'react';

import { localDateIn } from '../domain/dates.ts';
import { useApp } from '../state/app-context.tsx';
import { syncSchedule } from './notification-client';

/** Recalcula lembretes locais quando os dados mudam (ex.: atividade concluída → lembrete cancelado). */
export function NotificationSync() {
  const { repo, profile, version } = useApp();
  useEffect(() => {
    if (!repo || !profile) return;
    (async () => {
      const today = localDateIn(profile.timezone);
      const [prefs, challenges, reflections] = await Promise.all([repo.getNotificationPrefs(), repo.listDailyChallenges(), repo.listDailyReflections()]);
      await syncSchedule({
        prefs,
        today,
        timezone: profile.timezone,
        status: {
          mathDone: challenges.filter((c) => c.localDate === today && c.status === 'completed').length >= 3,
          reflectionDone: reflections.some((r) => r.localDate === today && r.status === 'completed'),
        },
      });
    })().catch(() => undefined); // falha aqui nunca deve afetar o uso do app
  }, [repo, profile, version]);
  return null;
}
