-- Testes do banco (pgTAP). Rodar com: npm run test:db  (requer `npx supabase start`).
-- Usuários fictícios criados dentro da transação e descartados no rollback.
begin;
create extension if not exists pgtap with schema extensions;
select plan(121);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'ana.ficticia@exemplo.test', '{"display_name":"Ana (fictícia)","timezone":"America/Sao_Paulo"}'),
  ('22222222-2222-2222-2222-222222222222', 'bruno.ficticio@exemplo.test', '{"timezone":"Fuso/Invalido"}'),
  ('33333333-3333-3333-3333-333333333333', 'admin.ficticio@exemplo.test', '{}');
insert into public.admins (user_id) values ('33333333-3333-3333-3333-333333333333');

select is((select count(*)::int from public.profiles where id in (
  '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333')), 3, 'gatilho cria perfis');
select is((select timezone from public.profiles where id = '22222222-2222-2222-2222-222222222222'), 'America/Sao_Paulo', 'fuso inválido no cadastro cai no padrão');
select is((select count(*)::int from public.notification_prefs where user_id in (
  '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333')), 3,
  'gatilho cria preferências de notificação');

-- correção no servidor = mesma regra do cliente
select is(public.parse_numeric('1.000,5'), 1000.5, 'parse 1.000,5');
select is(public.parse_numeric('3/4'), 0.75, 'parse 3/4');
select is(public.parse_numeric('1 1/2'), 1.5, 'parse 1 1/2');
select is(public.parse_numeric('0.250'), 0.25, 'parse 0.250');
select is(public.parse_numeric('1/0'), null, 'divisão por zero é inválida');
select ok(public.check_answer('{"kind":"numeric","value":0.8333333333333334,"tolerance":0.001}', '5/6'), 'tolerância');
select ok(not public.check_answer('{"kind":"choice","correctOptionId":"b"}', 'a'), 'alternativa errada');
select ok(public.check_answer('{"kind":"numeric","value":2.125}', '2.125'), 'ponto decimal aceito quando a resposta tem decimais');
select ok(public.check_answer('{"kind":"numeric","value":2125}', '2.125'), 'ponto de milhar continua aceito');
select ok(not public.check_answer('{"kind":"numeric","value":1234.567}', '1.234.567'), 'vários pontos não viram decimal');
select is(public.parse_numeric('R$ 896'), 896::numeric, 'aceita R$ no começo');
select is(public.parse_numeric('896 reais'), 896::numeric, 'aceita reais no fim');
select is(public.parse_numeric('R$ 1.250,50'), 1250.5, 'R$ com milhar e centavos');
select is(public.parse_numeric('.5'), 0.5, 'decimal sem zero com ponto');
select is(public.parse_numeric(',5'), 0.5, 'decimal sem zero com vírgula');
select is(public.parse_numeric('R$ abc'), null, 'texto continua inválido');
select ok(not public.check_answer('{"kind":"numeric","value":2}', '2.000'), '2.000 segue lido como milhar');

-- ---------------------------------------------------------------- como Ana
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

select is((select count(*)::int from public.claim_daily_set(public.user_today(), 1::smallint, array['f-cont-1', 'f-comp-1', 'f-op-1'])), 3,
  'reivindica os 3 exercícios do nível 1');
select is((select question_id from public.claim_daily_set(public.user_today(), 1::smallint, array['b-dec-1', 'b-frac-1', 'b-frac-2']) where position = 1),
  'f-cont-1', 'segunda reivindicação devolve o mesmo conjunto');
select is((select count(*)::int from public.daily_challenges), 3, 'um único conjunto por (dia, nível)');
select throws_ok($$ select public.claim_daily_set(public.user_today() + 1, 1::smallint, array['f-cont-1', 'f-comp-1', 'f-op-1']) $$,
  '22023', null, 'data futura recusada');
select throws_ok($$ select public.claim_daily_set(public.user_today() - 1, 2::smallint, array['a-eq-1', 'b-dec-1', 'b-frac-1']) $$,
  'P0002', null, 'questão de outro nível recusada');
