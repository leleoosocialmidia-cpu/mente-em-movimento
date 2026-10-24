import { addDays, parseHHMM, zonedTime } from './dates.ts';
import type { LocalDate, NotificationPrefs } from './types.ts';

export type Slot = 'math_available' | 'reflection_available' | 'both_available' | 'reminder_1' | 'reminder_2';

export interface PlannedNotification {
  slot: Slot;
  atMinutes: number; // minutos desde a meia-noite local
  title: string;
  body: string;
}

export interface DayStatus {
  mathDone: boolean;
  reflectionDone: boolean;
}

export const DEFAULT_PREFS: NotificationPrefs = {
  enabled: true,
  mathEnabled: true,
  reflectionEnabled: true,
  mathAt: '08:00',
  reflectionAt: '08:00',
  reminderTimes: ['13:00', '19:30'],
  weekends: true,
};

const MERGE_WINDOW_MIN = 30;
/** Depois deste atraso, um envio perdido (ex.: tarefa agendada fora do ar) é descartado. */
export const STALE_AFTER_MIN = 180;

/**
 * Notificações do dia para um usuário. Regras:
 * - nada se desativado, silenciado até `date` ou fim de semana sem permissão;
 * - aviso de disponibilidade por categoria; se os dois horários estiverem a até 30 min, vira um só;
 * - até 2 lembretes, apenas se alguma categoria ativa estiver pendente, com texto conforme o pendente;
 * - nada para atividade já concluída.
 */
export function planNotifications(
  prefs: NotificationPrefs,
  status: DayStatus,
  date: LocalDate,
  isWeekend: boolean,
): PlannedNotification[] {
  if (!prefs.enabled) return [];
  if (prefs.snoozedUntil && prefs.snoozedUntil >= date) return [];
  if (isWeekend && !prefs.weekends) return [];

  const mathPending = prefs.mathEnabled && !status.mathDone;
  const reflPending = prefs.reflectionEnabled && !status.reflectionDone;
  const out: PlannedNotification[] = [];

  const mAt = parseHHMM(prefs.mathAt);
  const rAt = parseHHMM(prefs.reflectionAt);
  if (mathPending && reflPending && Math.abs(mAt - rAt) <= MERGE_WINDOW_MIN) {
    out.push({
      slot: 'both_available',
      atMinutes: Math.min(mAt, rAt),
      title: 'Seu dia de ideias começou',
      body: 'O desafio de matemática e a reflexão de hoje já estão disponíveis.',
    });
  } else {
    if (mathPending)
      out.push({
        slot: 'math_available',
        atMinutes: mAt,
        title: 'Desafio do dia disponível',
        body: 'Um novo problema de matemática espera por você — sem pressa.',
      });
    if (reflPending)
      out.push({
        slot: 'reflection_available',
        atMinutes: rAt,
        title: 'Reflexão do dia disponível',
        body: 'Uma nova ideia para pensar hoje.',
      });
  }

  if (mathPending || reflPending) {
    const body =
      mathPending && reflPending
        ? 'O desafio e a reflexão de hoje continuam à sua espera.'
        : mathPending
          ? 'O desafio de matemática de hoje continua à sua espera.'
          : 'A reflexão de hoje continua à sua espera.';
    const firstAvailable = Math.min(...out.map((n) => n.atMinutes), 24 * 60);
    prefs.reminderTimes.slice(0, 2).forEach((t, i) => {
      const at = parseHHMM(t);
      // Lembrete antes do aviso inicial não faz sentido.
      if (at > firstAvailable) {
        out.push({ slot: i === 0 ? 'reminder_1' : 'reminder_2', atMinutes: at, title: 'Lembrete', body });
      }
    });
  }
  return out.sort((a, b) => a.atMinutes - b.atMinutes);
}

/**
 * Agenda local (celular, sem servidor) para os próximos `days` dias. Hoje usa o status real;
 * dias futuros assumem pendente. Deve ser recalculada ao abrir o app e ao concluir atividades.
 */
export function buildLocalSchedule(
  prefs: NotificationPrefs, today: LocalDate, todayStatus: DayStatus, tz: string, now: Date, days = 7,
): { at: Date; slot: Slot; date: LocalDate; title: string; body: string }[] {
  const out: { at: Date; slot: Slot; date: LocalDate; title: string; body: string }[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(today, i);
    const dow = new Date(`${date}T12:00:00Z`).getUTCDay();
    const status = i === 0 ? todayStatus : { mathDone: false, reflectionDone: false };
    for (const n of planNotifications(prefs, status, date, dow === 0 || dow === 6)) {
      const at = zonedTime(date, n.atMinutes, tz);
      if (at > now) out.push({ at, slot: n.slot, date, title: n.title, body: n.body });
    }
  }
  return out;
}

/** O que deve ser enviado agora (execução da tarefa agendada). `sent` vem do log de envios. */
export function dueNotifications(
  plan: PlannedNotification[],
  nowMinutes: number,
  sent: ReadonlySet<Slot>,
): PlannedNotification[] {
  const due = plan.filter(
    (n) => !sent.has(n.slot) && n.atMinutes <= nowMinutes && nowMinutes - n.atMinutes < STALE_AFTER_MIN,
  );
  // Se a tarefa atrasou e dois lembretes venceram juntos, envia só o mais recente.
  const reminders = due.filter((n) => n.slot.startsWith('reminder'));
  return reminders.length > 1 ? due.filter((n) => n !== reminders[0]) : due;
}
