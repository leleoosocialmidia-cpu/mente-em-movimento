# Mente em Movimento

Aplicativo de desenvolvimento intelectual diário: **três exercícios de matemática por dia em cada
nível de dificuldade (1 a 7)**, escolhido na própria tela inicial, e **uma reflexão** de filosofia,
psicologia ou sociologia por dia. Dias anteriores podem ser feitos depois; a tela de exercício tem
calculadora científica, e a resolução aparece depois do terceiro exercício. Funciona como site
responsivo (React Native Web) e como app Android/iOS (Expo), com o mesmo código.

> Nome provisório e configurável (`EXPO_PUBLIC_APP_NAME`).

- Arquitetura e decisões técnicas: [docs/ARQUITETURA.md](docs/ARQUITETURA.md)
- Integridade do conteúdo e fluxo editorial: [docs/CONTEUDO.md](docs/CONTEUDO.md)
- Privacidade, LGPD, retenção e backups: [docs/PRIVACIDADE.md](docs/PRIVACIDADE.md)
- Publicação em produção: [docs/IMPLANTACAO.md](docs/IMPLANTACAO.md)
- Estado atual, testes executados e próximos passos: [docs/STATUS.md](docs/STATUS.md)

---

## 1. O que roda de graça e o que exige cadastro

| Recurso | Precisa de quê | Custo |
|---|---|---|
| App no navegador em **modo demonstração** (sem conta, dados locais) | Node.js | grátis |
| Contas, sincronização, admin, RLS — **Supabase local** | Docker Desktop | grátis |
| Supabase na nuvem | conta em supabase.com | plano gratuito disponível |
| App no celular via **Expo Go** | app Expo Go no celular | grátis |
| Notificações locais no celular | development build (`npx expo run:android`) ou EAS | grátis local; EAS tem plano gratuito |
| Web Push | chaves VAPID (geradas localmente) + Supabase | grátis |
| Rascunhos com IA (opcional) | chave de API de um fornecedor de IA | **pago por uso** |
| Publicação nas lojas | conta Google Play (taxa única) / Apple Developer (anual) | **pago** |

O app **não depende** de IA, de notificações nem de conta para funcionar.

## 2. Pré-requisitos (Windows 11)

1. **Node.js 20+** (testado com 24) — https://nodejs.org (instalador LTS). Confira: `node -v`.
2. **Git** — https://git-scm.com.
3. **Docker Desktop** (só para o Supabase local) — https://www.docker.com/products/docker-desktop.
   Ative o WSL 2 quando o instalador pedir e deixe o Docker aberto.
4. Opcional: **Android Studio** (emulador) ou o app **Expo Go** no celular.
   iOS nativo exige macOS; no Windows use Expo Go num iPhone ou builds na nuvem (EAS).

## 3. Instalação

```bash
npm install
```

## 4. Rodar só o front-end (modo demonstração, sem nada mais)

```bash
EXPO_PUBLIC_DEMO=1 npm run web
```

Abra http://localhost:8081 e clique em **Experimentar sem conta**. O progresso fica no
armazenamento do navegador. Só com `EXPO_PUBLIC_DEMO=1` o conteúdo e os gabaritos entram no pacote;
nunca use essa variável em produção. `npm run check:bundle` (parte de `npm run check`) gera o pacote
de produção com Supabase fictício e falha se conteúdo, gabarito ou gerador aparecerem nele.

## 5. Rodar com o Supabase local (contas, RLS, admin, notificações)

```bash
npm run db:start
```

A primeira vez baixa as imagens Docker (alguns GB). Ao terminar, aplique migrações + dados de
demonstração:

```bash
npm run db:reset
```

Crie `.env.local` copiando `.env.example` e preencha com os valores de `npx supabase status`:

```
EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
EXPO_PUBLIC_SUPABASE_KEY=<PUBLISHABLE_KEY mostrada pelo status>
```

Depois `npm run web` e crie uma conta. Localmente o e-mail não precisa de confirmação; e-mails
(recuperação de senha) aparecem no Mailpit: http://127.0.0.1:54324. O painel do banco (Studio)
fica em http://127.0.0.1:54323.

### Tornar uma conta administradora

No Studio → SQL Editor (ou `docker exec -it supabase_db_mente-em-movimento psql -U postgres`):

```sql
insert into public.admins (user_id)
select id from auth.users where email = 'seu-email@exemplo.com';
```

Depois saia e entre de novo; o item **Administração de conteúdo** aparece no Perfil.

## 6. Testes

| Comando | O que verifica |
|---|---|
| `npm test` | Regras de negócio (datas/fusos, seleção diária, progressão, correção, notificações, integridade das fontes), validação independente das respostas do banco de questões, idempotência e falhas de rede, sincronia do domínio com as Edge Functions |
| `npm run test:db` | Banco real (pgTAP): RLS entre usuários, privacidade das anotações, unicidade diária, idempotência das tentativas, correção no servidor, guarda de publicação, auditoria. Requer `npm run db:start` |
| `npm run typecheck` / `npm run lint` | Tipos e ESLint |
| `npm run check` | typecheck + lint + testes unitários |

## 7. Celular

