# Status

## Versão 0.7 (07/11/2026)

- **Identificador do app:** `com.menteemmovimento.app` no iOS e no Android (era `com.exemplo.*`).
- **Decimal com ponto:** "2.125" era lido como 2125 (milhar). Agora, se a resposta esperada tem
  casas decimais, o ponto também vale como decimal; "2.125" continua valendo 2125 quando a resposta é
  inteira. Corrigido no app (`checkAnswer`) e no banco (`check_answer`, migração
  `20261107000010_decimal_point_answer.sql`).
- **Leitura mais tolerante:** "R$ 896", "896 reais", "1 real", "25 %" e ",5"/".5" agora valem (app e
  banco, na mesma migração). "2.000" com resposta 2 continua errado, porque é ambíguo.
- **Texto que não é número não conta como erro:** a resposta não é enviada; o campo mostra "Digite só o
  número, ex.: 12,5" e a pessoa tenta de novo. A dica do campo diz que basta o número.
- **Enunciados:** frações e dados pedem "fração no formato a/b" (o exemplo antigo às vezes era a
  própria resposta); funções e equações sem "1x", "+ 0" ou "+ −"; valores acima de 999 nos tipos
  novos com separador de milhar (R$ 7.000).
- **Acessibilidade e celular:** todo botão tem nome para o leitor de tela, inclusive enquanto carrega;
  no celular os 7 níveis cabem numa linha, com o placar embaixo do círculo.
- **Enunciados variados:** soma e subtração, contagem, porcentagem, regra de três e divisão
  proporcional ganharam 4 modelos cada, com contexto do dia a dia (feira, Pix, conta de luz, receita,
  senhas, passagens). A resposta de cada semente não mudou.
- **10 tipos novos de problema de 2 a 3 etapas** (34 tipos ao todo), cada um com verificação
  independente em 200 variações e resposta com no máximo 2 casas: troco (nível 1), desconto seguido
  de aumento e porcentagem de porcentagem (2), escala de mapa e velocidade/tempo (3), mistura e
  concentração (4), caixas de piso (5), juros simples × compostos e poupança em PA (6), média
  ponderada (7). Banco inicial: 671 questões (30 manuais e 641 geradas).
- **Fila de 72 reflexões em revisão** (48 literais conferidas no original com URL, 24 paráfrases),
  em `src/content/fila`. Entram no seed como `review`; o app, a demonstração e o pacote web não as
  carregam (o `check:bundle` agora falha se algum texto da fila aparecer). Lista para o revisor:
  [FILA-REFLEXOES.md](FILA-REFLEXOES.md). Seed: 19 aprovadas + 72 em revisão, 83 autores, 171 obras.
- Testes executados: Vitest 185/185, typecheck e lint limpos, `check:bundle` sem achados. **pgTAP
  não executado** (sem Docker nesta máquina): os 10 testes novos de leitura e correção (plano 121)
  ainda precisam rodar. Tela de exercício e seletor de níveis **não conferidos no navegador** nesta
  versão.

## Versão 0.6 (25/10/2026)

- "Chuva e sinos" refeita sem o chiado contínuo: agora são gotas, sinos e um pad bem baixo.
- A música da reflexão trocou o lofi (bateria e estalos de vinil) por "Natureza calma": pads, notas
  de kalimba, riacho distante e pássaros esparsos. Nenhuma das faixas usa ruído contínuo.
- A barra de som tem um único botão de silenciar (o primeiro). O liga/desliga dos efeitos sonoros
  ficou só em Configurações.

## Versão 0.5 (25/10/2026)

- **Música na home:** 3 faixas de foco (Piano sereno, Ambiente suave, Chuva e sinos), geradas por
  síntese em `scripts/generate-audio.ts`. O usuário alterna entre elas, regula o volume (5 níveis,
  botões − e +) e pode silenciar. Ao abrir o exercício ou a reflexão, a música da home para e entra a
  da tela (clássica / lofi), com o mesmo controle de volume.
- **Tela Premium:** no plano gratuito, tentar um 4º exercício no dia ou usar favoritos (reflexões ou
  anotações, inclusive a tela Favoritos) leva à tela de assinatura, com os benefícios do plano.
  O banco também recusa favoritos no plano gratuito (nova migração). **Não há cobrança integrada:**
  com `EXPO_PUBLIC_PREMIUM_CHECKOUT_URL` vazio, o botão avisa que a contratação on-line ainda não existe.
