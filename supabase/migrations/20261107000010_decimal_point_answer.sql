-- Leitura de respostas, espelhando src/domain/answers.ts:
-- - aceita "R$" no começo e "reais"/"real"/"%" no fim, e decimal sem zero (",5" e ".5");
-- - "2.125" é lido como milhar (2125); se a resposta esperada tem casas decimais, o ponto também vale
--   como decimal.
create or replace function public.parse_numeric(raw text) returns numeric
language plpgsql immutable set search_path = '' as $$
declare
  s text;
  m text[];
  den numeric;
  v numeric;
begin
  s := btrim(regexp_replace(coalesce(raw, ''), '\s+', ' ', 'g'));
  s := btrim(regexp_replace(regexp_replace(s, '^[Rr]\$ ?', ''), ' ?(%|reais|real)$', '', 'i'));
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
  if s !~ '^-?(\d+(\.\d+)?|\.\d+)$' then return null; end if;
  return s::numeric;
end $$;

create or replace function public.check_answer(spec jsonb, input text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  n numeric;
  v numeric;
  tol numeric;
  s text;
begin
  if spec ->> 'kind' = 'choice' then
    return input = spec ->> 'correctOptionId';
  end if;
  n := public.parse_numeric(input);
  if n is null then return false; end if;
  v := (spec ->> 'value')::numeric;
  tol := coalesce((spec ->> 'tolerance')::numeric, 0.000001);
  if abs(n - v) <= tol then return true; end if;
  s := btrim(regexp_replace(coalesce(input, ''), '\s+', ' ', 'g'));
  s := btrim(regexp_replace(regexp_replace(s, '^[Rr]\$ ?', ''), ' ?(%|reais|real)$', '', 'i'));
  return v <> trunc(v) and s ~ '^-?\d{1,3}\.\d{3}$' and abs(s::numeric - v) <= tol;
end $$;