select is((select count(*)::int from public.claim_daily_set(public.user_today() - 3, 2::smallint, array['b-dec-1', 'b-frac-1', 'b-pct-1'])), 3,
  'permite fazer dias anteriores');
select throws_ok($$ insert into public.daily_challenges (user_id, local_date, level, position, question_id, question_version)
  values ('11111111-1111-1111-1111-111111111111', current_date + 1, 1, 1, 'f-cont-1', 1) $$, '42501', null, 'inserção direta bloqueada pela RLS');
select is_empty($$ select * from public.question_answers $$, 'gabaritos invisíveis ao usuário');
select throws_ok($$ select public.claim_daily_reflection('nao-existe') $$, 'P0002', null, 'reflexão inexistente/não aprovada é recusada');
select is((public.claim_daily_reflection('socrates-vida-examinada')).reflection_id, 'socrates-vida-examinada', 'reivindica reflexão');

select is(public.submit_attempt('aaaaaaaa-0000-0000-0000-000000000001', 'f-cont-1', '9', 1, 'daily', (select id from public.daily_challenges where level = 1 and position = 1)) - 'attemptId',
  '{"correct": true, "countedForDaily": true}'::jsonb,
  'resposta corrigida no servidor, sem revelar gabarito nem resolução');
select is(public.submit_attempt('aaaaaaaa-0000-0000-0000-000000000001', 'f-cont-1', '9', 1, 'daily', (select id from public.daily_challenges where level = 1 and position = 1)) ->> 'attemptId',
  (select id::text from public.attempts), 'mesma chave de idempotência devolve a mesma tentativa');
select is((select count(*)::int from public.attempts), 1, 'sem tentativa duplicada');
select is(public.submit_attempt('aaaaaaaa-0000-0000-0000-000000000002', 'f-cont-1', '10', 0, 'daily', (select id from public.daily_challenges where level = 1 and position = 1)) ->> 'countedForDaily',
  'false', 'nova tentativa vira prática');
select is((select correct from public.daily_challenges where id = (select id from public.daily_challenges where level = 1 and position = 1)), true, 'resultado original preservado');
select is(public.get_set_review(public.user_today(), 1::smallint), null, 'resolução bloqueada antes dos 3 exercícios');
select lives_ok($$ select public.submit_attempt('aaaaaaaa-0000-0000-0000-000000000003', 'f-comp-1', 'a', 0, 'daily',
  (select id from public.daily_challenges where level = 1 and position = 2)) $$, 'responde o exercício 2 (errado)');
select lives_ok($$ select public.submit_attempt('aaaaaaaa-0000-0000-0000-000000000004', 'f-op-1', '760', 0, 'daily',
  (select id from public.daily_challenges where level = 1 and position = 3)) $$, 'responde o exercício 3');
select is(jsonb_path_query_array(public.get_set_review(public.user_today(), 1::smallint), '$[*].correct'), '[true, false, true]'::jsonb,
  'resolução liberada após os 3, com o resultado de cada um');
select is(public.get_set_review(public.user_today(), 1::smallint) -> 1 ->> 'correctAnswer', '4.380', 'gabarito exibido na resolução');

select is(public.is_premium(), false, 'conta nova está no plano gratuito');
select throws_ok($$ select public.claim_daily_set(public.user_today(), 3::smallint, array['i-razao-1', 'i-r3-1', 'i-pot-1']) $$,
  'P0001', null, 'plano gratuito: segundo conjunto no mesmo dia recusado');
select throws_ok($$ insert into public.subscriptions (user_id) values ('11111111-1111-1111-1111-111111111111') $$,
  '42501', null, 'usuário não se dá Premium');
insert into public.notes (user_id, reflection_id, text) values ('11111111-1111-1111-1111-111111111111', 'socrates-vida-examinada', 'Anotação privada fictícia');
select throws_ok($$ update public.notes set favorite = true $$, '42501', null, 'plano gratuito não favorita anotação');
select throws_ok($$ insert into public.favorites (user_id, reflection_id) values ('11111111-1111-1111-1111-111111111111', 'socrates-vida-examinada') $$,
  '42501', null, 'plano gratuito não favorita reflexão');