- Testes executados: Vitest 124/124, pgTAP 59/59, typecheck e lint limpos. Conferido no navegador:
  troca e volume das faixas, música certa em cada tela, bloqueio do 4º exercício e de favoritos.
  **Não testado em celular real.**

## Versão 0.4 (25/10/2026)

- Visual renovado (ver [DESIGN.md](DESIGN.md)) e animações com Reanimated: entradas escalonadas,
  troca suave de conteúdo, acerto que "salta", erro que balança e resultado celebrado. Tudo respeita
  "Reduzir animações" do perfil e do sistema.
- Efeitos sonoros (acerto, erro, conclusão) e música de fundo: clássica nos exercícios (Bach,
  BWV 846, domínio público) e lofi na reflexão (faixa original). Todos gerados por síntese em
  `scripts/generate-audio.ts`, sem gravações de terceiros. Botões Música e Efeitos no exercício
  e na reflexão, e opções em Configurações.
- Conferido no navegador: música certa em cada tela, em loop; efeitos na ordem certa; nenhum erro
  de console numa aba limpa. **Não testado em celular real.**
- Revisão crítica e próximos passos: [MELHORIAS.md](MELHORIAS.md).
- Código publicado em repositório **privado** no GitHub.

## Versão 0.3 (25/10/2026)

- **Sem repetição:** um exercício já visto (respondido ou atribuído) não volta enquanto houver inéditos
  no nível. Quando faltam inéditos, o app chama a função `extend-bank`, que cria novas variações
  **verificadas** e as publica. Testado: 60 dias seguidos no nível 7 sem repetir.
- **Mais variedade:** 24 tipos de exercício gerados (18 novos, ao menos 3 por nível), cada um com
  verificação independente da resposta (200 variações testadas por tipo). Banco inicial: 478 questões.
- **Pesquisa na internet (IA):** os rascunhos da área admin agora pesquisam na web (ferramenta de
  busca do modelo) e registram as URLs consultadas com a data. O conteúdo continua indo para revisão
  humana; nada da internet é publicado automaticamente. **Não testado** (requer chave de API).
- **Plano Premium:** tabela `subscriptions`, que o usuário não consegue alterar. O plano gratuito faz
  3 exercícios por dia (um conjunto por data), regra validada no banco. O Premium faz quantos quiser e
  pode favoritar anotações (também validado no banco). O admin concede/retira Premium por e-mail.
  **Não há cobrança integrada.**
- Correção: sessão de conta inexistente (ex.: após recriar o banco) agora sai sozinha em vez de travar.
- Testes executados: Vitest 124/124, pgTAP 57/57, typecheck e lint limpos; `extend-bank` testada no
  runtime local (+23 e +20 questões no nível 7; sem login → 401); fluxos gratuito e Premium conferidos
  no navegador.

## Versão 0.2 (24/10/2026)

- Tela inicial = "Início": seletor de dificuldade 1–7 à esquerda (mudança na hora), uma cor por
  nível, placar do dia por nível (x/3 acertos), navegação para dias anteriores e o antigo painel de
  Progresso (calendário colorido pelo nível feito em cada dia; tocar num dia abre esse dia).
- 3 exercícios por dia em cada nível; banco ampliado para 157 questões (20 variações verificadas
  por gerador, novo gerador de funções para o nível 6).
- Tela de exercício: Anterior/Próximo, abas 1-2-3, calculadora científica (botões para cada função,
  graus/radianos, "usar resultado na resposta"); ao errar, só "Você errou"; resolução passo a passo
  dos 3 após o terceiro, liberada pelo banco.
- Botão "⌂ Início" no exercício e na reflexão.
- Migração nova: `20261024000004_daily_sets.sql` (aplica sobre dados existentes).
- Testes executados: Vitest 119/119 (inclui 32 da calculadora), pgTAP 48/48, typecheck e lint limpos;
  fluxo completo conferido no navegador (desktop 1366 px e celular 375 px).
- Limitação: com 3 exercícios/dia, cada nível tem cerca de 17 a 25 questões (o nível 7 tem menos,
  porque as variações de dados se repetem). Por isso as questões voltam a aparecer depois de 6 a
  8 dias no mesmo nível. Ampliar o banco é a próxima prioridade.

## Versão 0.1 (22/10/2026)

