import type { SupabaseClient } from '@supabase/supabase-js';

import type { NotificationPrefs } from '../domain/types.ts';
import { NetworkError, PremiumRequiredError } from '../services/daily-service.ts';
import type {
  AttemptInput, AttemptResult, Content, DailyChallenge, DailyReflection, Note, PastQuota, Profile, Repository, SetReviewItem,
} from './types.ts';

type Row = Record<string, any>;

function unwrap<T>(res: { data: T; error: { message: string; code?: string; hint?: string } | null }): T {
  if (res.error) {
    if (!res.error.code && /fetch|network|timeout/i.test(res.error.message)) throw new NetworkError(res.error.message);
    if (res.error.hint === 'premium_required') throw new PremiumRequiredError(/Favoritar/.test(res.error.message) ? 'favorites' : /dias anteriores/.test(res.error.message) ? 'past' : 'limit');
    throw new Error(res.error.message);
  }
  return res.data;
}

/** Mesma regra de user_today no servidor. */
export const exerciseTimezone = (p: Row, now = Date.now()): string =>
  p.previous_timezone && now - Date.parse(p.timezone_changed_at) < 86_400_000 ? p.previous_timezone : p.timezone;

const toProfile = (p: Row, isAdmin: boolean): Omit<Profile, 'plan'> => ({
  id: p.id, displayName: p.display_name, timezone: p.timezone, exerciseTimezone: exerciseTimezone(p), locale: p.locale, createdAt: p.created_at,
  mathLevel: p.math_level, onboarded: p.onboarded, theme: p.theme, fontScale: Number(p.font_scale),
  reduceMotion: p.reduce_motion, weeklyGoal: p.weekly_goal, isAdmin,
});
const toChallenge = (c: Row): DailyChallenge => ({
  id: c.id, localDate: c.local_date, level: c.level, position: c.position, questionId: c.question_id, status: c.status,
  correct: c.correct, completedAt: c.completed_at,
});
const toDailyReflection = (r: Row): DailyReflection => ({
  id: r.id, localDate: r.local_date, reflectionId: r.reflection_id, status: r.status, completedAt: r.completed_at,
});

/** Repositório real. Escritas sensíveis passam por RPCs validadas no banco; o resto é protegido por RLS. */
export class SupabaseRepository implements Repository {
  readonly mode = 'supabase' as const;
  private content?: Promise<Content>;

  constructor(private db: SupabaseClient, private userId: string) {}

  async getProfile() {
    const [p, admin, premium] = await Promise.all([
      this.db.from('profiles').select('*').eq('id', this.userId).single(),
      this.db.rpc('is_admin'),
      this.db.rpc('is_premium'),
    ]);
    return { ...toProfile(unwrap(p), Boolean(unwrap(admin))), plan: unwrap(premium) ? ('premium' as const) : ('free' as const) };
  }

  async updateProfile(patch: Partial<Profile>) {
    const map: Record<string, string> = {
      displayName: 'display_name', timezone: 'timezone', locale: 'locale', mathLevel: 'math_level',
      onboarded: 'onboarded', theme: 'theme', fontScale: 'font_scale', reduceMotion: 'reduce_motion', weeklyGoal: 'weekly_goal',
    };
    const row: Row = {};
    for (const [k, v] of Object.entries(patch)) if (map[k]) row[map[k]] = v;
    unwrap(await this.db.from('profiles').update(row).eq('id', this.userId));
    return this.getProfile();
  }

  getContent(fresh = false): Promise<Content> {
    // Conteúdo publicado muda pouco: uma chamada por sessão do app (refeita se falhar).
    if (fresh || !this.content) {
      const p = Promise.resolve(this.db.rpc('get_content')).then((r) => unwrap(r) as Content);
      p.catch(() => (this.content = undefined));
      this.content = p;
    }
    return this.content;
  }

  async listAttempts() {
    const rows = unwrap(await this.db.from('attempts').select('*, questions(topic_id, difficulty)').order('created_at')) as Row[];
    return rows.map((a) => ({
      questionId: a.question_id, topicId: a.questions.topic_id, difficulty: a.questions.difficulty, correct: a.correct,
      hintsUsed: a.hints_used, localDate: a.local_date, isPractice: a.is_practice, kind: a.kind,
    }));
  }

  async listDailyChallenges() {
    return (unwrap(await this.db.from('daily_challenges').select('*').order('local_date')) as Row[]).map(toChallenge);
  }

  async listDailyReflections() {
    return (unwrap(await this.db.from('daily_reflections').select('*').order('local_date')) as Row[]).map(toDailyReflection);
  }

  async claimDailySet(localDate: string, level: number, questionIds: string[]) {
    // O servidor valida: data não futura, 3 questões aprovadas e distintas do nível.
    const rows = unwrap(await this.db.rpc('claim_daily_set', { p_local_date: localDate, p_level: level, p_question_ids: questionIds })) as Row[];
    return rows.map(toChallenge);
  }

  async markChallengeStarted(id: string) {
    unwrap(await this.db.rpc('mark_challenge_started', { p_id: id }));
  }

