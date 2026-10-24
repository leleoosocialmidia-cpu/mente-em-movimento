// Tipos do domínio. Sem dependências: este diretório também é importado pelas Edge Functions (Deno).

export type LocalDate = string; // 'YYYY-MM-DD' no fuso do usuário

export type AnswerSpec =
  | { kind: 'numeric'; value: number; tolerance?: number }
  | { kind: 'choice'; correctOptionId: string };

export type ContentStatus = 'draft' | 'review' | 'approved' | 'archived';

export interface MathLevel {
  id: number; // 1..7
  slug: string;
  name: string;
  description: string;
}

export interface MathTopic {
  id: string; // ex.: 'basica.fracoes'
  levelId: number;
  unit: string;
  name: string;
  objectives: string[];
}

export interface MathQuestion {
  id: string;
  version: number;
  topicId: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
  statement: string;
  options?: { id: string; text: string }[];
  answer: AnswerSpec;
  hints: string[];
  explanation: string[]; // passo a passo
  alternativeMethod?: string;
  status: ContentStatus;
  source: 'manual' | 'generator' | 'ai';
}

export interface AttemptRecord {
  questionId: string;
  topicId: string;
  difficulty: number;
  correct: boolean;
  hintsUsed: number;
  localDate: LocalDate;
  isPractice: boolean;
}

export type QuoteKind = 'literal' | 'paraphrase' | 'original';

export interface SourceRef {
  workTitle: string;
  year?: string; // ano da publicação original (texto: pode ser "c. 125")
  locator?: string; // capítulo, seção, parágrafo, página
  url?: string;
  accessedAt?: LocalDate; // obrigatório quando houver url
  note?: string;
}

export interface Reflection {
  id: string;
  title: string;
  body: string;
  quoteKind: QuoteKind;
  quote?: string; // texto entre aspas (apenas quoteKind = 'literal')
  translationNote?: string;
  author?: string;
  inspiredBy?: string; // tradição ou pensador, para quoteKind = 'original'
  area: 'filosofia' | 'psicologia' | 'sociologia' | 'ética' | 'outras';
  context: string;
  explanation: string;
  learnMore: {
    meaning: string;
    origin: string;
    school: string;
    authorPosition: string;
    everyday: string[];
    critiques: string[];
    furtherReading: SourceRef[];
  };
  sources: SourceRef[];
  status: ContentStatus;
}

export interface NotificationPrefs {
  enabled: boolean;
  mathEnabled: boolean;
  reflectionEnabled: boolean;
  mathAt: string; // 'HH:MM'
  reflectionAt: string;
  reminderTimes: string[]; // até 2, 'HH:MM'
  weekends: boolean;
  snoozedUntil?: LocalDate; // silenciado até esta data (inclusive)
}
