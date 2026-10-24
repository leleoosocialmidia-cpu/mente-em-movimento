-- RPCs do aplicativo e políticas de RLS.

-- ---------------------------------------------------------------- conteúdo publicado
-- Uma chamada devolve tudo que o cliente precisa (sem gabaritos). Usa as políticas de RLS do chamador.
create or replace function public.get_content() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'levels', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'slug', l.slug, 'name', l.name, 'description', l.description) order by l.id) from public.math_levels l), '[]'),
    'topics', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'levelId', t.level_id, 'unit', t.unit, 'name', t.name, 'objectives', to_jsonb(t.objectives)) order by t.level_id, t.position) from public.math_topics t), '[]'),
    'questions', coalesce((select jsonb_agg(jsonb_build_object(
        'id', q.id, 'version', q.current_version, 'topicId', q.topic_id, 'difficulty', q.difficulty,
        'statement', v.statement, 'options', v.options, 'hints', to_jsonb(v.hints), 'status', q.status, 'source', q.source))
      from public.questions q join public.question_versions v on v.question_id = q.id and v.version = q.current_version
      where q.status = 'approved'), '[]'),
    'reflections', coalesce((select jsonb_agg(jsonb_build_object(
        'id', r.id, 'title', r.title, 'body', r.body, 'quoteKind', r.quote_kind, 'quote', r.quote,
        'translationNote', r.translation_note, 'author', a.name, 'inspiredBy', r.inspired_by, 'area', r.area,
        'context', r.context, 'explanation', r.explanation, 'status', r.status,
        'learnMore', r.learn_more || jsonb_build_object('furtherReading', coalesce((
            select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('workTitle', w.title, 'year', w.year, 'locator', s.locator, 'url', s.url, 'accessedAt', s.accessed_at, 'note', s.note)) order by s.position)
            from public.reflection_sources s join public.works w on w.id = s.work_id
            where s.reflection_id = r.id and s.kind = 'further_reading'), '[]')),
        'sources', coalesce((
            select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('workTitle', w.title, 'year', w.year, 'locator', s.locator, 'url', s.url, 'accessedAt', s.accessed_at, 'note', s.note)) order by s.position)
            from public.reflection_sources s join public.works w on w.id = s.work_id
            where s.reflection_id = r.id and s.kind = 'source'), '[]')))
      from public.reflections r left join public.authors a on a.id = r.author_id
      where r.status = 'approved' and (r.publish_from is null or r.publish_from <= public.user_today())), '[]')
  );
$$;

-- ---------------------------------------------------------------- desafio diário
create or replace function public.claim_daily_challenge(p_question_id text, p_reason text default 'practice')
returns public.daily_challenges
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := public.require_user();
  d date := public.user_today(uid);
  qv int;
  row public.daily_challenges;
begin
  select * into row from public.daily_challenges where user_id = uid and local_date = d;
  if found then return row; end if; -- idempotente: o dia já tem desafio
  select current_version into qv from public.questions where id = p_question_id and status = 'approved';
  if qv is null then
    raise exception 'questão indisponível' using errcode = 'P0002';
  end if;
  insert into public.daily_challenges (user_id, local_date, question_id, question_version, reason)
  values (uid, d, p_question_id, qv, left(coalesce(p_reason, 'practice'), 20))
  on conflict (user_id, local_date) do nothing;
  select * into row from public.daily_challenges where user_id = uid and local_date = d;
  return row;
end $$;

create or replace function public.mark_challenge_started(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  update public.daily_challenges set status = 'started'
  where id = p_id and user_id = public.require_user() and status = 'assigned';
$$;

create or replace function public.attempt_result(a public.attempts) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'attemptId', a.id,
    'correct', a.correct,
    'explanation', to_jsonb(ans.explanation),
    'alternativeMethod', ans.alternative_method,
    'correctAnswer', public.format_answer(ans.answer, v.options),
    'countedForDaily', a.kind = 'daily' and not a.is_practice)
  from public.question_answers ans
  join public.question_versions v on v.question_id = ans.question_id and v.version = ans.version
  where ans.question_id = a.question_id and ans.version = a.question_version;
$$;

