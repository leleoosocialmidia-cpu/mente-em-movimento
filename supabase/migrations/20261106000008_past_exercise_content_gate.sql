-- Plano gratuito: enunciado e correção de exercício de dia anterior só depois de liberar (ou concluir).
-- Vale para quem chama a API direto: fecha get_content, a leitura de question_versions e os modos
-- diagnostic e practice de submit_attempt.

-- Mesma regra de pickDiagnostic (src/app/diagnostic.tsx): por nível, a manual mais fácil; empate pelo id.
create or replace function public.diagnostic_question_ids() returns setof text
language sql stable security definer set search_path = '' as $$
  select distinct on (t.level_id) q.id
  from public.questions q join public.math_topics t on t.id = q.topic_id
  where q.status = 'approved' and q.source = 'manual'
  order by t.level_id, q.difficulty, q.id collate "C";
$$;

-- Questões cujo enunciado o usuário pode ler. O banco inteiro fica fora: qualquer questão dele pode virar
-- exercício de dia anterior, e o conjunto novo é escolhido só com os metadados de public.questions.
create or replace function public.readable_question_ids() returns setof text
language sql stable security definer set search_path = '' as $$
  select q.id from public.questions q
  where q.status = 'approved' and (
    public.is_premium(auth.uid()) or public.is_admin()
    or q.id in (select public.diagnostic_question_ids())
    or q.id in (
      select d.question_id from public.daily_challenges d
      where d.user_id = auth.uid() and (
        d.local_date >= public.user_today(auth.uid()) or d.status = 'completed'
        or exists (select 1 from public.past_exercise_unlocks u
                   where u.user_id = d.user_id and u.used_on = public.past_quota_day(d.user_id) and u.challenge_id = d.id))));
$$;

revoke execute on function public.diagnostic_question_ids(), public.readable_question_ids() from public, anon;
revoke execute on function public.diagnostic_question_ids() from authenticated;
grant execute on function public.readable_question_ids() to authenticated;

drop policy versions_read on public.question_versions;
create policy versions_read on public.question_versions for select to authenticated using (
  public.is_admin() or question_id in (select public.readable_question_ids()));

-- Mesmas regras de 20261022000003; a RLS acima esconde o enunciado sem tirar a questão da lista.
create or replace function public.get_content() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'levels', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'slug', l.slug, 'name', l.name, 'description', l.description) order by l.id) from public.math_levels l), '[]'),
    'topics', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'levelId', t.level_id, 'unit', t.unit, 'name', t.name, 'objectives', to_jsonb(t.objectives)) order by t.level_id, t.position) from public.math_topics t), '[]'),
    'questions', coalesce((select jsonb_agg(jsonb_build_object(
        'id', q.id, 'version', q.current_version, 'topicId', q.topic_id, 'difficulty', q.difficulty,
        'statement', coalesce(v.statement, ''), 'options', v.options, 'hints', coalesce(to_jsonb(v.hints), '[]'), 'status', q.status, 'source', q.source))
      from public.questions q left join public.question_versions v on v.question_id = q.id and v.version = q.current_version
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

-- Mesmas regras de 20261106000007, limitando diagnostic e practice ao que cada modo cobre.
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
    if (p_kind = 'diagnostic' and p_question_id not in (select public.diagnostic_question_ids()))
       or (p_kind = 'practice' and p_question_id not in (select public.readable_question_ids())) then
      raise exception 'questão fora deste modo' using errcode = '42501';
    end if;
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
