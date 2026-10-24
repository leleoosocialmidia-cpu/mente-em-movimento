-- Plano Premium: mais de 3 exercícios por dia e anotações favoritas.
-- O plano fica numa tabela própria, que o usuário não consegue alterar (só admin / service_role),
-- para não ser possível "se dar" Premium editando o próprio perfil.

create table public.subscriptions (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  plan text not null default 'premium' check (plan = 'premium'),
  expires_at timestamptz, -- null = sem data de término
  source text not null default 'admin' check (source in ('admin', 'store', 'payment')),
  updated_at timestamptz not null default now()
);
alter table public.subscriptions enable row level security;
create policy own_subscription on public.subscriptions for select to authenticated using (user_id = auth.uid() or public.is_admin());
create trigger subscriptions_audit after insert or update or delete on public.subscriptions for each row execute function public.audit();

create or replace function public.is_premium(p_user uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.subscriptions s where s.user_id = p_user and (s.expires_at is null or s.expires_at > now()));
$$;

-- Limite do plano gratuito: um conjunto (3 exercícios) por data.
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
    if not public.is_premium(uid) and exists (select 1 from public.daily_challenges where user_id = uid and local_date = p_local_date) then
      raise exception 'No plano gratuito você faz 3 exercícios por dia. Assine o Premium para fazer mais.'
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

-- Anotações favoritas: só Premium pode marcar (desmarcar é sempre permitido).
alter table public.notes add column favorite boolean not null default false;

create or replace function public.notes_premium_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.favorite and (tg_op = 'INSERT' or not old.favorite) and auth.uid() is not null and not public.is_premium(auth.uid()) then
    raise exception 'Favoritar anotações é um recurso do plano Premium.' using errcode = '42501', hint = 'premium_required';
  end if;
  return new;
end $$;
create trigger notes_premium_guard before insert or update on public.notes
  for each row execute function public.notes_premium_guard();

-- Admin concede/retira Premium por e-mail (até existir integração de pagamento).
create or replace function public.admin_set_plan(p_email text, p_premium boolean, p_expires_at timestamptz default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  target uuid;
begin
  perform public.require_admin();
  select id into target from auth.users where lower(email) = lower(btrim(p_email));
  if target is null then raise exception 'usuário não encontrado' using errcode = 'P0002'; end if;
  if p_premium then
    insert into public.subscriptions (user_id, expires_at) values (target, p_expires_at)
    on conflict (user_id) do update set expires_at = excluded.expires_at, updated_at = now();
  else
    delete from public.subscriptions where user_id = target;
  end if;
  return target;
end $$;

revoke execute on function public.is_premium(uuid), public.claim_daily_set(date, smallint, text[]), public.admin_set_plan(text, boolean, timestamptz) from public, anon;
grant execute on function public.is_premium(uuid), public.claim_daily_set(date, smallint, text[]), public.admin_set_plan(text, boolean, timestamptz) to authenticated;