select lives_ok($$ select public.mark_reflection((select id from public.daily_reflections), 'completed') $$, 'conclui reflexão sem anotação obrigatória');
select throws_ok($$ update public.profiles set timezone = 'Marte/Base' $$, '22023', null, 'fuso inválido rejeitado');

-- Dias anteriores no plano gratuito: 3 exercícios por dia local (o conjunto de hoje - 3 foi criado acima).
select throws_ok($$ select public.submit_attempt('aaaaaaaa-0000-0000-0000-000000000005', 'b-dec-1', '1', 0, 'daily',
  (select id from public.daily_challenges where local_date = public.user_today() - 3 and position = 1)) $$,
  'P0001', null, 'dia anterior sem liberar: resposta recusada');
select is(jsonb_array_length(public.unlock_past_exercise((select id from public.daily_challenges where local_date = public.user_today() - 3 and position = 1)) -> 'unlocked'),
  1, 'liberar gasta 1 do saldo');
select is(jsonb_array_length(public.unlock_past_exercise((select id from public.daily_challenges where local_date = public.user_today() - 3 and position = 1)) -> 'unlocked'),
  1, 'liberar de novo não gasta');
select lives_ok($$ select public.submit_attempt('aaaaaaaa-0000-0000-0000-000000000006', 'b-dec-1', '1', 0, 'daily',
  (select id from public.daily_challenges where local_date = public.user_today() - 3 and position = 1)) $$, 'exercício liberado aceita resposta');
select throws_ok($$ insert into public.past_exercise_unlocks (user_id, used_on, challenge_id) values ('11111111-1111-1111-1111-111111111111', public.user_today(),
  (select id from public.daily_challenges where local_date = public.user_today() - 3 and position = 2)) $$, '42501', null, 'saldo não é gravado direto (RLS)');
select is((select count(*)::int from public.claim_daily_set(public.user_today() - 2, 2::smallint, array['b-dec-1', 'b-frac-1', 'b-pct-1'])), 3, 'segundo dia anterior');
select lives_ok($$ select public.unlock_past_exercise((select id from public.daily_challenges where local_date = public.user_today() - 2 and position = 1)) $$, 'libera exercício do segundo dia');
select is((select count(*)::int from public.claim_daily_set(public.user_today() - 1, 2::smallint, array['b-dec-1', 'b-frac-1', 'b-pct-1'])), 3, 'terceiro dia anterior');
select is(jsonb_array_length(public.unlock_past_exercise((select id from public.daily_challenges where local_date = public.user_today() - 1 and position = 1)) -> 'unlocked'),
  3, 'três dias diferentes gastam o saldo inteiro');
select throws_ok($$ select public.unlock_past_exercise((select id from public.daily_challenges where local_date = public.user_today() - 3 and position = 2)) $$,
  'P0001', null, 'saldo esgotado: quarto exercício recusado');
select throws_ok($$ select public.claim_daily_set(public.user_today() - 4, 2::smallint, array['b-dec-1', 'b-frac-1', 'b-pct-1']) $$,
  'P0001', null, 'saldo esgotado: quarto dia recusado');

-- ---------------------------------------------------------------- como Bruno (outro usuário)
set local request.jwt.claims = '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}';
select is_empty($$ select * from public.notes $$, 'não lê anotações de outra conta');
select is_empty($$ select * from public.daily_challenges $$, 'não lê desafios de outra conta');
select is_empty($$ select * from public.attempts $$, 'não lê tentativas de outra conta');
select is((select count(*)::int from public.profiles), 1, 'vê apenas o próprio perfil');
update public.notes set text = 'alterado por outra conta'; -- RLS: afeta 0 linhas (conferido no fim)
select throws_ok($$ insert into public.notes (user_id, reflection_id, text) values ('11111111-1111-1111-1111-111111111111', 'socrates-vida-examinada', 'x') $$,
  '42501', null, 'não grava anotação em nome de outra conta');