-- Corrige no servidor (o cliente não conhece o gabarito). Idempotente por (usuário, chave).
-- A primeira tentativa de um desafio diário define o resultado do dia; as seguintes são prática.
create or replace function public.submit_attempt(
  p_idempotency_key uuid, p_question_id text, p_answer text, p_hints_used int, p_kind text, p_daily_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := public.require_user();
  a public.attempts;
  dc public.daily_challenges;
  qv int;
  spec jsonb;
  n_hints int;
  practice boolean;
begin
  select * into a from public.attempts where user_id = uid and idempotency_key = p_idempotency_key;
  if found then return public.attempt_result(a); end if;

  if p_kind not in ('daily', 'practice', 'diagnostic') then
    raise exception 'tipo de tentativa inválido' using errcode = '22023';
  end if;
  if char_length(coalesce(p_answer, '')) > 200 then
    raise exception 'resposta longa demais' using errcode = '22023';
  end if;

  if p_kind = 'daily' then
    select * into dc from public.daily_challenges where id = p_daily_id and user_id = uid for update;
    if not found or dc.question_id <> p_question_id then
      raise exception 'desafio inválido' using errcode = '42501';
    end if;
    qv := dc.question_version;
    practice := dc.status = 'completed';
  else
    select current_version into qv from public.questions where id = p_question_id and status = 'approved';
    if qv is null then raise exception 'questão indisponível' using errcode = 'P0002'; end if;
    practice := true;
  end if;

  select answer into spec from public.question_answers where question_id = p_question_id and version = qv;
  select least(greatest(coalesce(p_hints_used, 0), 0), cardinality(hints)) into n_hints
    from public.question_versions where question_id = p_question_id and version = qv;

  insert into public.attempts (user_id, idempotency_key, kind, daily_id, question_id, question_version, answer,
                               correct, hints_used, is_practice, local_date)
  values (uid, p_idempotency_key, p_kind, case when p_kind = 'daily' then p_daily_id end, p_question_id, qv,
          coalesce(p_answer, ''), public.check_answer(spec, coalesce(p_answer, '')), n_hints, practice,
          coalesce(dc.local_date, public.user_today(uid)))
  on conflict (user_id, idempotency_key) do nothing
  returning * into a;
  if a.id is null then -- corrida com a mesma chave: devolve o registro já gravado
    select * into a from public.attempts where user_id = uid and idempotency_key = p_idempotency_key;
  elsif p_kind = 'daily' and not practice then
    update public.daily_challenges set status = 'completed', correct = a.correct, completed_at = a.created_at
    where id = dc.id;
  end if;
  return public.attempt_result(a);
end $$;

-- Revisão de um desafio já respondido (somente leitura; não altera o registro original).
create or replace function public.get_daily_result(p_daily_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.attempt_result(a) || jsonb_build_object('answer', a.answer, 'hintsUsed', a.hints_used)
  from public.attempts a
  where a.daily_id = p_daily_id and a.user_id = public.require_user() and not a.is_practice;
$$;

-- ---------------------------------------------------------------- reflexão diária
create or replace function public.claim_daily_reflection(p_reflection_id text) returns public.daily_reflections
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := public.require_user();
  d date := public.user_today(uid);
  row public.daily_reflections;
begin
  select * into row from public.daily_reflections where user_id = uid and local_date = d;
  if found then return row; end if;
  if not exists (select 1 from public.reflections where id = p_reflection_id and status = 'approved'
                 and (publish_from is null or publish_from <= d)) then
    raise exception 'reflexão indisponível' using errcode = 'P0002';
  end if;
  insert into public.daily_reflections (user_id, local_date, reflection_id) values (uid, d, p_reflection_id)
  on conflict (user_id, local_date) do nothing;
  select * into row from public.daily_reflections where user_id = uid and local_date = d;
  return row;
end $$;

create or replace function public.mark_reflection(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_status not in ('opened', 'completed') then
    raise exception 'status inválido' using errcode = '22023';
  end if;
  update public.daily_reflections
  set status = p_status, completed_at = case when p_status = 'completed' then now() else completed_at end
  where id = p_id and user_id = public.require_user() and status <> 'completed'; -- conclusão não regride
end $$;

-- ---------------------------------------------------------------- LGPD
create or replace function public.export_my_data() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'profile', (select to_jsonb(p) from public.profiles p where id = public.require_user()),
    'notification_prefs', (select to_jsonb(n) from public.notification_prefs n where user_id = auth.uid()),
    'daily_challenges', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.daily_challenges x where user_id = auth.uid()),
    'attempts', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.attempts x where user_id = auth.uid()),
    'daily_reflections', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.daily_reflections x where user_id = auth.uid()),
    'favorites', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.favorites x where user_id = auth.uid()),
    'notes', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.notes x where user_id = auth.uid()),
    'notification_log', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.notification_log x where user_id = auth.uid()),
    'exported_at', now());
