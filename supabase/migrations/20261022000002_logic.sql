-- Funções, gatilhos de integridade e auditoria.
-- Funções SECURITY DEFINER usam search_path vazio e qualificam todos os nomes.

-- ---------------------------------------------------------------- utilitários
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

create or replace function public.require_user() returns uuid
language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'não autenticado' using errcode = '42501';
  end if;
  return auth.uid();
end $$;

create or replace function public.require_admin() returns uuid
language plpgsql stable set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'acesso restrito a administradores' using errcode = '42501';
  end if;
  return auth.uid();
end $$;

-- Data local do usuário (regra central do "dia"): meia-noite no fuso do perfil.
create or replace function public.user_today(p_user uuid default auth.uid()) returns date
language sql stable security definer set search_path = '' as $$
  select (now() at time zone coalesce(
    (select timezone from public.profiles where id = p_user), 'America/Sao_Paulo'))::date;
$$;

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
create trigger questions_touch before update on public.questions for each row execute function public.touch_updated_at();
create trigger reflections_touch before update on public.reflections for each row execute function public.touch_updated_at();
create trigger prefs_touch before update on public.notification_prefs for each row execute function public.touch_updated_at();

create or replace function public.validate_profile() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'fuso horário inválido: %', new.timezone using errcode = '22023';
  end if;
  return new;
end $$;
create trigger profiles_validate before insert or update of timezone on public.profiles
  for each row execute function public.validate_profile();

