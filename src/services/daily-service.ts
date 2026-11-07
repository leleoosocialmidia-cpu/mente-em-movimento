// Regra central de "o que pertence a cada dia". A UI só chama este serviço.
import { pickDailyReflection, pickDailySet } from '../domain/daily.ts';
import { isLocalDate, localDateIn } from '../domain/dates.ts';
import { PAST_EXERCISE_LIMIT } from '../domain/past-exercises.ts';
import type { LocalDate, Reflection } from '../domain/types.ts';
import type {
  AttemptInput, AttemptResult, Content, DailyChallenge, DailyReflection, PastQuota, Profile, PublicQuestion, Repository,
} from '../data/types.ts';

export class NetworkError extends Error {
  readonly retryable = true;
}

/** Ação exclusiva do Premium tentada no plano gratuito; `reason` escolhe a mensagem da tela de assinatura. */
export class PremiumRequiredError extends Error {
  constructor(readonly reason: 'limit' | 'past' | 'favorites' = 'limit') {
    super(reason === 'limit'
      ? 'No plano gratuito você faz 3 exercícios por dia. Assine o Premium para fazer mais.'
      : reason === 'past'
        ? 'Você já usou os 3 exercícios de dias anteriores de hoje. O saldo renova amanhã; com o Premium não há limite.'
        : 'Favoritar é um recurso do plano Premium.');
  }
}

export function isRetryable(e: unknown): boolean {
  return (e as { retryable?: boolean })?.retryable === true || e instanceof TypeError;
}

/** Repete operações idempotentes após falha de rede. A idempotência garante que não há duplicata. */
export async function withRetry<T>(fn: () => Promise<T>, retries = 2, delayMs = 400): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i >= retries || !isRetryable(e)) throw e;
      await new Promise((r) => setTimeout(r, delayMs * (i + 1)));
    }
  }
}

export interface Today {
  date: LocalDate;
  profile: Profile;
  content: Content;
  challenges: DailyChallenge[];
  dailyReflection: DailyReflection | null;
  reflection: Reflection | null;
}

export interface DailySet {
  date: LocalDate;
  level: number;
  /** Saldo do plano gratuito; null quando o limite de dias anteriores não se aplica a este conjunto. */
  quota: PastQuota | null;
  items: { challenge: DailyChallenge; question: PublicQuestion; locked: boolean }[];
}

export class DailyService {
  constructor(
    private repo: Repository,
    private now: () => Date = () => new Date(),
  ) {}

  /**
   * Dados da tela inicial. A reflexão do dia é reivindicada aqui (estável no dia); os exercícios
   * só são reivindicados quando o usuário abre um conjunto (ensureSet), para não criar registros
   * de dias/níveis apenas visitados.
   */
  async today(): Promise<Today> {
    const [profile, content, challenges, seenReflections] = await Promise.all([
      this.repo.getProfile(),
      this.repo.getContent(),
      this.repo.listDailyChallenges(),
      this.repo.listDailyReflections(),
    ]);
    const date = localDateIn(profile.exerciseTimezone ?? profile.timezone, this.now());
    let dailyReflection = seenReflections.find((r) => r.localDate === date) ?? null;
    if (!dailyReflection) {
      const r = pickDailyReflection({ reflections: content.reflections, seen: seenReflections, userId: profile.id, date });
      if (r) dailyReflection = await withRetry(() => this.repo.claimDailyReflection(date, r.id));
    }
    return {
      date,
      profile,
      content,
      challenges,
      dailyReflection,
      reflection: dailyReflection ? content.reflections.find((r) => r.id === dailyReflection!.reflectionId) ?? null : null,
    };
  }

  /** Os 3 exercícios de (data, nível). Idempotente: recarregar ou outro dispositivo veem o mesmo conjunto. */
  async ensureSet(date: LocalDate, level: number): Promise<DailySet> {
    if (!isLocalDate(date)) throw new Error('Data inválida. Volte ao início e escolha um dia.');
    const [profile, all] = await Promise.all([this.repo.getProfile(), this.repo.listDailyChallenges()]);
    const today = localDateIn(profile.exerciseTimezone ?? profile.timezone, this.now());
    if (date > today) throw new Error('Esta data ainda não chegou. Escolha hoje ou um dia anterior.');
    let content = await this.repo.getContent();
    let set = all.filter((c) => c.localDate === date && c.level === level);
    // Só consulta o saldo se houver o que liberar: o histórico concluído nunca depende dele.
    const limited = date < today && profile.plan !== 'premium' && !profile.isAdmin && (set.length < 3 || set.some((c) => c.status !== 'completed'));
    const quota = limited ? await this.repo.getPastQuota() : null;
    if (set.length < 3) {
      // Plano gratuito: um conjunto (3 exercícios) por dia. O servidor também valida.
      if (profile.plan !== 'premium' && all.some((c) => c.localDate === date && c.level !== level)) throw new PremiumRequiredError();
      if (quota && quota.unlocked.length >= PAST_EXERCISE_LIMIT) throw new PremiumRequiredError('past');
      const attempts = (await this.repo.listAttempts()).filter((a) => a.kind !== 'diagnostic');
      const seen = all.map((c) => ({ questionId: c.questionId, localDate: c.localDate }));
      const pick = () => pickDailySet({ questions: content.questions, topics: content.topics, attempts, seen, level, userId: profile.id, date });
      let picked = pick();
      if (!picked.fresh) {
        // Sem 3 inéditas: amplia o banco com novas variações verificadas antes de repetir.
        if ((await withRetry(() => this.repo.extendBank(level))) > 0) {
          content = await this.repo.getContent();
          picked = pick();
        }
      }
      if (picked.length < 3) throw new Error('Ainda não há questões aprovadas suficientes para este nível.');
      set = await withRetry(() => this.repo.claimDailySet(date, level, picked.map((q) => q.id)));
    }
    const isLocked = (c: DailyChallenge) => !!quota && c.status !== 'completed' && !quota.unlocked.includes(c.id);
    // Conjunto novo, saldo recém-gasto ou outro aparelho: o cache ainda não tem o enunciado liberado.
    if (set.some((c) => !isLocked(c) && content.questions.find((q) => q.id === c.questionId)?.statement === '')) {
      content = await this.repo.getContent(true);
    }
    return {
      date,
      level,
      quota,
      items: [...set]
        .sort((a, b) => a.position - b.position)
        .map((challenge) => ({
          challenge,
          question: content.questions.find((q) => q.id === challenge.questionId)!,
          locked: isLocked(challenge),
        }))
        .filter((x) => x.question),
    };
  }

  unlockPast(challengeId: string): Promise<PastQuota> {
    return withRetry(() => this.repo.unlockPastExercise(challengeId));
  }

  submit(input: AttemptInput): Promise<AttemptResult> {
    return withRetry(() => this.repo.submitAttempt(input));
  }
}

export function newIdempotencyKey(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c?.randomUUID) return c.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}