$$;

-- Exclui a conta; os dados pessoais saem em cascata. Logs de auditoria guardam apenas o id.
create or replace function public.delete_my_account() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = public.require_user();
$$;

-- ---------------------------------------------------------------- administração
-- Salva questão criando nova versão (as anteriores ficam intactas para o histórico).
create or replace function public.admin_save_question(p jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := public.require_admin();
  qid text := p ->> 'id';
  ver int;
begin
  if p -> 'answer' ->> 'kind' = 'numeric' and jsonb_typeof(p -> 'answer' -> 'value') <> 'number' then
    raise exception 'gabarito numérico inválido' using errcode = '22023';
  end if;
  insert into public.questions (id, topic_id, difficulty, status, source, current_version, created_by)
  values (qid, p ->> 'topicId', (p ->> 'difficulty')::smallint, 'draft', coalesce(p ->> 'source', 'manual'), 0, uid)
  on conflict (id) do update set topic_id = excluded.topic_id, difficulty = excluded.difficulty;
  -- Edição devolve a questão para revisão.
  select coalesce(max(version), 0) + 1 into ver from public.question_versions where question_id = qid;
  insert into public.question_versions (question_id, version, statement, options, hints)
  values (qid, ver, p ->> 'statement', p -> 'options', array(select jsonb_array_elements_text(p -> 'hints')));
  insert into public.question_answers (question_id, version, answer, explanation, alternative_method)
  values (qid, ver, p -> 'answer', array(select jsonb_array_elements_text(p -> 'explanation')), p ->> 'alternativeMethod');
  update public.questions set current_version = ver, status = 'review', reviewed_by = null, reviewed_at = null where id = qid;
  return qid;
end $$;

create or replace function public.admin_set_status(p_entity text, p_id text, p_status public.content_status) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := public.require_admin();
begin
  if p_entity = 'question' then
    update public.questions set status = p_status,
      reviewed_by = case when p_status = 'approved' then uid else reviewed_by end,
      reviewed_at = case when p_status = 'approved' then now() else reviewed_at end
    where id = p_id;
  elsif p_entity = 'reflection' then
    update public.reflections set status = p_status,
      reviewed_by = case when p_status = 'approved' then uid else reviewed_by end,
      reviewed_at = case when p_status = 'approved' then now() else reviewed_at end
    where id = p_id;
  else
    raise exception 'entidade inválida' using errcode = '22023';
  end if;
  if not found then raise exception 'registro não encontrado' using errcode = 'P0002'; end if;
end $$;

-- Salva reflexão com autor, obras e fontes numa transação. Sempre volta para revisão.
create or replace function public.admin_save_reflection(p jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := public.require_admin();
  rid text := p ->> 'id';
  aid uuid;
  s jsonb;
  wid uuid;
  i int := 0;
begin
  if coalesce(btrim(p ->> 'author'), '') <> '' then
    insert into public.authors (name) values (btrim(p ->> 'author')) on conflict (name) do nothing;
    select id into aid from public.authors where name = btrim(p ->> 'author');
  end if;
  insert into public.reflections (id, title, body, quote_kind, quote, translation_note, author_id, inspired_by, area,
                                  context, explanation, learn_more, status, publish_from, source, created_by)
  values (rid, p ->> 'title', p ->> 'body', p ->> 'quoteKind', nullif(p ->> 'quote', ''), nullif(p ->> 'translationNote', ''),
          aid, nullif(p ->> 'inspiredBy', ''), p ->> 'area', p ->> 'context', p ->> 'explanation',
          coalesce(p -> 'learnMore', '{}') - 'furtherReading', 'review', (p ->> 'publishFrom')::date,
          coalesce(p ->> 'source', 'manual'), uid)
  on conflict (id) do update set title = excluded.title, body = excluded.body, quote_kind = excluded.quote_kind,
    quote = excluded.quote, translation_note = excluded.translation_note, author_id = excluded.author_id,
    inspired_by = excluded.inspired_by, area = excluded.area, context = excluded.context,
    explanation = excluded.explanation, learn_more = excluded.learn_more, publish_from = excluded.publish_from,
    status = 'review', reviewed_by = null, reviewed_at = null;
  delete from public.reflection_sources where reflection_id = rid;
  for s in
    select x || jsonb_build_object('_kind', 'source') from jsonb_array_elements(coalesce(p -> 'sources', '[]')) x
    union all
    select x || jsonb_build_object('_kind', 'further_reading') from jsonb_array_elements(coalesce(p -> 'learnMore' -> 'furtherReading', '[]')) x
  loop
    insert into public.works (title, year) values (btrim(s ->> 'workTitle'), s ->> 'year') on conflict (title) do nothing;
    select id into wid from public.works where title = btrim(s ->> 'workTitle');
    insert into public.reflection_sources (reflection_id, work_id, kind, locator, url, accessed_at, note, position)
    values (rid, wid, s ->> '_kind', nullif(s ->> 'locator', ''), nullif(s ->> 'url', ''), (nullif(s ->> 'accessedAt', ''))::date,
            nullif(s ->> 'note', ''), i);
    i := i + 1;
  end loop;
  return rid;
end $$;

-- Painel admin: visão geral de conteúdo e operação (somente agregados).
create or replace function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.require_admin();
  return jsonb_build_object(
    'questions', (select jsonb_object_agg(status, n) from (select status, count(*) n from public.questions group by status) x),
    'reflections', (select jsonb_object_agg(status, n) from (select status, count(*) n from public.reflections group by status) x),
    'users', (select count(*) from public.profiles),
    'active_today', (select count(distinct user_id) from public.attempts where created_at > now() - interval '1 day'),
    'notifications_24h', (select jsonb_object_agg(status, n) from (select status, count(*) n from public.notification_log where created_at > now() - interval '1 day' group by status) x),
    'notification_errors', (select coalesce(jsonb_agg(x), '[]') from (select slot, error, created_at from public.notification_log where status = 'failed' order by created_at desc limit 20) x),
    'ai_errors', (select coalesce(jsonb_agg(x), '[]') from (select purpose, error, created_at from public.ai_usage where not ok order by created_at desc limit 20) x),
    'recent_audit', (select coalesce(jsonb_agg(x), '[]') from (select action, entity, entity_id, created_at from public.audit_log order by created_at desc limit 20) x));
end $$;

-- Usado pela Edge Function de notificações (service_role). Uma linha por usuário com notificações ativas.
create or replace function public.notification_batch() returns table (
  user_id uuid, timezone text, local_date date, local_minutes int, is_weekend boolean,
  prefs jsonb, math_done boolean, reflection_done boolean, sent_slots text[], tokens jsonb
)
language sql stable security definer set search_path = '' as $$
  select p.id, p.timezone, l.d, l.mins, extract(isodow from l.ts) >= 6,
    jsonb_build_object('enabled', n.enabled, 'mathEnabled', n.math_enabled, 'reflectionEnabled', n.reflection_enabled,
      'mathAt', to_char(n.math_at, 'HH24:MI'), 'reflectionAt', to_char(n.reflection_at, 'HH24:MI'),
      'reminderTimes', (select coalesce(jsonb_agg(to_char(t, 'HH24:MI')), '[]') from unnest(n.reminder_times) t),
      'weekends', n.weekends, 'snoozedUntil', n.snoozed_until),
    exists (select 1 from public.daily_challenges c where c.user_id = p.id and c.local_date = l.d and c.status = 'completed'),
    exists (select 1 from public.daily_reflections r where r.user_id = p.id and r.local_date = l.d and r.status = 'completed'),
    array(select g.slot from public.notification_log g where g.user_id = p.id and g.local_date = l.d),
    (select coalesce(jsonb_agg(jsonb_build_object('platform', t.platform, 'token', t.token, 'keys', t.web_push_keys)), '[]')
       from public.push_tokens t where t.user_id = p.id)
  from public.profiles p
  join public.notification_prefs n on n.user_id = p.id and n.enabled
  cross join lateral (select now() at time zone p.timezone as ts) z
  cross join lateral (select z.ts::date as d, (extract(hour from z.ts) * 60 + extract(minute from z.ts))::int as mins, z.ts) l
  where exists (select 1 from public.push_tokens t where t.user_id = p.id);
$$;

-- ---------------------------------------------------------------- permissões de execução
revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.is_admin(), public.user_today(uuid), public.get_content(), public.claim_daily_challenge(text, text),
  public.mark_challenge_started(uuid), public.get_daily_result(uuid), public.submit_attempt(uuid, text, text, int, text, uuid),
  public.claim_daily_reflection(text), public.mark_reflection(uuid, text), public.export_my_data(),
  public.delete_my_account(), public.admin_save_question(jsonb), public.admin_set_status(text, text, public.content_status),
  public.admin_save_reflection(jsonb), public.admin_overview(), public.require_user(), public.require_admin(),
  public.check_answer(jsonb, text), public.parse_numeric(text), public.format_answer(jsonb, jsonb)
to authenticated;
revoke execute on function public.notification_batch() from authenticated;
grant execute on function public.notification_batch() to service_role;
-- attempt_result expõe gabarito: apenas uso interno.
revoke execute on function public.attempt_result(public.attempts) from authenticated;

-- ---------------------------------------------------------------- RLS
alter table public.profiles enable row level security;
alter table public.admins enable row level security;
alter table public.notification_prefs enable row level security;
alter table public.push_tokens enable row level security;
alter table public.math_levels enable row level security;
alter table public.math_topics enable row level security;
alter table public.questions enable row level security;
alter table public.question_versions enable row level security;
alter table public.question_answers enable row level security;
alter table public.authors enable row level security;
alter table public.works enable row level security;
alter table public.reflections enable row level security;
alter table public.reflection_sources enable row level security;
alter table public.daily_challenges enable row level security;
alter table public.attempts enable row level security;
alter table public.daily_reflections enable row level security;
alter table public.favorites enable row level security;
alter table public.notes enable row level security;
alter table public.notification_log enable row level security;
alter table public.audit_log enable row level security;
alter table public.ai_usage enable row level security;
alter table public.app_settings enable row level security;

-- Dados próprios
create policy own_profile_select on public.profiles for select to authenticated using (id = auth.uid());
create policy own_profile_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy own_admin_flag on public.admins for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy own_prefs_select on public.notification_prefs for select to authenticated using (user_id = auth.uid());
create policy own_prefs_update on public.notification_prefs for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_tokens on public.push_tokens for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_challenges on public.daily_challenges for select to authenticated using (user_id = auth.uid());
create policy own_attempts on public.attempts for select to authenticated using (user_id = auth.uid());
create policy own_daily_reflections on public.daily_reflections for select to authenticated using (user_id = auth.uid());
create policy own_favorites on public.favorites for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
-- Anotações: privadas. Nem administradores leem (não há política de admin aqui).
create policy own_notes on public.notes for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_notification_log on public.notification_log for select to authenticated using (user_id = auth.uid());

-- Conteúdo: leitura do publicado para usuários autenticados; escrita apenas para admins.
create policy levels_read on public.math_levels for select to authenticated using (true);
create policy levels_admin on public.math_levels for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy topics_read on public.math_topics for select to authenticated using (true);
create policy topics_admin on public.math_topics for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy questions_read on public.questions for select to authenticated using (status = 'approved' or public.is_admin());
create policy versions_read on public.question_versions for select to authenticated using (
  public.is_admin() or exists (select 1 from public.questions q where q.id = question_id and q.status = 'approved'));
create policy answers_admin on public.question_answers for select to authenticated using (public.is_admin());
create policy authors_read on public.authors for select to authenticated using (true);
create policy authors_admin on public.authors for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy works_read on public.works for select to authenticated using (true);
create policy works_admin on public.works for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy reflections_read on public.reflections for select to authenticated using (status = 'approved' or public.is_admin());
create policy sources_read on public.reflection_sources for select to authenticated using (
  public.is_admin() or exists (select 1 from public.reflections r where r.id = reflection_id and r.status = 'approved'));
create policy audit_admin on public.audit_log for select to authenticated using (public.is_admin());
create policy ai_usage_admin on public.ai_usage for select to authenticated using (public.is_admin());
create policy settings_read on public.app_settings for select to authenticated using (true);
create policy settings_admin on public.app_settings for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- anon (sem login) não acessa nada: o modo demonstração usa conteúdo embutido no app.
revoke all on all tables in schema public from anon;
