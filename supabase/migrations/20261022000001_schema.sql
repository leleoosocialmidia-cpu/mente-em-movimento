-- Mente em Movimento — esquema inicial.
-- Convenções: tabelas privadas por usuário têm user_id + RLS; escrita em tabelas de atividade só
-- acontece via funções (RPC) que validam regras. Unicidade e idempotência ficam no banco.

create extension if not exists pgcrypto with schema extensions;

create type public.content_status as enum ('draft', 'review', 'approved', 'archived');

-- ---------------------------------------------------------------- usuários
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 60),
  timezone text not null default 'America/Sao_Paulo',
  locale text not null default 'pt-BR' check (locale ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  math_level smallint not null default 1 check (math_level between 1 and 7),
  onboarded boolean not null default false,
  theme text not null default 'system' check (theme in ('system', 'light', 'dark')),
  font_scale numeric(3, 2) not null default 1 check (font_scale between 0.8 and 1.6),
  reduce_motion boolean not null default false,
  weekly_goal smallint not null default 5 check (weekly_goal between 1 and 7),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.notification_prefs (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  enabled boolean not null default true,
  math_enabled boolean not null default true,
  reflection_enabled boolean not null default true,
  math_at time not null default '08:00',
  reflection_at time not null default '08:00',
  reminder_times time[] not null default '{13:00,19:30}' check (cardinality(reminder_times) <= 2),
  weekends boolean not null default true,
  snoozed_until date,
  updated_at timestamptz not null default now()
);

create table public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  platform text not null check (platform in ('ios', 'android', 'web')),
  token text not null check (char_length(token) <= 4096), -- token Expo ou endpoint Web Push
  web_push_keys jsonb, -- {p256dh, auth} para Web Push
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unique (user_id, token)
);

-- ---------------------------------------------------------------- matemática
create table public.math_levels (
  id smallint primary key check (id between 1 and 20),
  slug text not null unique,
  name text not null,
  description text not null default ''
);

create table public.math_topics (
  id text primary key check (id ~ '^[a-z0-9.-]+$'),
  level_id smallint not null references public.math_levels (id) on delete restrict,
  unit text not null,
  name text not null,
  objectives text[] not null default '{}',
  position int not null default 0
);
create index on public.math_topics (level_id, position);

create table public.questions (
  id text primary key check (id ~ '^[a-z0-9.-]+$'),
  topic_id text not null references public.math_topics (id) on delete restrict,
  difficulty smallint not null check (difficulty between 1 and 5),
  status public.content_status not null default 'draft',
  source text not null default 'manual' check (source in ('manual', 'generator', 'ai')),
  current_version int not null default 1,
  created_by uuid references auth.users (id) on delete set null,
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.questions (topic_id) where status = 'approved';

-- Versões imutáveis: editar uma questão cria nova versão; tentativas antigas apontam para a versão respondida.
create table public.question_versions (
  question_id text not null references public.questions (id) on delete cascade,
  version int not null check (version >= 1),
  statement text not null check (char_length(statement) between 5 and 2000),
  options jsonb check (options is null or jsonb_typeof(options) = 'array'),
  hints text[] not null check (cardinality(hints) >= 1),
  created_at timestamptz not null default now(),
  primary key (question_id, version)
);

-- Gabarito separado: o cliente nunca lê esta tabela (somente admins); a correção é feita no servidor.
create table public.question_answers (
  question_id text not null,
  version int not null,
  answer jsonb not null check (answer ->> 'kind' in ('numeric', 'choice')),
  explanation text[] not null check (cardinality(explanation) >= 1),
  alternative_method text,
  primary key (question_id, version),
  foreign key (question_id, version) references public.question_versions on delete cascade
);

-- ---------------------------------------------------------------- reflexões
create table public.authors (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  lifespan text,
  tradition text,
  created_at timestamptz not null default now()
);

create table public.works (
  id uuid primary key default gen_random_uuid(),
  title text not null unique, -- inclui o autor, ex.: "Platão, Apologia de Sócrates"
  author_id uuid references public.authors (id) on delete restrict,
  year text,
  public_domain boolean,
  created_at timestamptz not null default now()
);

create table public.reflections (
  id text primary key check (id ~ '^[a-z0-9-]+$'),
  title text not null,
  body text not null,
  quote_kind text not null check (quote_kind in ('literal', 'paraphrase', 'original')),
  quote text,
  translation_note text,
  author_id uuid references public.authors (id) on delete restrict,
  inspired_by text,
  area text not null check (area in ('filosofia', 'psicologia', 'sociologia', 'ética', 'outras')),
  context text not null,
  explanation text not null,
  learn_more jsonb not null default '{}',
  status public.content_status not null default 'draft',
  publish_from date, -- agendamento: só entra na distribuição a partir desta data
  source text not null default 'manual' check (source in ('manual', 'ai')),
  created_by uuid references auth.users (id) on delete set null,
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.reflection_sources (
  id uuid primary key default gen_random_uuid(),
  reflection_id text not null references public.reflections (id) on delete cascade,
  work_id uuid not null references public.works (id) on delete restrict,
  kind text not null default 'source' check (kind in ('source', 'further_reading')),
  locator text,
  url text check (url is null or url ~ '^https://'),
  accessed_at date,
  note text,
  position int not null default 0,
  check (url is null or accessed_at is not null)
);
create index on public.reflection_sources (reflection_id);

-- ---------------------------------------------------------------- atividades diárias
create table public.daily_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  local_date date not null,
  question_id text not null references public.questions (id) on delete restrict,
  question_version int not null,
  reason text not null default 'practice',
  status text not null default 'assigned' check (status in ('assigned', 'started', 'completed')),
  correct boolean,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, local_date) -- um desafio por usuário por dia, garantido no banco
);