  async getPastQuota() {
    return unwrap(await this.db.rpc('get_past_quota')) as PastQuota;
  }

  async unlockPastExercise(challengeId: string) {
    return unwrap(await this.db.rpc('unlock_past_exercise', { p_daily_id: challengeId })) as PastQuota;
  }

  async submitAttempt(input: AttemptInput) {
    return unwrap(
      await this.db.rpc('submit_attempt', {
        p_idempotency_key: input.idempotencyKey, p_question_id: input.questionId, p_answer: input.answer,
        p_hints_used: input.hintsUsed, p_kind: input.kind, p_daily_id: input.dailyId ?? null,
      }),
    ) as AttemptResult;
  }

  async getSetReview(localDate: string, level: number) {
    return unwrap(await this.db.rpc('get_set_review', { p_local_date: localDate, p_level: level })) as SetReviewItem[] | null;
  }

  async claimDailyReflection(_localDate: string, reflectionId: string) {
    return toDailyReflection(unwrap(await this.db.rpc('claim_daily_reflection', { p_reflection_id: reflectionId })));
  }

  async markReflection(id: string, status: 'opened' | 'completed') {
    unwrap(await this.db.rpc('mark_reflection', { p_id: id, p_status: status }));
  }

  async listFavorites() {
    return (unwrap(await this.db.from('favorites').select('reflection_id')) as Row[]).map((f) => f.reflection_id as string);
  }

  async setFavorite(reflectionId: string, on: boolean) {
    if (on) {
      const res = await this.db.from('favorites').upsert({ user_id: this.userId, reflection_id: reflectionId });
      if (res.error?.code === '42501') throw new PremiumRequiredError('favorites'); // RLS: só Premium favorita
      unwrap(res);
    } else unwrap(await this.db.from('favorites').delete().eq('reflection_id', reflectionId));
  }

  async listNotes(): Promise<Note[]> {
    return (unwrap(await this.db.from('notes').select('*')) as Row[]).map((n) => ({
      reflectionId: n.reflection_id, text: n.text, updatedAt: n.updated_at, favorite: n.favorite,
    }));
  }

  async setNoteFavorite(reflectionId: string, on: boolean) {
    unwrap(await this.db.from('notes').update({ favorite: on }).eq('reflection_id', reflectionId));
  }

  async extendBank(level: number) {
    const { data, error } = await this.db.functions.invoke('extend-bank', { body: { level } });
    if (error) throw new NetworkError(`Não foi possível ampliar o banco agora: ${error.message}`);
    this.content = undefined; // recarrega o conteúdo com as novas questões
    return (data as { added: number }).added;
  }

  async saveNote(reflectionId: string, text: string) {
    if (!text.trim()) unwrap(await this.db.from('notes').delete().eq('reflection_id', reflectionId));
    else unwrap(await this.db.from('notes').upsert({ user_id: this.userId, reflection_id: reflectionId, text, updated_at: new Date().toISOString() }));
  }

  async getNotificationPrefs(): Promise<NotificationPrefs> {
    const n = unwrap(await this.db.from('notification_prefs').select('*').eq('user_id', this.userId).single()) as Row;
    const hm = (t: string) => t.slice(0, 5);
    return {
      enabled: n.enabled, mathEnabled: n.math_enabled, reflectionEnabled: n.reflection_enabled,
      mathAt: hm(n.math_at), reflectionAt: hm(n.reflection_at), reminderTimes: (n.reminder_times as string[]).map(hm),
      weekends: n.weekends, snoozedUntil: n.snoozed_until ?? undefined,
    };
  }

  async setNotificationPrefs(p: NotificationPrefs) {
    unwrap(
      await this.db.from('notification_prefs').update({
        enabled: p.enabled, math_enabled: p.mathEnabled, reflection_enabled: p.reflectionEnabled, math_at: p.mathAt,
        reflection_at: p.reflectionAt, reminder_times: p.reminderTimes, weekends: p.weekends, snoozed_until: p.snoozedUntil ?? null,
      }).eq('user_id', this.userId),
    );
  }

  async listNotificationLog() {
    const rows = unwrap(await this.db.from('notification_log').select('*').order('created_at', { ascending: false }).limit(50)) as Row[];
    return rows.map((n) => ({ localDate: n.local_date, slot: n.slot, status: n.status, title: n.title, createdAt: n.created_at }));
  }

  async savePushToken(t: { platform: 'ios' | 'android' | 'web'; token: string; keys?: Record<string, string> }) {
    unwrap(
      await this.db.from('push_tokens').upsert(
        { user_id: this.userId, platform: t.platform, token: t.token, web_push_keys: t.keys ?? null, last_seen_at: new Date().toISOString() },
        { onConflict: 'user_id,token' },
      ),
    );
  }

  async exportData() {
    return unwrap(await this.db.rpc('export_my_data'));
  }

  async deleteAccount() {
    unwrap(await this.db.rpc('delete_my_account'));
    await this.db.auth.signOut();
  }
}
