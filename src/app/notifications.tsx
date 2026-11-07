import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { addDays, localDateIn, parseHHMM } from '@/domain/dates.ts';
import type { NotificationPrefs } from '@/domain/types.ts';
import { getPermission, platformNote, requestPermission, type PermissionState } from '@/services/notification-client';
import { useApp } from '@/state/app-context.tsx';
import { Button, Card, Chip, ErrorState, Field, Loading, Notice, Screen, SwitchRow, T, friendlyError, useAsync } from '@/ui/kit.tsx';
import { READING_WIDTH, space } from '@/ui/theme.ts';

const PERMISSION_TEXT: Record<PermissionState, string> = {
  granted: 'Permitidas neste dispositivo.',
  undetermined: 'Ainda não autorizadas neste dispositivo.',
  denied: 'Bloqueadas. Para receber avisos, libere as notificações nas configurações do sistema/navegador.',
  unsupported: 'Este navegador não suporta notificações push.',
};

const validTime = (t: string) => {
  try {
    parseHHMM(t);
    return true;
  } catch {
    return false;
  }
};

export default function NotificationsScreen() {
  const { repo, profile, bump, colors } = useApp();
  const data = useAsync(async () => ({ prefs: await repo!.getNotificationPrefs(), log: await repo!.listNotificationLog() }), [repo]);
  const [draft, setDraft] = useState<NotificationPrefs | null>(null); // edições ainda não salvas
  const prefs = draft ?? data.data?.prefs ?? null;
  const [permission, setPermission] = useState<PermissionState>('undetermined');
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string }>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getPermission().then(setPermission).catch(() => setPermission('unsupported'));
  }, []);

  if (data.loading || !prefs) return data.error ? <ErrorState message={data.error} onRetry={data.reload} /> : <Loading />;
  const set = (patch: Partial<NotificationPrefs>) => setDraft({ ...prefs, ...patch });
  const today = localDateIn(profile!.timezone);
  const snoozed = prefs.snoozedUntil && prefs.snoozedUntil >= today;

  async function save() {
    const times = [prefs!.mathAt, prefs!.reflectionAt, ...prefs!.reminderTimes];
    if (!times.every(validTime)) return setMsg({ tone: 'danger', text: 'Use horários no formato HH:MM, por exemplo 08:30.' });
    setBusy(true);
    try {
      await repo!.setNotificationPrefs(prefs!);
      bump(); // reagenda lembretes locais
      setMsg({ tone: 'success', text: 'Preferências salvas.' });
    } catch (e) {
      setMsg({ tone: 'danger', text: friendlyError((e as Error).message) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen width={READING_WIDTH}>
      <Card>
        <T v="heading">Permissão</T>
        <T role="status">{PERMISSION_TEXT[permission]}</T>
        <T v="small">{platformNote}</T>
        {permission === 'undetermined' ? (
          <Button title="Ativar notificações neste dispositivo" onPress={async () => {
            try {
              setPermission(await requestPermission(repo!));
              bump();
            } catch (e) {
              setMsg({ tone: 'danger', text: (e as Error).message });
            }
          }} />
        ) : null}
        <T v="small">Sem notificações, o app funciona normalmente: as atividades ficam esperando na tela Hoje.</T>
      </Card>

      <Card>
        <SwitchRow label="Receber notificações" value={prefs.enabled} onChange={(v) => set({ enabled: v })} />
        <SwitchRow label="Desafio de matemática" value={prefs.mathEnabled} onChange={(v) => set({ mathEnabled: v })} />
        <Field label="Horário do aviso de matemática" value={prefs.mathAt} onChangeText={(v) => set({ mathAt: v })} maxLength={5} placeholder="08:00" keyboardType="numbers-and-punctuation" />
        <SwitchRow label="Reflexão do dia" value={prefs.reflectionEnabled} onChange={(v) => set({ reflectionEnabled: v })} />
        <Field label="Horário do aviso da reflexão" hint="Se os dois horários estiverem a até 30 minutos, você recebe um aviso só." value={prefs.reflectionAt} onChangeText={(v) => set({ reflectionAt: v })} maxLength={5} placeholder="08:00" keyboardType="numbers-and-punctuation" />
        <T v="heading">Lembretes (até 2, só se algo estiver pendente)</T>
        {[0, 1].map((i) => (
          <Field key={i} label={`Lembrete ${i + 1}`} hint="Deixe vazio para desativar." value={prefs.reminderTimes[i] ?? ''} maxLength={5} keyboardType="numbers-and-punctuation"
            onChangeText={(v) => {
              const r = [...prefs.reminderTimes];
              r[i] = v;
              set({ reminderTimes: r.filter((x, j) => x || j < i).filter(Boolean) });
            }} />
        ))}
        <SwitchRow label="Notificar aos fins de semana" value={prefs.weekends} onChange={(v) => set({ weekends: v })} />
        <T v="heading">Silenciar temporariamente</T>
        <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
          <Chip label="Não silenciar" selected={!snoozed} onPress={() => set({ snoozedUntil: undefined })} />
          {[[0, 'Hoje'], [2, '3 dias'], [6, '1 semana']].map(([n, label]) => (
            <Chip key={label} label={label as string} selected={prefs.snoozedUntil === addDays(today, n as number)} onPress={() => set({ snoozedUntil: addDays(today, n as number) })} />
          ))}
        </View>
        {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
        <Button title="Salvar preferências" onPress={save} busy={busy} />
      </Card>

      {repo!.mode === 'supabase' ? (
        <Card>
          <T v="heading">Central de notificações</T>
          {!data.data!.log.length ? <T v="small">Nenhuma notificação enviada ainda.</T> : null}
          {data.data!.log.map((n, i) => (
            <T key={i} v="small" color={n.status === 'failed' ? colors.danger : colors.muted}>
              {n.localDate} · {n.title ?? n.slot} · {{ sent: 'enviada', failed: 'falhou', sending: 'enviando', no_device: 'sem dispositivo' }[n.status] ?? n.status}
            </T>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}
