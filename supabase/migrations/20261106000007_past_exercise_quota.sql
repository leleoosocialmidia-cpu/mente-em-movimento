-- Plano gratuito: até 3 exercícios de dias anteriores por dia local (no máximo 3 dias diferentes,
-- pois cada um gasta 1). Renova no dia seguinte e não acumula. Premium e admin: sem limite.

create table public.past_exercise_unlocks (
  user_id uuid not null references public.profiles (id) on delete cascade,
  used_on date not null, -- dia local em que o saldo foi gasto
  challenge_id uuid not null references public.daily_challenges (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, used_on, challenge_id)
);
alter table public.past_exercise_unlocks enable row level security;
-- Sem política de escrita: só unlock_past_exercise grava.
create policy own_past_unlocks on public.past_exercise_unlocks for select to authenticated using (user_id = auth.uid());
revoke all on public.past_exercise_unlocks from anon;

-- O perfil permite trocar de fuso: o dia do saldo nunca volta, então o fuso não devolve saldo gasto.
create or replace function public.past_quota_day(p_user uuid) returns date
language sql stable security definer set search_path = '' as $$
  select greatest(public.user_today(p_user), (select max(used_on) from public.past_exercise_unlocks where user_id = p_user));
$$;

create or replace function public.past_quota_used(p_user uuid) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.past_exercise_unlocks where user_id = p_user and used_on = public.past_quota_day(p_user);
$$;

create or replace function public.get_past_quota() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('unlocked', coalesce(jsonb_agg(challenge_id), '[]'))
  from public.past_exercise_unlocks
  where user_id = public.require_user() and used_on = public.past_quota_day(auth.uid());
$$;

-- Gasta 1 do saldo para o exercício; repetir no mesmo dia não gasta de novo.
create or replace function public.unlock_past_exercise(p_daily_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := public.require_user();
  dc public.daily_challenges;
  quota_day date;
begin
  perform 1 from public.profiles where id = uid for update; -- serializa requisições simultâneas do mesmo usuário
  select * into dc from public.daily_challenges where id = p_daily_id and user_id = uid;
  if not found then raise exception 'desafio inválido' using errcode = '42501'; end if;
  quota_day := public.past_quota_day(uid);
  if dc.local_date < public.user_today(uid) and dc.status <> 'completed' and not (public.is_premium(uid) or public.is_admin())
     and not exists (select 1 from public.past_exercise_unlocks where user_id = uid and used_on = quota_day and challenge_id = dc.id) then
    if public.past_quota_used(uid) >= 3 then
      raise exception 'Você já usou os 3 exercícios de dias anteriores de hoje. O saldo renova amanhã; com o Premium não há limite.'
        using errcode = 'P0001', hint = 'premium_required';
    end if;
    delete from public.past_exercise_unlocks where user_id = uid and used_on < quota_day; -- nada acumula: guarda só o dia atual
    insert into public.past_exercise_unlocks (user_id, used_on, challenge_id) values (uid, quota_day, dc.id);
  end if;
  return public.get_past_quota();
end $$;

-- Mesmas regras de 20261025000005, recusando conjunto novo de dia anterior quando o saldo acabou.
create or replace function public.claim_daily_set(p_local_date date, p_level smallint, p_question_ids text[])
returns setof public.daily_challenges
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := public.require_user();
  today date := public.user_today(uid);
begin
  perform 1 from public.profiles where id = uid for update; -- níveis diferentes em paralelo não passam juntos pelo limite
  if p_local_date > today or p_local_date < today - 365 then
    raise exception 'data fora do intervalo permitido' using errcode = '22023';
  end if;
  if not exists (select 1 from public.daily_challenges where user_id = uid and local_date = p_local_date and level = p_level) then
    if not public.is_premium(uid) and exists (select 1 from public.daily_challenges where user_id = uid and local_date = p_local_date) then
      raise exception 'No plano gratuito você faz 3 exercícios por dia. Assine o Premium para fazer mais.'
        using errcode = 'P0001', hint = 'premium_required';
    end if;
    if p_local_date < today and not (public.is_premium(uid) or public.is_admin()) and public.past_quota_used(uid) >= 3 then
      raise exception 'Você já usou os 3 exercícios de dias anteriores de hoje. O saldo renova amanhã; com o Premium não há limite.'
        using errcode = 'P0001', hint = 'premium_required';
    end if;
    if cardinality(p_question_ids) <> 3 or (select count(distinct x) from unnest(p_question_ids) x) <> 3 then
      raise exception 'o conjunto precisa de 3 questões diferentes' using errcode = '22023';
    end if;
    if (select count(*) from public.questions q join public.math_topics t on t.id = q.topic_id
        where q.id = any (p_question_ids) and q.status = 'approved' and t.level_id = p_level) <> 3 then
      raise exception 'questão indisponível para este nível' using errcode = 'P0002';
    end if;
    insert into public.daily_challenges (user_id, local_date, level, position, question_id, question_version)
    select uid, p_local_date, p_level, x.ord::smallint, q.id, q.current_version
    from unnest(p_question_ids) with ordinality as x(qid, ord)
    join public.questions q on q.id = x.qid
    on conflict (user_id, local_date, level, position) do nothing;
  end if;
  return query select * from public.daily_challenges
    where user_id = uid and local_date = p_local_date and level = p_level order by position;
end $$;

-- Mesmas regras de 20261022000003, exigindo exercício de dia anterior liberado hoje.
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
    if dc.local_date < public.user_today(uid) and dc.status <> 'completed' and not (public.is_premium(uid) or public.is_admin())
       and not exists (select 1 from public.past_exercise_unlocks
                       where user_id = uid and used_on = public.past_quota_day(uid) and challenge_id = dc.id) then
      raise exception 'Libere este exercício de dias anteriores antes de responder. Com o Premium não há limite.'
        using errcode = 'P0001', hint = 'premium_required';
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

-- LGPD: a exportação inclui o registro novo.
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
    'past_exercise_unlocks', (select coalesce(jsonb_agg(to_jsonb(x)), '[]') from public.past_exercise_unlocks x where user_id = auth.uid()),
    'exported_at', now());
$$;

revoke execute on function public.past_quota_day(uuid), public.past_quota_used(uuid), public.get_past_quota(), public.unlock_past_exercise(uuid) from public, anon;
revoke execute on function public.past_quota_day(uuid), public.past_quota_used(uuid) from authenticated;
grant execute on function public.get_past_quota(), public.unlock_past_exercise(uuid) to authenticated;