select throws_ok($$ select public.submit_attempt('bbbbbbbb-0000-0000-0000-000000000001', 'f-cont-1', '9', 0, 'daily',
  (select id from public.daily_challenges where user_id = '11111111-1111-1111-1111-111111111111' limit 1)) $$, '42501', null, 'não responde desafio alheio');
select is(public.get_set_review((select public.user_today()), 1::smallint), null, 'não vê a resolução do conjunto alheio');
select throws_ok($$ select public.admin_set_status('question', 'f-cont-1', 'archived') $$, '42501', null, 'usuário comum não administra conteúdo');
select throws_ok($$ insert into public.admins (user_id) values ('22222222-2222-2222-2222-222222222222') $$, '42501', null, 'não se promove a admin');

-- Enunciados e correção de dias anteriores no plano gratuito (Bruno não tem nenhum exercício até aqui).
select is((select q ->> 'statement' from jsonb_array_elements(public.get_content() -> 'questions') q where q ->> 'id' = 'b-frac-1'), '', 'banco: enunciado oculto no get_content');
select is((select q -> 'hints' from jsonb_array_elements(public.get_content() -> 'questions') q where q ->> 'id' = 'b-frac-1'), '[]'::jsonb, 'banco: dicas ocultas no get_content');
select is_empty($$ select * from public.question_versions where question_id = 'b-frac-1' $$, 'banco: leitura direta de question_versions bloqueada');
select isnt((select q ->> 'statement' from jsonb_array_elements(public.get_content() -> 'questions') q where q ->> 'id' = 'f-comp-1'), '', 'questão do diagnóstico continua com enunciado');
select lives_ok($$ select public.submit_attempt('bbbbbbbb-0000-0000-0000-000000000002', 'f-comp-1', 'd', 0, 'diagnostic') $$, 'diagnóstico corrige a própria questão');
select throws_ok($$ select public.submit_attempt('bbbbbbbb-0000-0000-0000-000000000003', 'b-frac-1', '1', 0, 'diagnostic') $$, '42501', null, 'diagnóstico não corrige questão de fora');
select throws_ok($$ select public.submit_attempt('bbbbbbbb-0000-0000-0000-000000000004', 'b-frac-1', '1', 0, 'practice') $$, '42501', null, 'prática não corrige questão não liberada');
select is((select count(*)::int from public.claim_daily_set(public.user_today(), 1::smallint, array['f-cont-1', 'f-comp-1', 'f-op-1'])), 3, 'reivindica o conjunto de hoje');
select isnt((select q ->> 'statement' from jsonb_array_elements(public.get_content() -> 'questions') q where q ->> 'id' = 'f-op-1'), '', 'exercício de hoje tem enunciado');
select is((select count(*)::int from public.claim_daily_set(public.user_today() - 1, 2::smallint, array['b-frac-1', 'b-pct-1', 'b-dec-1'])), 3, 'reivindicar dia anterior não mostra enunciado');
select is((select q ->> 'statement' from jsonb_array_elements(public.get_content() -> 'questions') q where q ->> 'id' = 'b-frac-1'), '', 'dia anterior não liberado: enunciado oculto');
select lives_ok($$ select public.unlock_past_exercise((select id from public.daily_challenges where question_id = 'b-frac-1')) $$, 'libera o exercício 1');
select isnt((select q ->> 'statement' from jsonb_array_elements(public.get_content() -> 'questions') q where q ->> 'id' = 'b-frac-1'), '', 'liberado hoje: enunciado disponível');
select lives_ok($$ select public.submit_attempt('bbbbbbbb-0000-0000-0000-000000000005', 'b-frac-1', '1', 0, 'practice') $$, 'liberado hoje: prática corrige');
select is((select q ->> 'statement' from jsonb_array_elements(public.get_content() -> 'questions') q where q ->> 'id' = 'b-pct-1'), '', 'outro exercício do mesmo dia segue oculto');
select lives_ok($$ select public.unlock_past_exercise((select id from public.daily_challenges where question_id = 'b-pct-1')) $$, 'libera o exercício 2');
select lives_ok($$ select public.submit_attempt('bbbbbbbb-0000-0000-0000-000000000006', 'b-pct-1', '79', 0, 'daily',
  (select id from public.daily_challenges where question_id = 'b-pct-1')) $$, 'conclui o exercício 2');