- **Expo Go** (mais rápido): `npx expo start`, escaneie o QR code. Expo Go não inclui todos os
  recursos de notificação; para testá-las use um development build.
- **Android (emulador ou USB)**: `npx expo run:android` (requer Android Studio/SDK).
- **iOS**: exige macOS para build local; no Windows use `npx eas-cli@latest build -p ios` (conta Apple).
- Com Supabase local no celular, troque `127.0.0.1` pelo IP do seu PC na rede (`ipconfig`) em
  `EXPO_PUBLIC_SUPABASE_URL`.

## 8. Notificações

- **Celular (padrão)**: lembretes agendados no próprio aparelho, recalculados ao abrir o app e ao
  concluir atividades. O usuário autoriza em *Perfil → Notificações*. Funciona sem servidor.
- **Navegador (Web Push)**: exige conta, HTTPS (ou localhost) e chaves VAPID.
  1. `npx web-push generate-vapid-keys`
  2. Pública em `EXPO_PUBLIC_VAPID_PUBLIC_KEY` (.env.local); par completo em
     `supabase/functions/.env` (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`).
  3. Defina `CRON_SECRET` em `supabase/functions/.env` e agende a função com
     [supabase/cron.sql.example](supabase/cron.sql.example) (ou chame manualmente:
     `curl -X POST http://127.0.0.1:54321/functions/v1/send-notifications -H "x-cron-secret: <segredo>"`).
- No iPhone, Web Push só funciona com o site adicionado à Tela de Início (PWA, iOS 16.4+).
- Regras: aviso por atividade (unificado se os horários estiverem a até 30 min), até 2 lembretes só
  quando algo está pendente, sem lembretes de atividade concluída, silêncio temporário e opção de
  fins de semana. Envio único garantido pelo banco (`notification_log` com chave única).

## 9. Plano Premium

O plano gratuito faz 3 exercícios por dia e, além deles, até 3 de dias anteriores por dia, sem acumular. O Premium não tem limite e pode favoritar anotações.
As duas regras são validadas no banco. Ainda **não há pagamento integrado**: o admin concede o
Premium em *Administração → Plano Premium* (pelo e-mail) ou por SQL:

```sql
insert into public.subscriptions (user_id, expires_at)
select id, now() + interval '30 days' from auth.users where email = 'pessoa@exemplo.com';
```

## 10. IA (opcional)

Em `supabase/functions/.env`: `AI_PROVIDER=anthropic`, `AI_API_KEY=...`, `AI_MODEL=claude-opus-5-5`.
O botão *Gerar questão/reflexão* da área admin pesquisa na internet (busca do modelo), registra as
URLs consultadas e cria **rascunhos em revisão**; nada é publicado sem aprovação humana.
Exercícios novos para não repetir vêm dos geradores verificados (função `extend-bank`), não da IA. Limite diário em `app_settings.ai_daily_limit` (padrão 20). Sem IA configurada,
o botão informa que está desativada e o resto do app segue normal.

## 11. Conteúdo

O banco inicial fica em [src/content](src/content) (fonte única). Depois de editar:

```bash
npm run seed:generate   # regenera supabase/seed.sql
npm test                # confere respostas e integridade das fontes
```

Em produção, o conteúdo é administrado pela área admin, sem alterar código.

## 11. Erros comuns

| Sintoma | Solução |
|---|---|
| `Cannot connect to the Docker daemon` | Abra o Docker Desktop e aguarde ficar "running". |
| Porta 54321/54322 em uso | `npm run db:stop` em outro projeto Supabase, ou altere portas em `supabase/config.toml`. |
| App mostra só "Experimentar sem conta" | `.env.local` ausente/incompleto; reinicie `npm run web` após editar. |
| "Sem conexão com o servidor" | Supabase local parado (`npm run db:start`) ou URL errada. |
| Celular não conecta ao Supabase local | Use o IP do PC em vez de 127.0.0.1 e libere o firewall do Windows. |
| `npm run test:db` falha ao conectar | Rode `npm run db:start` antes. |
| Teste "Edge Functions usam a mesma versão das regras" falha | Rode `npm run functions:sync` após editar `src/domain`. |
| Scripts do PowerShell bloqueados | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`. |

## 12. Estrutura

```
src/
  app/            telas (Expo Router): (tabs) Hoje/Histórico/Progresso/Perfil, desafio, reflexão,
                  onboarding, diagnóstico, auth, configurações, notificações, admin
  domain/         regras de negócio puras (sem dependências) — também usadas pelas Edge Functions
  content/        banco inicial de questões e reflexões (fonte do seed)
  data/           repositórios: local (demonstração) e Supabase; operações de admin
  services/       serviço do dia (idempotente, com retry), estatísticas, notificações
  state/ ui/      contexto do app, tema e componentes
supabase/
  migrations/     esquema, regras, RPCs e RLS (versionadas)
  functions/      send-notifications, generate-draft, _shared (IA + cópia do domínio)
  tests/database/ testes pgTAP
  seed.sql        gerado a partir de src/content
tests/            testes de serviço/integração (Vitest)
docs/             arquitetura, conteúdo, privacidade, implantação, status
```
