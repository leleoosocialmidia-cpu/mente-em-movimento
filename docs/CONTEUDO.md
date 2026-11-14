# Conteúdo: integridade, fontes e fluxo editorial

## Tipos de reflexão

| Tipo | Quando usar | Exigências (validadas no app e no banco) |
|---|---|---|
| `literal` | Frase verificável, entre aspas | autor + fonte com obra **e localização da passagem**; até 400 caracteres; nota de tradução quando a tradução é do app |
| `paraphrase` | Ideia de um autor sem citar | autor + ao menos uma fonte; sem aspas |
| `original` | Pergunta/dilema criado pelo app | **sem** autor; indicar a tradição que inspira |

Título e texto nunca levam aspas (impede citações "soltas" sem fonte). Fonte on-line exige `https`
e data de consulta.

## Lote inicial (19 reflexões)

- Citações literais apenas de obras com localização conhecida (ex.: *Apologia* 38a; *Encheirídion* §5;
  *Meditações* IV.3; *Ética a Nicômaco* I.7; *Analectos* 2.17; *Tao Te Ching* 33; James, *Principles*
  cap. XI; Durkheim, *Regras* cap. II; Marx, Tese XI; Beauvoir, *O Segundo Sexo* vol. II).
- As traduções são **livres, feitas pelo app**, e isso aparece na tela. Edições publicadas podem ter
  redação diferente.
- Autores com obra protegida (Arendt, Frankl, Kahneman, Bauman) aparecem como **paráfrase**;
  Beauvoir aparece com trecho breve para estudo. Weber morreu em 1920 e sua obra está em domínio
  público: aparece como paráfrase só porque a reflexão trata de um conceito (racionalização), não de
  uma frase.
- Neste lote inicial nenhuma URL foi registrada, porque nenhuma fonte on-line foi consultada na
  preparação.
- **Recomendação:** revisão editorial humana antes de produção, conferindo cada citação em uma
  edição de referência e acrescentando editora/página quando houver.

## Fila de 72 (07/11/2026)

72 reflexões novas em `src/content/fila` (lotes A, B e C, 24 cada): 48 citações literais e 24
paráfrases. Entram no seed com status `review` e **não aparecem para ninguém** (nem na
demonstração) até um revisor aprovar no painel admin.

1. **Redação:** texto, contexto, "saber mais" e críticas escritos pelo app; traduções livres, com
   nota de tradução.
2. **Conferência no original:** cada citação literal foi conferida pelo pesquisador no texto no
   idioma original on-line. A fonte guarda obra, localização, URL `https` e data de consulta; o
   trecho original fica no campo `verify` dos lotes, que não vai para o banco.
3. **Revisão humana (pendente):** o revisor usa [FILA-REFLEXOES.md](FILA-REFLEXOES.md) (citação do
   app × trecho original × localização × URL) e aprova item a item. Os testes
   (`src/content/fila/__tests__`) garantem regras de publicação, ids únicos e URL com data em toda
   literal, mas não julgam a tradução.

Diversidade: tradições grega, romana, chinesa, africana (Ubuntu), alemã, francesa, norte-americana;
filosofia, ética, psicologia e sociologia; críticas e leituras alternativas em todas.

## Banco de questões (671)

- 30 manuais em 26 tópicos dos 7 níveis, cada uma com dicas progressivas, passo a passo e, quando
  pertinente, outro método.
- 641 variações geradas por 34 geradores paramétricos (10 deles com problemas de 2 a 3 etapas). Cada variação só nasce `approved` se uma
  **verificação independente** (contagem, substituição, enumeração) confirmar a resposta e a correção
  automática aceitar o próprio gabarito; senão fica `review`.
- Testes: cada questão manual tem uma solução independente em
  `src/domain/__tests__/content.test.ts`; uma questão nova sem solução faz o teste falhar. 200
  sementes de cada gerador são verificadas.

## Fluxo editorial

1. Criar/editar (admin ou rascunho de IA) → estado `review` (toda edição volta para revisão).
2. Revisor confere autoria, fontes e gabarito → **Aprovar** (`reviewed_by`/`reviewed_at` gravados).
3. Banco recusa aprovar: questão sem gabarito na versão atual; reflexão que viole as regras acima;
   qualquer conteúdo de IA sem revisor humano.
4. Agendamento: `publish_from` (só entra na distribuição a partir da data).
5. Arquivar remove da distribuição sem apagar histórico.

## IA

- Reflexões geradas por IA só podem ser `paraphrase` ou `original` (o prompt proíbe aspas e a
  validação recusa citações), e mesmo assim exigem conferência humana das obras citadas.
- Questões geradas por IA não têm verificação independente automática: ficam em revisão até um
  humano conferir o gabarito.
