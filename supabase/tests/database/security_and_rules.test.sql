-- Testes do banco (pgTAP). Rodar com: npm run test:db  (requer `npx supabase start`).
-- Usuários fictícios criados dentro da transação e descartados no rollback.
begin;
create extension if not exists pgtap with schema extensions;
select plan(71);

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
select is(public.admin_set_plan('ana.ficticia@exemplo.test', true), '11111111-1111-1111-1111-111111111111'::uuid, 'admin concede Premium por e-mail');

set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select is((select text from public.notes), 'Anotação privada fictícia', 'anotação não foi alterada por outra conta');

-- Premium concedido pelo admin (acima): limite liberado e anotação favorita permitida.
select is(public.is_premium(), true, 'Premium ativo');
select is((select count(*)::int from public.claim_daily_set(public.user_today(), 3::smallint, array['i-razao-1', 'i-r3-1', 'i-pot-1'])), 3,
  'Premium faz mais de 3 exercícios no dia');
select lives_ok($$ select public.submit_attempt('aaaaaaaa-0000-0000-0000-000000000007', 'b-frac-1', '1', 0, 'daily',
  (select id from public.daily_challenges where local_date = public.user_today() - 3 and position = 2)) $$, 'Premium responde dia anterior sem saldo');
select lives_ok($$ update public.notes set favorite = true $$, 'Premium favorita anotação');
select is((select favorite from public.notes), true, 'anotação marcada como favorita');
select lives_ok($$ insert into public.favorites (user_id, reflection_id) values ('11111111-1111-1111-1111-111111111111', 'socrates-vida-examinada') $$,
  'Premium favorita reflexão');

select * from finish();
rollback;
