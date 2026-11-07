-- O fuso é livre, mas não pode abrir "amanhã" nem transformar ontem em "hoje": uma troca a cada 24 h, e
-- durante essas 24 h o dia do servidor (saldo, exercícios, liberação) segue o fuso anterior.
-- Lembretes (notification_batch) leem profiles.timezone e seguem o novo fuso de imediato.

alter table public.profiles
  add column previous_timezone text,
  add column timezone_changed_at timestamptz;

-- Os dois campos novos só mudam aqui: o que o cliente enviar neles é descartado.
create or replace function public.validate_profile() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'fuso horário inválido: %', new.timezone using errcode = '22023';
  end if;
  if tg_op = 'INSERT' then
    new.previous_timezone := null;
    new.timezone_changed_at := null;
    return new;
  end if;
  new.previous_timezone := old.previous_timezone;
  new.timezone_changed_at := old.timezone_changed_at;
  if new.timezone <> old.timezone then
    if old.timezone_changed_at > now() - interval '24 hours' then
      raise exception 'Você já trocou o fuso nas últimas 24 horas. Tente de novo depois desse prazo.' using errcode = 'P0001';
    end if;
    new.previous_timezone := old.timezone;
    new.timezone_changed_at := now();
  end if;
  return new;
end $$;

-- Sem listar os campos novos, atualizá-los sozinhos não passaria pelo gatilho.
drop trigger profiles_validate on public.profiles;
create trigger profiles_validate before insert or update of timezone, previous_timezone, timezone_changed_at on public.profiles
  for each row execute function public.validate_profile();

create or replace function public.user_today(p_user uuid default auth.uid()) returns date
language sql stable security definer set search_path = '' as $$
  select (now() at time zone coalesce(
    (select case when p.timezone_changed_at > now() - interval '24 hours' then p.previous_timezone else p.timezone end
     from public.profiles p where p.id = p_user), 'America/Sao_Paulo'))::date;
$$;