## Resultados realmente executados (Windows 11, Node 24, Docker 29, Supabase CLI 2.121)

| Verificação | Resultado |
|---|---|
| `npm test` (Vitest) | 4 arquivos, **86 testes passando** |
| `npm run test:db` (pgTAP, Supabase local, após `db reset` limpo) | **40/40 passando** |
| `npx tsc --noEmit` | sem erros |
| `npx expo lint` | sem erros/avisos |
| `npx expo-doctor` | 20/20 verificações |
| `npx expo export --platform web` | build gerado |
| Edge Function `send-notifications` (runtime local) | 1ª execução reivindicou e registrou o slot; 2ª não reenviou; segredo errado → 403; sem VAPID → falha registrada |
| Edge Function `generate-draft` (runtime local) | admin sem IA configurada → 503 com mensagem; sem ser admin → 403 |

### Fluxos validados no navegador (Supabase local, conta de teste fictícia)

Cadastro → onboarding → avaliação diagnóstica (corrigida no servidor; 3/7 → sugestão nível 4) →
tela Hoje → desafio (dica, resposta errada, explicação passo a passo, nova tentativa registrada como
prática; resultado original preservado no banco) → reflexão (Saber mais, favorito persistido após
recarregar, conclusão sem anotação) → histórico → progresso → área admin (criar questão, aprovar,
auditoria registrada) → sair e entrar (progresso retomado) → revisão somente leitura → modo
demonstração. Layout conferido em 1280×800 (navegação lateral) e 375×812 (abas inferiores, sem
rolagem horizontal), temas claro e escuro.

## Integrações

| Integração | Situação |
|---|---|
| Supabase Auth (e-mail/senha, recuperação) | funciona localmente; o envio real do e-mail de recuperação **não foi testado** (Mailpit disponível) |
| Login Google | código pronto (web), **não configurado/testado** — exige provedor no Supabase |
| Notificações locais no celular | implementadas; **não executadas** em aparelho/emulador nesta sessão |
| Web Push | código e service worker prontos; entrega real **não testada** (requer chaves VAPID e navegador com push) |
| Push remoto Expo | implementado como opcional; **não testado** (requer EAS/FCM/APNs) |
| Agendamento pg_cron | script pronto ([supabase/cron.sql.example](../supabase/cron.sql.example)); **não agendado** localmente (função chamada manualmente) |
| IA (Anthropic) | camada pronta; **sem chave configurada**, chamada real não executada |
| Android/iOS build | não executado (sem emulador/EAS nesta sessão) |

## Limitações conhecidas

- Envio de notificação é "no máximo uma vez": falha de entrega fica registrada e não é reenviada.
- Lembretes locais no celular não sabem de conclusões feitas em outro dispositivo até o app abrir
  (use push remoto para isso).
- Questões geradas por IA não têm verificação independente automática (ficam em revisão).
- Edição de reflexões no admin carrega apenas as publicadas; rascunhos não aprovados são refeitos.
- Conteúdo inicial: 671 questões (34 geradores verificados) e 91 reflexões: 19 aprovadas e 72 em
  revisão. Até a fila ser aprovada, as reflexões se repetem depois de 19 dias; as citações precisam de
  revisão editorial humana (ver [CONTEUDO.md](CONTEUDO.md)).
- Ícone e splash próprios em `assets/images` (arte em `assets/images/brand`); não conferidos em
  aparelho real.
- `app.json` usa `com.menteemmovimento.app`: confirmar que o domínio é do projeto antes da primeira
  publicação nas lojas, porque depois não dá para trocar.
- `npm audit` aponta vulnerabilidades em dependências de desenvolvimento transitivas do ecossistema
  Expo/ESLint; avaliar a cada atualização de SDK.

## Próximas versões (prioridade)

1. Revisão editorial das citações e ampliação do conteúdo (meta: 150+ questões, 90+ reflexões).
2. Testar notificações em aparelhos reais e Web Push com VAPID; agendar o cron em staging.
3. Identidade visual definitiva (ícone, splash, fontes editoriais carregadas).
4. Mais geradores verificados por tópico (frações, potências, sistemas, trigonometria).
5. Importar progresso do modo demonstração ao criar conta.
6. Testes E2E automatizados (Playwright na web; Maestro no celular).
7. Painel admin: busca/filtros, pré-visualização, edição de rascunhos, métricas agregadas.
8. Monitoramento (Sentry) e alertas de falha do cron.
