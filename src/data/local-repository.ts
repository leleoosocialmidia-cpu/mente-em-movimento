// Repositório do modo demonstração: tudo fica no armazenamento local do dispositivo/navegador.
// Implementa as mesmas garantias do banco (unicidade por dia, idempotência das tentativas)
// para que o comportamento seja igual nos dois modos.
import { checkAnswer } from '../domain/answers.ts';
import { isLocalDate } from '../domain/dates.ts';
import { moreVariants, variantById } from '../domain/generators.ts';
import { DEFAULT_PREFS } from '../domain/notifications.ts';
import { PAST_EXERCISE_LIMIT, pastAccess, pastQuotaDay, unlockedToday, type PastUnlock } from '../domain/past-exercises.ts';
import { PremiumRequiredError } from '../services/daily-service.ts';
import type { AttemptRecord, LocalDate, MathQuestion, NotificationPrefs } from '../domain/types.ts';
import { LEVELS, QUESTIONS, TOPICS } from '../content/math.ts';
import { REFLECTIONS } from '../content/reflections.ts';
import type {
  AttemptInput, AttemptResult, Content, DailyChallenge, DailyReflection, Note, PastQuota, Profile, PublicQuestion, Repository, SetReviewItem,
} from './types.ts';

export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

type StoredAttempt = AttemptRecord & { id: string; idempotencyKey: string; dailyId?: string; kind: AttemptInput['kind']; answer: string; createdAt: string };

interface State {
  profile: Profile;
  attempts: StoredAttempt[];
  challenges: DailyChallenge[];
  reflections: DailyReflection[];
  favorites: string[];
  notes: Note[];
  prefs: NotificationPrefs;
  extra: string[]; // variações geradas sob demanda (ids gen.<gerador>.<semente>)
  pastUnlocks: PastUnlock[];
}

const KEY = 'mente-em-movimento.demo.v1';

const findQuestion = (id: string) => QUESTIONS.find((q) => q.id === id) ?? variantById(id);

export function formatAnswer(q: MathQuestion): string {
  if (q.answer.kind === 'choice') {
    const id = q.answer.correctOptionId;
    return q.options?.find((o) => o.id === id)?.text ?? id;
  }
  return q.answer.value.toLocaleString('pt-BR', { maximumFractionDigits: 4 });
}

export function toPublic({ answer: _a, explanation: _e, alternativeMethod: _m, ...q }: MathQuestion): PublicQuestion {
  return q;
}

