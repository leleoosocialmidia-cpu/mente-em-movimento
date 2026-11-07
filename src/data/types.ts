import type {
  AttemptRecord,
  LocalDate,
  MathLevel,
  MathQuestion,
  MathTopic,
  NotificationPrefs,
  Reflection,
} from '../domain/types.ts';

export interface Profile {
  id: string;
  displayName: string;
  timezone: string;
  /** Fuso do dia dos exercícios, se diferente de `timezone`: o servidor segue o anterior por 24 h após a troca. */
  exerciseTimezone?: string;
  locale: string;
  createdAt: string;
  mathLevel: number;
  onboarded: boolean;
  theme: 'system' | 'light' | 'dark';
  fontScale: number; // 1 = padrão
  reduceMotion: boolean;
  weeklyGoal: number; // dias ativos desejados por semana
  isAdmin: boolean;
  plan: 'free' | 'premium'; // definido só pelo servidor (tabela subscriptions)
}

/** Questão como o cliente a vê antes de responder: sem gabarito nem explicação. */
export type PublicQuestion = Omit<MathQuestion, 'answer' | 'explanation' | 'alternativeMethod'>;

export interface DailyChallenge {
  id: string;
  localDate: LocalDate;
  level: number;
  position: number; // 1..3 dentro do conjunto (data, nível)
  questionId: string;
  status: 'assigned' | 'started' | 'completed';
  correct: boolean | null;
  completedAt: string | null;
}

export interface DailyReflection {
  id: string;
  localDate: LocalDate;
  reflectionId: string;
  status: 'assigned' | 'opened' | 'completed';
  completedAt: string | null;
}

export interface AttemptInput {
  idempotencyKey: string; // gerado no cliente; repetir a chamada com a mesma chave não duplica
  questionId: string;
  answer: string;
  hintsUsed: number;
  kind: 'daily' | 'practice' | 'diagnostic';
  dailyId?: string;
}

/** Só diz se acertou: gabarito e resolução aparecem em getSetReview, após os 3 exercícios. */
export interface AttemptResult {
  attemptId: string;
  correct: boolean;
  /** false quando o exercício já tinha sido respondido: a nova tentativa é só prática. */
  countedForDaily: boolean;
}

export interface SetReviewItem {
  position: number;
  questionId: string;
  statement: string;
  answer: string; // resposta registrada do usuário
  correct: boolean;
  correctAnswer: string;
  explanation: string[];
  alternativeMethod?: string;
}

/** Saldo de exercícios de dias anteriores no dia do usuário, calculado por quem guarda o registro. */
export interface PastQuota {
  unlocked: string[]; // ids de DailyChallenge liberados hoje
}

export interface Note {
  reflectionId: string;
  text: string;
  updatedAt: string;
  favorite: boolean; // recurso Premium
}

export interface Content {
  levels: MathLevel[];
  topics: MathTopic[];
  questions: PublicQuestion[];
  reflections: Reflection[];
}

export interface Repository {
  readonly mode: 'demo' | 'supabase';
  getProfile(): Promise<Profile>;
  updateProfile(patch: Partial<Omit<Profile, 'id' | 'createdAt' | 'isAdmin' | 'plan'>>): Promise<Profile>;
  /** `fresh` ignora o cache: o servidor só envia os enunciados liberados no momento da chamada. */
  getContent(fresh?: boolean): Promise<Content>;
  listAttempts(): Promise<(AttemptRecord & { kind: AttemptInput['kind'] })[]>;
  listDailyChallenges(): Promise<DailyChallenge[]>;
  listDailyReflections(): Promise<DailyReflection[]>;
  /** Idempotente: se o conjunto (data, nível) já existe, devolve o existente (unicidade no armazenamento). */
  claimDailySet(localDate: LocalDate, level: number, questionIds: string[]): Promise<DailyChallenge[]>;
  markChallengeStarted(id: string): Promise<void>;
  getPastQuota(): Promise<PastQuota>;
  /** Gasta 1 do saldo; repetir não gasta de novo. Sem saldo: PremiumRequiredError('past'). */
  unlockPastExercise(challengeId: string): Promise<PastQuota>;
  submitAttempt(input: AttemptInput): Promise<AttemptResult>;
  /** Gabaritos e resoluções do conjunto; null enquanto os 3 não forem respondidos. */
  getSetReview(localDate: LocalDate, level: number): Promise<SetReviewItem[] | null>;
  claimDailyReflection(localDate: LocalDate, reflectionId: string): Promise<DailyReflection>;
  markReflection(id: string, status: 'opened' | 'completed'): Promise<void>;
  listFavorites(): Promise<string[]>;
  setFavorite(reflectionId: string, on: boolean): Promise<void>;
  listNotes(): Promise<Note[]>;
  /** Texto vazio apaga a anotação. Mantém a marcação de favorita. */
  saveNote(reflectionId: string, text: string): Promise<void>;
  /** Somente Premium (o servidor recusa para o plano gratuito). */
  setNoteFavorite(reflectionId: string, on: boolean): Promise<void>;
  /** Acrescenta variações verificadas de exercícios ao nível; devolve quantas entraram. */
  extendBank(level: number): Promise<number>;
  getNotificationPrefs(): Promise<NotificationPrefs>;
  setNotificationPrefs(prefs: NotificationPrefs): Promise<void>;
  /** Central de notificações: envios registrados pelo servidor (vazio no modo demonstração). */
  listNotificationLog(): Promise<{ localDate: LocalDate; slot: string; status: string; title: string | null; createdAt: string }[]>;
  /** Registra o dispositivo para push remoto (Web Push ou Expo). */
  savePushToken(t: { platform: 'ios' | 'android' | 'web'; token: string; keys?: Record<string, string> }): Promise<void>;
  /** LGPD: exporta todos os dados do usuário. */
  exportData(): Promise<unknown>;
  /** LGPD: exclui dados (e a conta, no modo Supabase). */
  deleteAccount(): Promise<void>;
}