create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  idempotency_key uuid not null,
  kind text not null check (kind in ('daily', 'practice', 'diagnostic')),
  daily_id uuid references public.daily_challenges (id) on delete cascade,
  question_id text not null references public.questions (id) on delete restrict,
  question_version int not null,
  answer text not null check (char_length(answer) <= 200),
  correct boolean not null,
  hints_used smallint not null default 0 check (hints_used between 0 and 10),
  is_practice boolean not null,
  local_date date not null,
  created_at timestamptz not null default now(),
  unique (user_id, idempotency_key),
  check (kind <> 'daily' or daily_id is not null)
);
-- Apenas uma tentativa "oficial" por desafio diário; as demais são prática.
create unique index attempts_one_counted_per_daily on public.attempts (daily_id) where not is_practice;
create index on public.attempts (user_id, local_date);

create table public.daily_reflections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  local_date date not null,
  reflection_id text not null references public.reflections (id) on delete restrict,
  status text not null default 'assigned' check (status in ('assigned', 'opened', 'completed')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, local_date)
);

create table public.favorites (
  user_id uuid not null references public.profiles (id) on delete cascade,
  reflection_id text not null references public.reflections (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, reflection_id)
);

create table public.notes (
  user_id uuid not null references public.profiles (id) on delete cascade,
  reflection_id text not null references public.reflections (id) on delete cascade,
  text text not null check (char_length(text) between 1 and 20000),
  updated_at timestamptz not null default now(),
  primary key (user_id, reflection_id)
);

-- ---------------------------------------------------------------- operação
create table public.notification_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  local_date date not null,
  slot text not null,
  status text not null default 'sending' check (status in ('sending', 'sent', 'failed', 'no_device')),
  title text,
  body text,
  error text,
  created_at timestamptz not null default now(),
  unique (user_id, local_date, slot) -- impede envio duplicado mesmo com execuções concorrentes
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor uuid,
  action text not null,
  entity text not null,
  entity_id text,
  diff jsonb,
  created_at timestamptz not null default now()
);
create index on public.audit_log (created_at desc);

create table public.ai_usage (
  id bigint generated always as identity primary key,
  actor uuid,
  provider text not null,
  model text,
  purpose text not null,
  input_tokens int,
  output_tokens int,
  ok boolean not null,
  error text,
  created_at timestamptz not null default now()
);

create table public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
insert into public.app_settings (key, value) values
  ('app_name', '"Mente em Movimento"'),
  ('ai_daily_limit', '20');
