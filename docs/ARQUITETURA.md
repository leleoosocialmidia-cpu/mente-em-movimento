# Arquitetura e decisões técnicas

## Visão geral

```
┌──────────── App (Expo SDK 58 · React Native · RN Web · Expo Router · TypeScript) ────────────┐
│ src/app (telas) → src/services (DailyService, stats, notificações) → src/data (Repository)    │
│                         ↑ usa                                                                │
│                  src/domain  (regras puras: datas/fusos, seleção diária, progressão,         │
│                  correção, notificações, integridade das fontes, geradores verificados)      │
└───────────────┬──────────────────────────────────────────────────────┬───────────────────────┘
       LocalRepository (demo)                                 SupabaseRepository
       AsyncStorage/localStorage                              supabase-js (chave pública)
                                                                        │ RLS + RPCs
┌───────────────────────────── Supabase (Postgres, Auth, Edge Functions) ─────────────────────┐
│ migrations: tabelas, unicidades, gatilhos de integridade, auditoria, RPCs SECURITY DEFINER  │
│ functions/send-notifications  ← pg_cron a cada 15 min (Web Push / Expo Push)                │
│ functions/generate-draft      ← admin; IA via camada DraftProvider; grava só rascunhos     │
│ functions/_shared/domain      ← cópia verificada de src/domain (mesmas regras do app)       │
└─────────────────────────────────────────────────────────────────────────────────────────────┘
```

## Decisões

| # | Decisão | Motivo |
|---|---|---|
| D1 | Stack proposta mantida (Expo + Router + RN Web + Supabase + Zod + Vitest) | Atende web/Android/iOS com um código; custo inicial zero; nenhuma limitação bloqueante encontrada. |
| D2 | Projeto único (sem monorepo) | Projeto individual; menos configuração. As regras ficam em `src/domain`, sem dependências, e são copiadas para as Edge Functions por script com teste de igualdade. |
| D3 | Interface `Repository` com dois adaptadores | Modo demonstração real (sem conta) e testes rápidos sem banco, com as mesmas garantias (unicidade diária, idempotência). |
| D4 | O cliente escolhe a questão/reflexão; o **banco** garante unicidade, aprovação e data | A heurística de seleção (TS) é testável e compartilhada; a integridade (um desafio por dia, só conteúdo aprovado, data no fuso do perfil calculada no servidor) é do Postgres. |
| D5 | Correção no servidor (`submit_attempt`); gabarito em tabela sem acesso ao usuário | O cliente nunca recebe a resposta antes de tentar; a lógica de `parse_numeric` espelha `answers.ts` e é testada nos dois lados. |
| D6 | Primeira resposta define o resultado do dia; as demais são "prática" | Permite revisar e tentar de novo sem alterar o registro original. Índice único parcial garante uma tentativa oficial por desafio. |
| D7 | Idempotência por chave gerada no cliente + `unique(user_id, idempotency_key)` | Repetição após falha de rede devolve o mesmo resultado. |
| D8 | Questões versionadas (`question_versions` imutáveis) | Editar cria nova versão e volta para revisão; histórico aponta para a versão respondida. |
| D9 | Publicação de reflexões guardada por gatilho de restrição (diferido) | Nenhum caminho (app, SQL, IA) publica citação sem autor/fonte/localização. |
| D10 | Notificações: celular agenda localmente; web usa Web Push via servidor | Celular funciona sem servidor nem credenciais; web precisa de push para chegar com a aba fechada. Push remoto no celular é opcional (`EXPO_PUBLIC_PUSH_MODE=remote`). |
| D11 | Envio de notificação "reivindica" o slot no banco antes de enviar | Execuções repetidas/concorrentes não duplicam (no máximo uma vez por slot). Falhas ficam registradas, não são reenviadas em loop. |
| D12 | IA só no servidor, atrás de `DraftProvider`, gera rascunhos em revisão | Trocar fornecedor = nova classe + variável de ambiente. App não depende de IA; limite diário e registro de uso em `ai_usage`. |
| D13 | Web exportada como SPA (`web.output: "single"`) | Hospedagem estática simples (qualquer CDN); sem SSR, evitando acesso a armazenamento no servidor. |
| D14 | Docker apenas para o Supabase local | O front-end roda sem Docker. |

## Regra central do "dia"

- Data local = `now()` no fuso do perfil (`user_today()` no banco, `localDateIn()` no app).
- Exercícios: conjunto de 3 por (usuário, data, nível), `unique(user_id, local_date, level, position)`.
  O nível é escolhido na tela inicial (1–7). `claim_daily_set` aceita hoje e até 365 dias para trás
  (nunca datas futuras) e devolve o conjunto existente se já houver. Abrir a Home não cria registros;
  o conjunto só é criado ao clicar em Começar.
- `daily_reflections` tem `unique(user_id, local_date)`.
- Seleção (`pickDailySet`): questões aprovadas do nível; prioridade não vistas em 30 dias + tópicos
  diferentes → não vistas → qualquer; dentro disso, tópicos com menor domínio primeiro; desempate
  determinístico por hash(usuário, data, nível).
- Resposta (`submit_attempt`) só informa acerto/erro. Gabarito e passo a passo vêm de
  `get_set_review`, que o banco libera apenas quando os 3 exercícios do conjunto foram respondidos.
- Calculadora científica: avaliador próprio (`src/lib/calculator.ts`, sem `eval`), graus/radianos.
- Reflexão: prioriza aprovadas nunca vistas; esgotadas, repete a vista há mais tempo. Nunca gera
  conteúdo na hora.
- Conteúdo indisponível: a tela informa e o restante funciona (testado).
- Mudança de fuso: vale para o próximo cálculo; atividades já criadas para a data permanecem.

## Progressão

Domínio por tópico = média ponderada das últimas 8 tentativas (peso decai 0,8 por posição;
prática vale metade; acerto com dica vale 70%; dificuldade aumenta o crédito). Dominado: ≥3
tentativas e ≥75%. Revisão: ≥2 tentativas e <50%, após 3 dias. Mudança de nível nunca apaga
histórico. Diagnóstico: uma questão por nível; recomenda o primeiro nível com erro.

## Segurança

- RLS em todas as tabelas; tabelas de atividade sem políticas de escrita (só RPCs validadas).
- Anotações: somente o dono lê/escreve (nem admin).
- Admin verificado no banco (`require_admin()`/`is_admin()`), nunca só pela interface.
- Funções `SECURITY DEFINER` com `search_path` vazio; `execute` revogado de `anon`.
- Auditoria por gatilho em conteúdo e permissões (`audit_log`).
- Chave `service_role` e chaves de IA/VAPID privadas só nas Edge Functions.
- Validação no cliente (Zod) e no banco (checks, gatilhos, RPCs).