reset role; -- o saldo vira de dia sem esperar a meia-noite
update public.past_exercise_unlocks set used_on = used_on - 1 where user_id = '22222222-2222-2222-2222-222222222222';
set local role authenticated;
select is((select q ->> 'statement' from jsonb_array_elements(public.get_content() -> 'questions') q where q ->> 'id' = 'b-frac-1'), '', 'liberação de ontem não vale hoje');
select isnt((select q ->> 'statement' from jsonb_array_elements(public.get_content() -> 'questions') q where q ->> 'id' = 'b-pct-1'), '', 'concluído continua com enunciado');

-- ---------------------------------------------------------------- como admin
set local request.jwt.claims = '{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}';
select is_empty($$ select * from public.notes $$, 'nem admin lê anotações privadas');
select is(public.admin_save_question('{"id":"t-admin-1","topicId":"fundamentos.contagem","difficulty":1,"statement":"Quanto é 2 + 2?","hints":["Conte nos dedos."],"answer":{"kind":"numeric","value":4},"explanation":["2 + 2 = 4."]}'),
  't-admin-1', 'admin cria questão');
select is((select status::text from public.questions where id = 't-admin-1'), 'review', 'questão nova entra em revisão');
select lives_ok($$ select public.admin_save_reflection('{"id":"t-sem-local","title":"Teste","body":"Corpo","quoteKind":"literal","quote":"Uma frase.","author":"Autor Fictício","area":"filosofia","context":"c","explanation":"e","sources":[{"workTitle":"Obra Fictícia"}]}') $$,
  'admin salva rascunho de citação');
set constraints all immediate;
select throws_ok($$ select public.admin_set_status('reflection', 't-sem-local', 'approved') $$, '23514', null,
  'citação literal sem localização da passagem não pode ser publicada');
select ok((select count(*) from public.audit_log where entity = 'questions' and entity_id = 't-admin-1') > 0, 'alteração administrativa auditada');
select isnt((select q ->> 'statement' from jsonb_array_elements(public.get_content() -> 'questions') q where q ->> 'id' = 'b-frac-1'), '', 'admin vê todos os enunciados');
select is(public.admin_set_plan('ana.ficticia@exemplo.test', true), '11111111-1111-1111-1111-111111111111'::uuid, 'admin concede Premium por e-mail');

set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select is((select text from public.notes), 'Anotação privada fictícia', 'anotação não foi alterada por outra conta');

-- Premium concedido pelo admin (acima): limite liberado e anotação favorita permitida.
select is(public.is_premium(), true, 'Premium ativo');
select is((select count(*)::int from public.claim_daily_set(public.user_today(), 3::smallint, array['i-razao-1', 'i-r3-1', 'i-pot-1'])), 3,
  'Premium faz mais de 3 exercícios no dia');
select lives_ok($$ select public.submit_attempt('aaaaaaaa-0000-0000-0000-000000000007', 'b-frac-1', '1', 0, 'daily',
  (select id from public.daily_challenges where local_date = public.user_today() - 3 and position = 2)) $$, 'Premium responde dia anterior sem saldo');
select isnt((select q ->> 'statement' from jsonb_array_elements(public.get_content() -> 'questions') q where q ->> 'id' = 'b-pct-1'), '', 'Premium vê todos os enunciados');
select lives_ok($$ select public.submit_attempt('aaaaaaaa-0000-0000-0000-000000000008', 'b-pct-1', '1', 0, 'practice') $$, 'Premium pratica qualquer questão');
select lives_ok($$ update public.notes set favorite = true $$, 'Premium favorita anotação');
select is((select favorite from public.notes), true, 'anotação marcada como favorita');
select lives_ok($$ insert into public.favorites (user_id, reflection_id) values ('11111111-1111-1111-1111-111111111111', 'socrates-vida-examinada') $$,
  'Premium favorita reflexão');

