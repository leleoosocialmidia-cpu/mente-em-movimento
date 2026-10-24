# O que pode melhorar (revisão crítica, 25/10/2026)

Avaliação honesta do estado atual, em ordem de prioridade. Cada item diz o problema, por que importa
e o próximo passo concreto.

## Prioridade alta

1. **A escolha das questões acontece no cliente.** O servidor confere nível, aprovação e data, mas
   não *quais* 3 questões. Um usuário técnico poderia escolher as mais fáceis do nível.
   → Mover `pickDailySet` para uma Edge Function (o domínio já é compartilhado) ou fazer o
   `claim_daily_set` escolher no SQL.

2. **Brecha no limite do plano gratuito.** O limite é "um conjunto por data". Como dias anteriores
   são liberados, alguém pode fazer 3 exercícios de cada um dos últimos 365 dias numa tarde.
   → Contar também por dia real de uso (`created_at`) ou limitar dias anteriores no gratuito
   (ex.: últimos 7).

3. **Reflexões acabam em 19 dias.** Depois disso elas se repetem, e as citações ainda não passaram
   por revisão editorial humana.
   → Revisar as 19 em edições de referência e montar uma fila editorial de pelo menos 90, usando os
   rascunhos com pesquisa (IA) e aprovação humana.

4. **Pagamento inexistente.** O Premium é concedido manualmente e não há renovação, expiração
   visível nem cancelamento.
   → Integrar Stripe ou Mercado Pago (web) e as compras das lojas (RevenueCat simplifica), com um
   webhook gravando em `subscriptions` (`source = 'payment' | 'store'`).

5. **Nada foi testado em celular real.** Notificações locais, música com o iPhone no silencioso,
   animações em Android simples e o Web Push com chaves VAPID nunca rodaram fora do navegador
   do computador.
   → Rodar uma build de desenvolvimento (EAS) e um roteiro de testes manuais.

## Prioridade média

6. **Variedade dos exercícios.** Os 24 tipos geram números novos, mas cada tipo repete o mesmo
   formato de enunciado. Falta problema de várias etapas, contexto do cotidiano variado e questão
   de interpretação.
   → Mais modelos de enunciado por tipo e problemas de 2–3 etapas verificados por cálculo.

7. **Dificuldade não calibrada.** A dificuldade (1–5) é atribuída à mão e não usa os dados de
   acerto reais.
   → Recalibrar periodicamente pela taxa de acerto agregada e anônima por questão.

8. **O app carrega o banco inteiro.** `get_content` envia todas as questões (478 hoje, crescendo
   com o `extend-bank`).
   → Carregar por nível sob demanda e guardar em cache.

9. **Áudio pesado e simples.** As músicas em WAV somam cerca de 2,6 MB e a síntese é básica. A
   música começa ligada, o que pode incomodar, e não há controle de volume.
   → Converter para AAC/Opus (cerca de 10× menor), oferecer gravações licenciadas (por exemplo,
   Musopen, domínio público), deixar a música desligada por padrão e incluir um controle de volume.

10. **Erro de leitura com 3 casas decimais.** "2.125" é lido como 2125 (padrão brasileiro de milhar).
    → Quando a resposta esperada tiver casas decimais, aceitar ponto como decimal ou mostrar
    "você quis dizer 2,125?".

11. **Sem testes automáticos de ponta a ponta nem integração contínua.**
    → Playwright na web, Maestro no celular e GitHub Actions rodando `npm run check`, `test:db`
    (Supabase no Docker) e o build web a cada push.

## Prioridade baixa

12. Escrita no perfil a cada clique de nível: usar debounce ou salvar só ao abrir o conjunto.
13. Demonstração → conta: importar o progresso local ao criar a conta.
14. Modo offline com conta: guardar o conteúdo do dia e enfileirar respostas (a idempotência já
    suporta reenvio).
15. Acessibilidade: testar com NVDA, TalkBack e VoiceOver; revisar a ordem de foco do seletor de
    níveis e o contraste das cores de nível no tema escuro.
16. Monitoramento: Sentry no app e alerta quando o cron de notificações falhar.
17. Limite de requisições nas RPCs (`claim`, `submit`) e na função `extend-bank`, por usuário.
18. Tradução (inglês e espanhol): os textos estão espalhados nos componentes. Extrair para um
    arquivo de mensagens.