let counter = 0;
const newId = () => `${Date.now().toString(36)}-${(counter++).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export class LocalRepository implements Repository {
  readonly mode = 'demo' as const;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private store: KeyValueStore,
    private now: () => Date = () => new Date(),
    private defaultTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo',
  ) {}

  private async load(): Promise<State> {
    const raw = await this.store.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw) as State;
      // Dados da versão com 1 desafio por dia: viram a posição 1 do conjunto do nível da questão.
      const levelOf = new Map(TOPICS.map((t) => [t.id, t.levelId]));
      for (const c of s.challenges) {
        c.level ??= levelOf.get(QUESTIONS.find((q) => q.id === c.questionId)?.topicId ?? '') ?? 1;
        c.position ??= 1;
      }
      s.profile.plan ??= 'free';
      s.extra ??= [];
      s.pastUnlocks ??= [];
      for (const n of s.notes) n.favorite ??= false;
      return s;
    }
    return {
      profile: {
        id: 'demo',
        displayName: 'Visitante',
        timezone: this.defaultTimezone,
        locale: 'pt-BR',
        createdAt: this.now().toISOString(),
        mathLevel: 1,
        onboarded: false,
        theme: 'system',
        fontScale: 1,
        reduceMotion: false,
        weeklyGoal: 5,
        isAdmin: false,
        plan: 'free',
      },
      attempts: [], challenges: [], reflections: [], favorites: [], notes: [], prefs: DEFAULT_PREFS, extra: [], pastUnlocks: [],
    };
  }

  /** Serializa leituras-modificações-escritas para evitar condições de corrida entre chamadas simultâneas. */
  private tx<T>(fn: (s: State) => T): Promise<T> {
    const run = this.queue.then(async () => {
      const s = await this.load();
      const out = fn(s);
      await this.store.setItem(KEY, JSON.stringify(s));
      return out;
    });
    this.queue = run.catch(() => undefined);
    return run;
  }

  private read<T>(fn: (s: State) => T): Promise<T> {
    const run = this.queue.then(async () => fn(await this.load()));
    this.queue = run.catch(() => undefined);
    return run;
  }

  getProfile() { return this.read((s) => s.profile); }

  updateProfile(patch: Partial<Profile>) {
    return this.tx((s) => (s.profile = { ...s.profile, ...patch, id: s.profile.id, isAdmin: false, plan: s.profile.plan }));
  }

  getContent() {
    return this.read((s): Content => ({
      levels: LEVELS, topics: TOPICS, reflections: REFLECTIONS,
      questions: [...QUESTIONS, ...s.extra.map((id) => variantById(id)!)].map(toPublic),
    }));
  }

  extendBank(level: number) {
    return this.tx((s) => {
      const all = [...QUESTIONS, ...s.extra.map((id) => variantById(id)!)];
      const added = moreVariants({
        topicIds: TOPICS.filter((t) => t.levelId === level).map((t) => t.id),
        existingIds: new Set(all.map((q) => q.id)),
        existingStatements: new Set(all.map((q) => q.statement)),
      });
      s.extra.push(...added.map((q) => q.id));
      return added.length;
    });
  }

  listAttempts() { return this.read((s) => s.attempts); }
  listDailyChallenges() { return this.read((s) => s.challenges); }
  listDailyReflections() { return this.read((s) => s.reflections); }

  claimDailySet(localDate: LocalDate, level: number, questionIds: string[]) {
    return this.tx((s) => {
      const set = () => s.challenges.filter((c) => c.localDate === localDate && c.level === level).sort((a, b) => a.position - b.position);
      if (set().length) return set();
      if (!isLocalDate(localDate)) throw new Error('Data inválida');
      const today = this.today(s);
      if (localDate > today) throw new Error('Data futura');
      if (s.profile.plan !== 'premium' && s.challenges.some((c) => c.localDate === localDate)) throw new PremiumRequiredError();
      if (localDate < today && !this.unlimited(s) && unlockedToday(today, s.pastUnlocks).length >= PAST_EXERCISE_LIMIT) throw new PremiumRequiredError('past');
      const levelOf = new Map(TOPICS.map((t) => [t.id, t.levelId]));
      const ok = new Set(questionIds).size === 3 &&
        questionIds.every((id) => {
          const q = findQuestion(id);
          return q?.status === 'approved' && levelOf.get(q.topicId) === level;
        });
      if (!ok) throw new Error('Questão indisponível para este nível');
      questionIds.forEach((questionId, i) =>
        s.challenges.push({ id: newId(), localDate, level, position: i + 1, questionId, status: 'assigned', correct: null, completedAt: null }),
      );
      return set();
    });
  }

  markChallengeStarted(id: string) {
    return this.tx((s) => {
      const c = s.challenges.find((x) => x.id === id);
      if (c && c.status === 'assigned') c.status = 'started';
    });
  }

  getPastQuota() {
    return this.read((s): PastQuota => ({ unlocked: unlockedToday(this.today(s), s.pastUnlocks) }));
  }

  unlockPastExercise(challengeId: string) {
    return this.tx((s): PastQuota => {
      const challenge = s.challenges.find((c) => c.id === challengeId);
      if (!challenge) throw new Error('Desafio inválido');
      const today = this.today(s);
      const access = pastAccess({ unlimited: this.unlimited(s), today, challenge, unlocks: s.pastUnlocks });
      if (access === 'exhausted') throw new PremiumRequiredError('past');
      if (access === 'spend') s.pastUnlocks.push({ usedOn: pastQuotaDay(today, s.pastUnlocks), challengeId });
      return { unlocked: unlockedToday(today, s.pastUnlocks) };
    });
  }

  submitAttempt(input: AttemptInput): Promise<AttemptResult> {
    return this.tx((s) => {
      const q = findQuestion(input.questionId);
      if (!q) throw new Error('Questão não encontrada');
      const result = (a: StoredAttempt): AttemptResult => ({
        attemptId: a.id,
        correct: a.correct,
        countedForDaily: a.kind === 'daily' && !a.isPractice,
      });
      const dup = s.attempts.find((a) => a.idempotencyKey === input.idempotencyKey);
      if (dup) return result(dup);

      const challenge = input.dailyId ? s.challenges.find((c) => c.id === input.dailyId) : undefined;
      if (input.kind === 'daily' && (!challenge || challenge.questionId !== q.id)) throw new Error('Desafio inválido');
      if (input.kind === 'daily' && ['spend', 'exhausted'].includes(pastAccess({ unlimited: this.unlimited(s), today: this.today(s), challenge: challenge!, unlocks: s.pastUnlocks }))) {
        throw new PremiumRequiredError('past');
      }
      const correct = checkAnswer(q.answer, input.answer);
      // Só a primeira tentativa conta para o registro do dia; as seguintes são prática.
      const isPractice = input.kind !== 'daily' || challenge!.status === 'completed';
      const a: StoredAttempt = {
        id: newId(), idempotencyKey: input.idempotencyKey, kind: input.kind, answer: input.answer, dailyId: challenge?.id,
        questionId: q.id, topicId: q.topicId, difficulty: q.difficulty, correct,
        hintsUsed: Math.max(0, Math.min(input.hintsUsed, q.hints.length)),
        localDate: challenge?.localDate ?? this.today(s), isPractice, createdAt: this.now().toISOString(),
      };
      s.attempts.push(a);
      if (challenge && !isPractice) {
        challenge.status = 'completed';
        challenge.correct = correct;
        challenge.completedAt = a.createdAt;
      }
      return result(a);
    });
  }

  getSetReview(localDate: LocalDate, level: number) {
    return this.read((s): SetReviewItem[] | null => {
      const set = s.challenges.filter((c) => c.localDate === localDate && c.level === level).sort((a, b) => a.position - b.position);
      if (set.filter((c) => c.status === 'completed').length < 3) return null;
      return set.map((c) => {
        const q = findQuestion(c.questionId)!;
        const a = s.attempts.find((x) => x.dailyId === c.id && !x.isPractice)!;
        return {
          position: c.position, questionId: q.id, statement: q.statement, answer: a.answer, correct: a.correct,
          correctAnswer: formatAnswer(q), explanation: q.explanation, alternativeMethod: q.alternativeMethod,
        };
      });
    });
  }

  private unlimited(s: State) {
    return s.profile.plan === 'premium' || s.profile.isAdmin;
  }

  private today(s: State): LocalDate {
    return new Intl.DateTimeFormat('en-CA', { timeZone: s.profile.timezone }).format(this.now());
  }

  claimDailyReflection(localDate: LocalDate, reflectionId: string) {
    return this.tx((s) => {
      const existing = s.reflections.find((r) => r.localDate === localDate);
      if (existing) return existing;
      if (!REFLECTIONS.some((r) => r.id === reflectionId && r.status === 'approved')) throw new Error('Reflexão indisponível');
      const r: DailyReflection = { id: newId(), localDate, reflectionId, status: 'assigned', completedAt: null };
      s.reflections.push(r);
      return r;
    });
  }

  markReflection(id: string, status: 'opened' | 'completed') {
    return this.tx((s) => {
      const r = s.reflections.find((x) => x.id === id);
      if (!r || r.status === 'completed') return; // conclusão não regride
      r.status = status;
      if (status === 'completed') r.completedAt = this.now().toISOString();
    });
  }

  listFavorites() { return this.read((s) => s.favorites); }
  setFavorite(reflectionId: string, on: boolean) {
    return this.tx((s) => {
      if (on && s.profile.plan !== 'premium') throw new PremiumRequiredError('favorites');
      s.favorites = s.favorites.filter((f) => f !== reflectionId);
      if (on) s.favorites.push(reflectionId);
    });
  }

  listNotes() { return this.read((s) => s.notes); }
  saveNote(reflectionId: string, text: string) {
    return this.tx((s) => {
      const favorite = s.notes.find((n) => n.reflectionId === reflectionId)?.favorite ?? false;
      s.notes = s.notes.filter((n) => n.reflectionId !== reflectionId);
      if (text.trim()) s.notes.push({ reflectionId, text, updatedAt: this.now().toISOString(), favorite });
    });
  }

  setNoteFavorite(reflectionId: string, on: boolean) {
    return this.tx((s) => {
      if (on && s.profile.plan !== 'premium') throw new PremiumRequiredError('favorites');
      const n = s.notes.find((x) => x.reflectionId === reflectionId);
      if (n) n.favorite = on;
    });
  }

  getNotificationPrefs() { return this.read((s) => s.prefs); }
  setNotificationPrefs(prefs: NotificationPrefs) { return this.tx((s) => void (s.prefs = prefs)); }

  async listNotificationLog() { return []; }
  async savePushToken() {
    throw new Error('Push remoto exige uma conta (modo demonstração usa apenas notificações locais no celular).');
  }

  exportData() { return this.read((s) => s); }
  async deleteAccount() {
    await this.queue;
    await this.store.removeItem(KEY);
  }
}
