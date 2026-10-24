-- Três exercícios por dia para cada nível (1–7), escolhido na tela inicial; dias anteriores podem
-- ser feitos depois. O gabarito e a resolução só aparecem quando os três do conjunto foram respondidos.

alter table public.daily_challenges
  add column level smallint check (level between 1 and 20),
  add column position smallint check (position between 1 and 3);

update public.daily_challenges d
set level = t.level_id, position = 1
from public.questions q join public.math_topics t on t.id = q.topic_id
where q.id = d.question_id;

alter table public.daily_challenges
  alter column level set not null,
  alter column position set not null,
  drop constraint daily_challenges_user_id_local_date_key,
  add constraint daily_challenges_set_key unique (user_id, local_date, level, position);

drop function public.claim_daily_challenge(text, text);
drop function public.get_daily_result(uuid);

-- Reivindica o conjunto (data, nível). Idempotente: se já existe, devolve o existente.
create or replace function public.claim_daily_set(p_local_date date, p_level smallint, p_question_ids text[])
returns setof public.daily_challenges
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := public.require_user();
  today date := public.user_today(uid);
begin
  if p_local_date > today or p_local_date < today - 365 then
    raise exception 'data fora do intervalo permitido' using errcode = '22023';
  end if;
  if not exists (select 1 from public.daily_challenges where user_id = uid and local_date = p_local_date and level = p_level) then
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

-- Resultado de uma resposta: só diz se acertou. A resolução vem em get_set_review.
create or replace function public.attempt_result(a public.attempts) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('attemptId', a.id, 'correct', a.correct, 'countedForDaily', a.kind = 'daily' and not a.is_practice);
$$;

-- Gabaritos e resoluções do conjunto, liberados apenas quando os 3 foram respondidos.
create or replace function public.get_set_review(p_local_date date, p_level smallint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := public.require_user();
begin
  if (select count(*) filter (where status = 'completed') from public.daily_challenges
      where user_id = uid and local_date = p_local_date and level = p_level) < 3 then
    return null;
  end if;
  return (
    select jsonb_agg(jsonb_build_object(
      'position', d.position, 'questionId', d.question_id, 'statement', v.statement, 'answer', a.answer,
      'correct', d.correct, 'correctAnswer', public.format_answer(ans.answer, v.options),
      'explanation', to_jsonb(ans.explanation), 'alternativeMethod', ans.alternative_method) order by d.position)
    from public.daily_challenges d
    join public.attempts a on a.daily_id = d.id and not a.is_practice
    join public.question_versions v on v.question_id = d.question_id and v.version = d.question_version
    join public.question_answers ans on ans.question_id = d.question_id and ans.version = d.question_version
    where d.user_id = uid and d.local_date = p_local_date and d.level = p_level
  );
end $$;

-- Para lembretes, a matemática do dia conta como feita quando 3 exercícios foram respondidos.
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
    (select count(*) from public.daily_challenges c where c.user_id = p.id and c.local_date = l.d and c.status = 'completed') >= 3,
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

revoke execute on function public.claim_daily_set(date, smallint, text[]), public.get_set_review(date, smallint) from public, anon;
grant execute on function public.claim_daily_set(date, smallint, text[]), public.get_set_review(date, smallint) to authenticated;