-- Cria perfil e preferências quando uma conta é criada no Supabase Auth.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  tz text := coalesce(new.raw_user_meta_data ->> 'timezone', 'America/Sao_Paulo');
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = tz) then
    tz := 'America/Sao_Paulo';
  end if;
  insert into public.profiles (id, display_name, timezone)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 60), tz);
  insert into public.notification_prefs (user_id) values (new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- correção de respostas
-- Espelha src/domain/answers.ts (testado em tests/sql/answers.sql e src/domain/__tests__).
create or replace function public.parse_numeric(raw text) returns numeric
language plpgsql immutable set search_path = '' as $$
declare
  s text;
  m text[];
  den numeric;
  v numeric;
begin
  s := btrim(regexp_replace(coalesce(raw, ''), '\s+', ' ', 'g'));
  s := btrim(regexp_replace(s, '%$', ''));
  if s = '' then return null; end if;
  m := regexp_match(s, '^(-?)(\d+) (\d+)/(\d+)$');
  if m is not null then
    den := m[4]::numeric;
    if den = 0 then return null; end if;
    v := m[2]::numeric + m[3]::numeric / den;
    return case when m[1] = '-' then -v else v end;
  end if;
  m := regexp_match(s, '^(-?\d+(?:[.,]\d+)?)/(-?\d+(?:[.,]\d+)?)$');
  if m is not null then
    den := replace(m[2], ',', '.')::numeric;
    if den = 0 then return null; end if;
    return replace(m[1], ',', '.')::numeric / den;
  end if;
  if position(',' in s) > 0 then
    s := replace(replace(s, '.', ''), ',', '.');
  elsif s ~ '^-?[1-9]\d{0,2}(\.\d{3})+$' then
    s := replace(s, '.', '');
  end if;
  if s !~ '^-?\d+(\.\d+)?$' then return null; end if;
  return s::numeric;
end $$;

create or replace function public.check_answer(spec jsonb, input text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  n numeric;
begin
  if spec ->> 'kind' = 'choice' then
    return input = spec ->> 'correctOptionId';
  end if;
  n := public.parse_numeric(input);
  if n is null then return false; end if;
  return abs(n - (spec ->> 'value')::numeric) <= coalesce((spec ->> 'tolerance')::numeric, 0.000001);
end $$;

create or replace function public.format_answer(spec jsonb, options jsonb) returns text
language sql immutable set search_path = '' as $$
  select case
    when spec ->> 'kind' = 'choice' then coalesce(
      (select o ->> 'text' from jsonb_array_elements(coalesce(options, '[]')) o
        where o ->> 'id' = spec ->> 'correctOptionId'), spec ->> 'correctOptionId')
    else replace(trim(trailing '.' from trim(trailing '0' from round((spec ->> 'value')::numeric, 4)::text)), '.', ',')
  end;
$$;

-- ---------------------------------------------------------------- guardas de publicação
create or replace function public.question_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'approved' then
    if not exists (select 1 from public.question_answers a
                   where a.question_id = new.id and a.version = new.current_version) then
      raise exception 'questão % sem gabarito verificado na versão %', new.id, new.current_version using errcode = '23514';
    end if;
    if new.source = 'ai' and new.reviewed_by is null then
      raise exception 'questão gerada por IA exige revisão humana antes da aprovação' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
create trigger questions_guard before insert or update on public.questions
  for each row execute function public.question_guard();

-- Mesmas regras de src/domain/integrity.ts.
create or replace function public.reflection_publish_errors(p_id text) returns text[]
language plpgsql stable set search_path = '' as $$
declare
  r public.reflections;
  e text[] := '{}';
begin
  select * into r from public.reflections where id = p_id;
  if r.id is null then return array['reflexão inexistente']; end if;
  if btrim(r.title) = '' or btrim(r.body) = '' or btrim(r.context) = '' or btrim(r.explanation) = '' then
    e := e || text 'campos obrigatórios vazios';
  end if;
  if r.title ~ '["“”«»]' or r.body ~ '["“”«»]' then
    e := e || text 'título e texto não podem conter aspas; use o campo quote';
  end if;
  if r.quote_kind = 'literal' then
    if coalesce(btrim(r.quote), '') = '' then e := e || text 'citação literal sem texto'; end if;
    if char_length(coalesce(r.quote, '')) > 400 then e := e || text 'citação literal longa demais'; end if;
    if r.author_id is null then e := e || text 'citação literal exige autor'; end if;
    if not exists (select 1 from public.reflection_sources s where s.reflection_id = r.id
                   and s.kind = 'source' and coalesce(btrim(s.locator), '') <> '') then
      e := e || text 'citação literal exige fonte com obra e localização da passagem';
    end if;
  elsif r.quote_kind = 'paraphrase' then
    if r.quote is not null then e := e || text 'paráfrase não pode ter texto entre aspas'; end if;
    if r.author_id is null then e := e || text 'paráfrase exige autor'; end if;
    if not exists (select 1 from public.reflection_sources s where s.reflection_id = r.id and s.kind = 'source') then
      e := e || text 'paráfrase exige ao menos uma fonte';
    end if;
  else
    if r.quote is not null or r.author_id is not null then
      e := e || text 'elaboração original não pode ser atribuída a um autor';
    end if;
    if coalesce(btrim(r.inspired_by), '') = '' then
      e := e || text 'elaboração original deve indicar a tradição que a inspira';
    end if;
  end if;
  return e;
end $$;

-- Validado no fim da transação: permite inserir reflexão e fontes juntas e aprovar no mesmo commit.
create or replace function public.reflection_guard() returns trigger
language plpgsql set search_path = '' as $$
declare
  rid text := coalesce(new.id, old.id);
  st public.content_status;
  src text;
  errs text[];
begin
  if tg_table_name = 'reflection_sources' then
    rid := coalesce(new.reflection_id, old.reflection_id);
  end if;
  select status, source into st, src from public.reflections where id = rid;
  if st = 'approved' then
    errs := public.reflection_publish_errors(rid);
    if cardinality(errs) > 0 then
      raise exception 'reflexão % não pode ser publicada: %', rid, array_to_string(errs, '; ') using errcode = '23514';
    end if;
    if src = 'ai' and (select reviewed_by from public.reflections where id = rid) is null then
      raise exception 'conteúdo gerado por IA exige revisão humana' using errcode = '23514';
    end if;
  end if;
  return null;
end $$;
create constraint trigger reflections_publish_guard after insert or update on public.reflections
  deferrable initially deferred for each row execute function public.reflection_guard();
create constraint trigger reflection_sources_publish_guard after insert or update or delete on public.reflection_sources
  deferrable initially deferred for each row execute function public.reflection_guard();

-- ---------------------------------------------------------------- auditoria
create or replace function public.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_log (actor, action, entity, entity_id, diff)
  values (
    auth.uid(), tg_op, tg_table_name,
    coalesce(to_jsonb(new) ->> 'id', to_jsonb(old) ->> 'id', to_jsonb(new) ->> 'question_id', to_jsonb(old) ->> 'question_id', to_jsonb(new) ->> 'user_id', to_jsonb(old) ->> 'user_id'),
    jsonb_build_object('old', to_jsonb(old), 'new', to_jsonb(new))
  );
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['math_levels', 'math_topics', 'questions', 'question_versions', 'question_answers',
                           'authors', 'works', 'reflections', 'reflection_sources', 'admins', 'app_settings'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.audit()', t || '_audit', t);
  end loop;
end $$;
