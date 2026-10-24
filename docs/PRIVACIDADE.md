# Privacidade, LGPD, retenção e backups

Documento técnico-base; revise com o responsável jurídico antes de publicar.

## Dados tratados (coleta mínima)

| Dado | Finalidade | Base legal sugerida |
|---|---|---|
| E-mail, senha (hash no Supabase Auth) | autenticação | execução de contrato |
| Apelido (opcional), fuso, idioma | personalização e cálculo do "dia" | execução de contrato |
| Nível, respostas, status das atividades | correção, histórico, progressão | execução de contrato |
| Anotações, favoritos | funcionalidade pedida pelo titular | execução de contrato |
| Tokens de push, preferências | enviar lembretes ativados pelo titular | consentimento (permissão do sistema) |
| Registros de envio, auditoria admin | segurança e diagnóstico | legítimo interesse |

Não há localização, contatos, dados sensíveis, rastreamento publicitário nem analytics de terceiros.

## Garantias técnicas

- Anotações privadas por RLS, invisíveis inclusive para administradores, nunca enviadas à IA.
- Logs das Edge Functions retornam apenas contagens; auditoria guarda IDs, não conteúdo pessoal de anotações.
- Exportação (JSON) e exclusão de conta pelo próprio usuário em *Configurações*
  (`export_my_data`, `delete_my_account` com exclusão em cascata).

## Retenção

| Dado | Prazo |
|---|---|
| Dados da conta | enquanto a conta existir; apagados na exclusão |
| `notification_log` | 90 dias (limpeza automática na função de envio) |
| `audit_log`, `ai_usage` | sugerido 12 meses (`delete ... where created_at < now() - interval '12 months'` agendado no pg_cron) |
| Backups do provedor | conforme plano (gratuito: diário, 7 dias; dados excluídos somem dos backups ao expirarem) |

## Backup e restauração

- Supabase Cloud: backups diários automáticos (plano pago com PITR para recuperação por ponto no tempo).
- Backup próprio adicional: `npx supabase db dump --linked -f backup.sql` (esquema) e
  `npx supabase db dump --linked --data-only -f dados.sql`; guarde criptografado fora do provedor.
- Restaurar: projeto novo → `psql "<URL>" -f backup.sql` → `-f dados.sql`. Teste a restauração
  periodicamente num projeto separado.

## Direitos do titular

Acesso e portabilidade (exportar), eliminação (excluir conta), correção (perfil). Demais pedidos
(informação sobre compartilhamento, revogação de consentimento) via contato do controlador, a ser
publicado na política de privacidade.
