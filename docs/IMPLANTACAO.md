# Publicação em produção

Nada aqui é necessário para rodar localmente.

## 1. Supabase (nuvem)

1. Crie o projeto em supabase.com (região próxima, ex.: São Paulo).
2. Vincule e aplique migrações:
   ```bash
   npx supabase login
   npx supabase link --project-ref <ref>
   npx supabase db push          # aplica supabase/migrations em ordem, sem apagar dados
   ```
   Conteúdo inicial (uma vez): rode `supabase/seed.sql` no SQL Editor.
3. Auth → URL Configuration: *Site URL* = domínio do site; *Redirect URLs*:
   `https://seu-dominio/reset-password`, `menteemmovimento://reset-password`.
   Ative confirmação de e-mail e configure SMTP próprio (o SMTP padrão tem limite baixo).
4. Edge Functions e segredos:
   ```bash
   npx supabase secrets set CRON_SECRET=... VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:...
   npx supabase secrets set AI_PROVIDER=none          # ou anthropic + AI_API_KEY
   npx supabase functions deploy send-notifications --no-verify-jwt
   npx supabase functions deploy generate-draft
   ```
5. Agendamento: rode [supabase/cron.sql.example](../supabase/cron.sql.example) com a URL e o segredo.
6. Admin: `insert into public.admins ...` (ver README).

## 2. Site (web)

```bash
# variáveis EXPO_PUBLIC_* de produção no ambiente do build (não use .env.local)
# NÃO defina EXPO_PUBLIC_DEMO: ela coloca conteúdo e gabaritos no pacote
npm run build:web      # gera dist/
```

Hospede `dist/` em qualquer host estático com HTTPS (Vercel, Netlify, Cloudflare Pages, Firebase
Hosting). Configure *fallback* de SPA: toda rota → `index.html`. `sw.js` precisa ser servido na raiz.
Domínio próprio: aponte o DNS (CNAME) para o host; o HTTPS é emitido automaticamente por eles.

## 3. Site × PWA × app de loja

| | Site | PWA (adicionado à tela inicial) | App da loja |
|---|---|---|---|
| Instalação | não | sim (Android/desktop; iOS manual) | sim |
| Notificações | Web Push (Chrome/Edge/Firefox; Safari macOS) | Web Push (iOS 16.4+ só como PWA) | locais ou Expo Push |
| Funciona sem servidor | não (exceto demonstração) | não | lembretes locais sim |
| Atualização | imediata | imediata | loja ou `eas update` (OTA, só JS) |

## 4. Android e iOS

```bash
npx eas-cli@latest login
npx eas-cli@latest build:configure
npx eas-cli@latest build -p android --profile production
npx eas-cli@latest build -p ios --profile production       # requer conta Apple Developer
npx eas-cli@latest submit -p android|ios
```

`ios.bundleIdentifier` e `android.package` em `app.json` já são `com.menteemmovimento.app` (confira
se o domínio é seu antes de publicar; depois do primeiro envio às lojas não dá para trocar). Ícones e
splash ficam em `assets/images`. Variáveis `EXPO_PUBLIC_*` em `eas.json` ou em *EAS Environment Variables*.
Push remoto: configure FCM (Android) e APNs (iOS) no EAS, use `EXPO_PUBLIC_PUSH_MODE=remote` e
`EXPO_ACCESS_TOKEN` na função de envio.

## 5. Operação

- **Migrações seguras:** sempre novas migrações (nunca editar as já aplicadas); teste com
  `npm run db:reset` + `npm run test:db`; aplique primeiro num projeto de staging; `db push`.
  Mudanças destrutivas em duas etapas (adicionar → migrar dados → remover depois).
- **Atualizar sem perder histórico:** o histórico está no banco; novas versões do app só leem/escrevem
  via RPCs/tabelas versionadas. Questões editadas criam versões novas.
- **Monitoramento:** Supabase → Logs (Postgres, Auth, Edge Functions); `cron.job_run_details`;
  painel admin (erros de notificação e de IA); opcionalmente Sentry no app.
- **Dependências:** `npx expo install --fix` a cada SDK; `npm audit`; `npx expo-doctor`;
  rodar `npm run check` e `npm run test:db` antes de publicar.
- **Backups:** ver [PRIVACIDADE.md](PRIVACIDADE.md).