-- ---------------------------------------------------------------- troca de fuso (Carla, plano gratuito)
-- Etc/GMT+12 e Pacific/Kiritimati têm 26 h de diferença: as datas nunca coincidem.
reset role;
insert into auth.users (id, email, raw_user_meta_data) values ('44444444-4444-4444-4444-444444444444', 'carla.ficticia@exemplo.test', '{"timezone":"Etc/GMT+12"}');
insert into public.push_tokens (user_id, platform, token) values ('44444444-4444-4444-4444-444444444444', 'web', 'token-ficticio');
set local role authenticated;
set local request.jwt.claims = '{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}';
update public.profiles set previous_timezone = 'Pacific/Kiritimati', timezone_changed_at = now();
select is((select previous_timezone from public.profiles), null, 'cliente não grava o fuso anterior');
select is((select timezone_changed_at from public.profiles), null, 'cliente não grava a data da troca');
select is(public.user_today(), (now() at time zone 'Etc/GMT+12')::date, 'sem troca: vale o fuso atual');
select lives_ok($$ update public.profiles set timezone = 'Pacific/Kiritimati' $$, 'primeira troca aceita');
select is((select timezone from public.profiles), 'Pacific/Kiritimati', 'perfil guarda o novo fuso');
select is((select previous_timezone from public.profiles), 'Etc/GMT+12', 'perfil guarda o fuso anterior');
select is(public.user_today(), (now() at time zone 'Etc/GMT+12')::date, 'nas 24 h: o dia segue o fuso anterior');
select throws_ok($$ select public.claim_daily_set((now() at time zone 'Pacific/Kiritimati')::date, 1::smallint, array['f-cont-1', 'f-comp-1', 'f-op-1']) $$, '22023', null, 'nas 24 h: o novo fuso não abre amanhã');
select throws_ok($$ update public.profiles set timezone = 'Europe/Lisbon' $$, 'P0001', null, 'segunda troca em 24 h recusada');
update public.profiles set previous_timezone = 'Pacific/Kiritimati', timezone_changed_at = now() - interval '2 days';
select is(public.user_today(), (now() at time zone 'Etc/GMT+12')::date, 'cliente não encurta a janela nem troca o fuso anterior');
reset role;
select is((select local_date from public.notification_batch() where user_id = '44444444-4444-4444-4444-444444444444'), (now() at time zone 'Pacific/Kiritimati')::date, 'lembretes seguem o novo fuso de imediato');
set local role authenticated;
reset role; -- 24 h depois, sem esperar
alter table public.profiles disable trigger profiles_validate;
update public.profiles set timezone_changed_at = now() - interval '25 hours' where id = '44444444-4444-4444-4444-444444444444';
alter table public.profiles enable trigger profiles_validate;
set local role authenticated;
select is(public.user_today(), (now() at time zone 'Pacific/Kiritimati')::date, 'depois de 24 h: vale o novo fuso');
select is((select count(*)::int from public.claim_daily_set((now() at time zone 'Pacific/Kiritimati')::date - 1, 2::smallint, array['b-frac-1', 'b-pct-1', 'b-dec-1'])), 3, 'conjunto de ontem no novo fuso');
select lives_ok($$ update public.profiles set timezone = 'Etc/GMT+12' $$, 'depois de 24 h: nova troca aceita');
select is(public.user_today(), (now() at time zone 'Pacific/Kiritimati')::date, 'voltar o relógio não muda o dia nas 24 h');
select is((select q ->> 'statement' from jsonb_array_elements(public.get_content() -> 'questions') q where q ->> 'id' = 'b-frac-1'), '', 'voltar o relógio não transforma ontem em hoje: enunciado oculto');
select throws_ok($$ select public.submit_attempt('cccccccc-0000-0000-0000-000000000001', 'b-frac-1', '1', 0, 'daily',
  (select id from public.daily_challenges where question_id = 'b-frac-1')) $$, 'P0001', null, 'voltar o relógio não dispensa Liberar');

select ok(pg_get_functiondef('public.claim_daily_set(date, smallint, text[])'::regprocedure) ~ 'from public\.profiles where id = uid for update', 'claim_daily_set trava o perfil antes de contar');

select * from finish();
rollback;
