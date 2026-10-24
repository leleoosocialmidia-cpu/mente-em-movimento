// Navegador: Web Push (service worker em public/sw.js). Exige conta, HTTPS (ou localhost) e a chave
// pública VAPID; o envio é feito pela Edge Function send-notifications. Safari no iPhone só recebe
// push quando o site é adicionado à Tela de Início (PWA).
import type { Repository } from '../data/types.ts';
import type { DayStatus } from '../domain/notifications.ts';
import type { LocalDate, NotificationPrefs } from '../domain/types.ts';

export type PermissionState = 'granted' | 'denied' | 'undetermined' | 'unsupported';

const VAPID = process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY;

const supported = () =>
  typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;

export async function getPermission(): Promise<PermissionState> {
  if (!supported()) return 'unsupported';
  return Notification.permission === 'default' ? 'undetermined' : Notification.permission;
}

function b64ToBytes(b64: string) {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

export async function requestPermission(repo: Repository): Promise<PermissionState> {
  if (!supported()) return 'unsupported';
  if (repo.mode !== 'supabase') throw new Error('No navegador, notificações exigem uma conta: o envio é feito pelo servidor.');
  if (!VAPID) throw new Error('Web Push não configurado nesta instalação (EXPO_PUBLIC_VAPID_PUBLIC_KEY ausente).');
  const result = await Notification.requestPermission();
  if (result !== 'granted') return result === 'denied' ? 'denied' : 'undetermined';
  const reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID) }));
  const json = sub.toJSON() as { endpoint: string; keys: Record<string, string> };
  await repo.savePushToken({ platform: 'web', token: json.endpoint, keys: json.keys });
  return 'granted';
}

export const platformNote =
  'No navegador, os avisos chegam por Web Push enviado pelo servidor, mesmo com a aba fechada (o navegador precisa estar aberto em segundo plano). No iPhone, adicione o site à Tela de Início primeiro.';

/** Na web o agendamento é do servidor; nada a fazer no cliente. */
export async function syncSchedule(_p: { prefs: NotificationPrefs; today: LocalDate; status: DayStatus; timezone: string }) {}
