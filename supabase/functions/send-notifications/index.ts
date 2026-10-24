// Envia avisos e lembretes devidos. Chamada a cada 15 min pelo pg_cron (ver supabase/cron.sql.example).
// Garantias: o slot é reivindicado no banco (unique user+data+slot) ANTES do envio, então execuções
// repetidas ou concorrentes nunca duplicam; atividade concluída não gera lembrete (regra do domínio).
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3';

import { dueNotifications, planNotifications, type Slot } from '../_shared/domain/notifications.ts';
import type { NotificationPrefs } from '../_shared/domain/types.ts';

type Token = { platform: 'ios' | 'android' | 'web'; token: string; keys: { p256dh: string; auth: string } | null };
type Row = {
  user_id: string; local_date: string; local_minutes: number; is_weekend: boolean; prefs: NotificationPrefs;
  math_done: boolean; reflection_done: boolean; sent_slots: Slot[]; tokens: Token[];
};

const env = (k: string) => Deno.env.get(k) ?? '';
const vapidReady = Boolean(env('VAPID_PUBLIC_KEY') && env('VAPID_PRIVATE_KEY'));
if (vapidReady) webpush.setVapidDetails(env('VAPID_SUBJECT') || 'mailto:admin@exemplo.test', env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'));

async function deliver(t: Token, msg: { title: string; body: string; tag: string }): Promise<'ok' | 'gone' | string> {
  if (t.platform === 'web') {
    if (!vapidReady || !t.keys) return 'Web Push não configurado (VAPID)';
    try {
      await webpush.sendNotification({ endpoint: t.token, keys: t.keys }, JSON.stringify({ ...msg, url: '/' }), { TTL: 3 * 3600 });
      return 'ok';
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      return status === 404 || status === 410 ? 'gone' : `web push ${status ?? ''}`.trim();
    }
  }
  const res = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(env('EXPO_ACCESS_TOKEN') ? { Authorization: `Bearer ${env('EXPO_ACCESS_TOKEN')}` } : {}) },
    body: JSON.stringify({ to: t.token, title: msg.title, body: msg.body, data: { url: '/' }, channelId: 'daily' }),
  });
  const json = await res.json().catch(() => ({}));
  const ticket = json?.data;
  if (ticket?.status === 'ok') return 'ok';
  if (ticket?.details?.error === 'DeviceNotRegistered') return 'gone';
  return `expo ${ticket?.details?.error ?? res.status}`;
}

Deno.serve(async (req) => {
  // Protegida por segredo próprio (a função é configurada sem verificação de JWT).
  if (!env('CRON_SECRET') || req.headers.get('x-cron-secret') !== env('CRON_SECRET')) {
    return new Response('forbidden', { status: 403 });
  }
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const { data, error } = await db.rpc('notification_batch');
  if (error) return Response.json({ error: error.message }, { status: 500 });

  const stats = { users: 0, due: 0, sent: 0, failed: 0, skipped: 0 };
  for (const u of data as Row[]) {
    stats.users++;
    const plan = planNotifications(u.prefs, { mathDone: u.math_done, reflectionDone: u.reflection_done }, u.local_date, u.is_weekend);
    for (const n of dueNotifications(plan, u.local_minutes, new Set(u.sent_slots))) {
      stats.due++;
      // Reivindica o slot: se outra execução já reivindicou, o insert não retorna linha e pulamos.
      const { data: claimed } = await db
        .from('notification_log')
        .upsert({ user_id: u.user_id, local_date: u.local_date, slot: n.slot, title: n.title, body: n.body }, { onConflict: 'user_id,local_date,slot', ignoreDuplicates: true })
        .select('id');
      if (!claimed?.length) {
        stats.skipped++;
        continue;
      }
      const results = await Promise.all(u.tokens.map((t) => deliver(t, { title: n.title, body: n.body, tag: n.slot })));
      const gone = u.tokens.filter((_, i) => results[i] === 'gone').map((t) => t.token);
      if (gone.length) await db.from('push_tokens').delete().eq('user_id', u.user_id).in('token', gone);
      const ok = results.includes('ok');
      const err = results.filter((r) => r !== 'ok' && r !== 'gone').join('; ') || null;
      await db.from('notification_log').update({ status: ok ? 'sent' : err ? 'failed' : 'no_device', error: ok ? null : err })
        .eq('id', claimed[0].id);
      ok ? stats.sent++ : stats.failed++;
    }
  }
  // Retenção: registros de envio são mantidos por 90 dias.
  await db.from('notification_log').delete().lt('created_at', new Date(Date.now() - 90 * 86_400_000).toISOString());
  return Response.json(stats); // apenas contagens, sem dados pessoais
});
