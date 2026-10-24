// Android/iOS: notificações locais agendadas no aparelho (funcionam sem servidor e sem credenciais).
// Com EXPO_PUBLIC_PUSH_MODE=remote e uma conta, registra o token Expo e o servidor envia (ver docs).
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import type { Repository } from '../data/types.ts';
import { buildLocalSchedule, type DayStatus } from '../domain/notifications.ts';
import type { LocalDate, NotificationPrefs } from '../domain/types.ts';

export type PermissionState = 'granted' | 'denied' | 'undetermined' | 'unsupported';

const remote = process.env.EXPO_PUBLIC_PUSH_MODE === 'remote';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

export async function getPermission(): Promise<PermissionState> {
  const p = await Notifications.getPermissionsAsync();
  return p.granted ? 'granted' : p.canAskAgain ? 'undetermined' : 'denied';
}

export async function requestPermission(repo: Repository): Promise<PermissionState> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('daily', { name: 'Atividades diárias', importance: AndroidImportance.DEFAULT });
  }
  const p = await Notifications.requestPermissionsAsync();
  if (!p.granted) return p.canAskAgain ? 'undetermined' : 'denied';
  if (remote && repo.mode === 'supabase') {
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (projectId) {
      const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
      await repo.savePushToken({ platform: Platform.OS as 'ios' | 'android', token: data });
    }
  }
  return 'granted';
}

export const platformNote =
  'No celular, os lembretes são agendados no próprio aparelho e recalculados sempre que você abre o app ou conclui uma atividade.';

/** Reagenda as notificações locais. Sem permissão, não faz nada (o app funciona normalmente). */
export async function syncSchedule(p: { prefs: NotificationPrefs; today: LocalDate; status: DayStatus; timezone: string }) {
  if (remote || (await getPermission()) !== 'granted') return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const n of buildLocalSchedule(p.prefs, p.today, p.status, p.timezone, new Date())) {
    await Notifications.scheduleNotificationAsync({
      identifier: `${n.date}:${n.slot}`, // mesmo id = substitui, nunca duplica
      content: { title: n.title, body: n.body, data: { url: '/' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: n.at, channelId: 'daily' },
    });
  }
}
