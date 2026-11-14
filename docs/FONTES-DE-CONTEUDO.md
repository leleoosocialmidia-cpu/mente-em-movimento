# Fontes de conteúdo: questões de matemática e reflexões

Pesquisa feita em 07/11/2026, só com páginas públicas. Cada fato tem link. Onde a fonte não dizia, está escrito "não achei".
**Isto não é parecer jurídico.** O app tem plano pago, então o uso é comercial. Antes de importar qualquer coisa, o advogado deve validar a coluna "uso comercial".

Contexto do app: 19 reflexões em `src/content/reflections.ts` e, segundo o pedido, 42 questões fixas mais 26 geradores em `supabase/functions/_shared/domain/generators.ts`. As respostas são numéricas e cada gerador tem uma função `verify` independente. O fluxo editorial está em `docs/CONTEUDO.md`.

---

## 0. Base legal que guia tudo (Lei 9.610/98)

Fonte: [Lei 9.610/98, Planalto](https://www.planalto.gov.br/ccivil_03/leis/l9610.htm).

- **Prazo:** "Os direitos patrimoniais do autor perduram por setenta anos contados de 1º de janeiro do ano subseqüente ao de seu falecimento" (art. 41). Na prática, **quem morreu até 1955 está em domínio público em 2026**. Quem morreu em 1956 entra em 1º/1/2027.
- **Tradução é obra nova:** são protegidas "as adaptações, traduções e outras transformações de obras originais" (art. 7º, XI). Também "É titular de direitos de autor quem adapta, traduz, arranja ou orquestra obra caída no domínio público" (art. 14). Ou seja, original livre não deixa a tradução livre.
- **Atos oficiais:** não são protegidos "os textos de tratados ou convenções, leis, decretos, regulamentos, decisões judiciais e demais atos oficiais" (art. 8º, IV). Há quem enquadre aqui questões de concurso público. Um acórdão do [TJ-PR](https://www.jusbrasil.com.br/jurisprudencia/tj-pr/387620370) e a ressalva de copyright de um [livro de questões da OAB (Ed. Foco)](https://konektacommerce.nyc3.cdn.digitaloceanspaces.com/TEXT_SAMPLE_CONTENT/como-passar-oab-5000-questoes-comentadas-17ed21-7995-1.pdf) seguem essa leitura. **Não achei** decisão do STJ ou do STF nem nada específico sobre bancas privadas (FGV, Cebraspe, FCC, Vunesp). Trate isso como tese, não como garantia.
- **Citação:** é permitida "para fins de estudo, crítica ou polêmica, na medida justificada [...] indicando-se o nome do autor e a origem da obra" (art. 46, III). É o que sustenta trechos curtos de autores protegidos, como Beauvoir. A citação não autoriza reproduzir em volume.

---

## 1. Questões de matemática prontas

Legenda da coluna "Comercial": **Sim** (licença permite), **Com autorização** (o site libera com condições), **Não** (licença proíbe), **Incerto** (o site não declara).

| Fonte | O que tem | Quantidade aprox. | Formato | Nível | Licença ou termo declarado (trecho e link) | Comercial |
|---|---|---|---|---|---|---|
| **ENEM / INEP** (provas e gabaritos) | Provas de todas as áreas, incluindo Matemática e suas Tecnologias | Abas de 1998 a 2025 ([INEP](https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/provas-e-gabaritos)). O dataset Maritaca tem 180 questões por ano em 2022 a 2024 ([HF](https://huggingface.co/datasets/maritaca-ai/enem)), das quais só uma parte é de matemática | PDF (não confirmado na página, que carrega as abas por script) | Ensino médio (níveis 4 a 6 do app) | Rodapé do gov.br: "Todo o conteúdo deste site está publicado sob a licença Creative Commons Atribuição-SemDerivações 3.0 Não Adaptada" ([INEP](https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/provas-e-gabaritos)) | **Sim, sem derivação.** CC BY-ND permite uso comercial, mas não permite adaptar. Textos e imagens de terceiros dentro das questões podem ter direitos próprios |
| **Microdados ENEM / INEP** | Provas, gabaritos, "informações sobre os itens" e tabela ITENS_PROVA | 1998 a 2025 | ZIP | Ensino médio | A página não traz texto de licença ([INEP microdados](https://www.gov.br/inep/pt-br/acesso-a-informacao/dados-abertos/microdados/enem)); vale o rodapé CC BY-ND do gov.br | Sim, sem derivação. Útil para calibrar dificuldade. **Não baixe** (arquivo grande) |
| **OBMEP: provas e soluções** | 1ª e 2ª fases com soluções | Edições de 2005 a 2025, sem 2020 ([OBMEP](https://www.obmep.org.br/provas.htm)) | PDF | Fundamental II e médio | Nenhum texto de licença na página. O [regulamento](https://www.obmep.org.br/docs/2025/20a_OBMEP_REGULAMENTO.pdf) trata da aplicação da prova, não do reuso | **Incerto.** O IMPA é o titular. Pedir autorização |
| **OBMEP: Banco de Questões** | Livros anuais de problemas com soluções | 15 edições listadas, de 2006 a 2020 ([OBMEP](https://www.obmep.org.br/banco.htm)) | PDF (Google Drive) | Fundamental II e médio | Edição 2012: "Copyright© 2012 by IMPA. Direitos reservados" ([cópia do BQ 2012](https://www.professores.uff.br/jcolombo/wp-content/uploads/sites/124/2017/09/2-2016-bq2012.pdf)) | **Não** sem autorização do IMPA |
| **Portal da OBMEP** (portaldaobmep.impa.br) | Videoaulas, exercícios resolvidos e material teórico por módulo | Não achei | HTML, PDF, vídeo | Fundamental I a médio | "Todo material disponível no portal pode ser usado de acordo com a licença Creative Commons 3.0", com link para `/licenses/by/3.0/br/` ([Portal OBMEP](https://portaldaobmep.impa.br/index.php/site/usar)) | **Sim (CC BY 3.0 BR, pelo link).** Exige atribuição. Confirmar com o IMPA porque o texto da página só diz "Creative Commons 3.0" |
| **OBM** | Provas e gabaritos por nível, inclusive universitário, e a revista Eureka! | De 1997 a 2026, níveis 1 a 3 e universitário ([OBM](https://www.obm.org.br/como-se-preparar/provas-e-gabaritos/)) | PDF; .doc até 2016 | Fundamental II, médio e universitário | Não achei texto de licença (a página foi lida truncada) | **Incerto** |
| **Canguru de Matemática Brasil** | Provas por nível | Provas de 2023 a 2025 em PDF público ([exemplo 2025](https://alunoprovas.s3.us-east-1.amazonaws.com/arquivosescola/prova/2025/PDFs/03_Nivel_B_CANGURU2025_PROVA_PORT.pdf)) | PDF | Fundamental I ao médio | O regulamento atribui à AKSF "os conteúdos produzidos – provas, livros, livretos" ([regulamento](https://www.cangurudematematicabrasil.com.br/regulamento)). Rodapé das provas: "©Direitos Reservados" | **Não** |
| **Fuvest** | Acervo de exames (vestibular, Provão Paulista e outros) | Não achei a contagem ([acervo](https://www.fuvest.br/acervo/)) | Páginas com links | Médio | Não achei texto de licença no site | **Incerto** |
| **Comvest / Unicamp** | Provas da 1ª e 2ª fases com respostas esperadas e comentários | Anos de 1998 a 2026 ([Comvest](https://www.comvest.unicamp.br/vestibulares-anteriores/1a-fase-2a-fase-comentadas/)) | PDF | Médio | A Comvest "autoriza a reprodução de questões" de vestibulares anteriores, com licença não exclusiva, citando "Comvest /Vestibular Unicamp (ano)". Só vale para reprodução parcial: a prova inteira não pode ser reproduzida ([Comvest](https://www.comvest.unicamp.br/vestibulares-anteriores/1a-fase-2a-fase-comentadas/)) | **Sim, com condições** (questões avulsas e citação). A página não fala em uso comercial; confirmar com a Comvest |
| **Cebraspe, FGV, Vunesp, FCC** (concursos) | Provas de concursos públicos | Agregadores citam cerca de 28,7 mil questões só da Cebraspe ([Estudeplan](https://estudeplan.com.br/questoes/cebraspe.html)) | PDF, quase sempre em sites de terceiros ([PCI](https://www.pciconcursos.com.br/provas/cebraspe)) | Médio e superior; matemática e raciocínio lógico | Não achei termos de uso nos sites das bancas. A tese do art. 8º, IV está na seção 0 | **Incerto** (tese de ato oficial). Baixar só do site oficial da banca |
| **Portal do Professor / MEC** | Aulas e recursos feitos por professores ([MEC](https://portal.mec.gov.br/component/tags/tag/portal-do-professor)) | Não achei | HTML | Todos | O site respondeu 403 e não achei licença | **Incerto** (talvez fora do ar) |
| **BNCC / PCN** | Não é banco de questões: lista as habilidades (códigos EF/EM) | Não se aplica | PDF e HTML | Fundamental e médio | O site respondeu 403; não achei texto de licença | Usar **só como taxonomia** para mapear os 7 níveis às habilidades. Isso não exige copiar texto |
| **Khan Academy** (inclusive pt) | Exercícios e vídeos | Não achei | HTML, sem API pública documentada | Todos | O conteúdo "may not be used, distributed or otherwise exploited for any commercial purpose [...] unless otherwise previously agreed in writing" ([ToS](https://en.khanacademy.org/about/docs/khan-academy-terms-of-service)) | **Não** |
| **OpenStax** | Livros didáticos com exercícios (álgebra, pré-cálculo, estatística) | Não achei | HTML e PDF | Médio e superior | "OpenStax publishes its books under the Creative Commons Attribution-NonCommercial-ShareAlike (CC BY-NC-SA) license" ([OpenStax](https://help.openstax.org/s/article/Commercial-use-under-the-Creative-Commons-License)). Edições antigas saíram em CC BY ([Creative Commons](https://creativecommons.org/tag/openstax-college/)) | **Não** nas edições atuais. Edições antigas em CC BY talvez, conferindo a licença impressa na edição |
| **Wikilivros (pt)** | Livros colaborativos de matemática | Não achei | HTML (wiki) | Variado | Rodapé: CC BY-SA 4.0 ([Wikilivros](https://pt.wikibooks.org/wiki/Wikilivros:Direitos_de_autor)) | **Sim**, com atribuição e compartilhamento pela mesma licença. O texto adaptado também fica CC BY-SA |
| **Project Euler** | Problemas de programação e matemática | Não achei a contagem | HTML | Avançado | "Attribution-NonCommercial-ShareAlike 4.0 International (CC BY-NC-SA 4.0)" ([Project Euler](https://projecteuler.net/copyright)) | **Não** |

### Datasets abertos

| Dataset | O que tem | Quantidade | Formato | Licença declarada | Comercial |
|---|---|---|---|---|---|
| [maritaca-ai/enem](https://huggingface.co/datasets/maritaca-ai/enem) | ENEM 2022 a 2024 com alternativas, gabarito e descrição de imagens | 540 questões (180 por ano) | JSON e Parquet | Apache-2.0 | O repositório é Apache, mas **a licença não altera os direitos do INEP sobre as questões**. Na prática, vale o CC BY-ND do INEP |
| [API enem.dev](https://docs.enem.dev/) ([código](https://github.com/yunger7/enem-api)) | ENEM por ano e questão | Cerca de 2,7 mil, 2009 a 2023 (contagem de terceiros) | JSON via API | "licença GNU GPL-2.0" e "Todos os dados são públicos" | Mesma ressalva do INEP. A GPL vale para o código |
| [eduagarcia/enem_challenge](https://huggingface.co/datasets/eduagarcia/enem_challenge) | ENEM só em texto | 1.432 linhas | Parquet | Não achei (README vazio) | **Incerto** |
| [openai/gsm8k](https://huggingface.co/datasets/openai/gsm8k) | Problemas de vários passos do ensino fundamental, com solução passo a passo | 8.792 | Parquet | "mit" | **Sim.** Em inglês: precisa traduzir e revisar |
| [EleutherAI/hendrycks_math](https://huggingface.co/datasets/EleutherAI/hendrycks_math) (MATH) | Problemas de competição, níveis 1 a 5, 7 áreas | 12.500 | Parquet | "mit" | **Arriscado.** O artigo diz que são "competition mathematics problems" ([arXiv](https://arxiv.org/abs/2103.03874)). A MIT do repositório não garante os direitos de quem criou as provas originais |
| [deepmind/aqua_rat](https://huggingface.co/datasets/deepmind/aqua_rat) | Problemas algébricos de múltipla escolha (5 alternativas e justificativa) | Cerca de 98 mil | Parquet | Apache-2.0 | **Sim.** Em inglês, com qualidade irregular: filtrar |
| [google-deepmind/mathematics_dataset](https://github.com/google-deepmind/mathematics_dataset) | **Gerador** procedural (aritmética, álgebra, medidas, números, probabilidade) | 2 milhões de pares por módulo na versão pré-gerada | Código Python | Apache-2.0 | **Sim.** Serve de modelo para geradores (seção 3) |

**Leitura:** para uso comercial sem negociação, as opções mais seguras são **GSM8K, AQuA-RAT, mathematics_dataset (como código), Wikilivros e Portal da OBMEP (CC BY)**. Também entram **ENEM** (reprodução literal, sem adaptar) e **Comvest** (questões avulsas citadas). Olimpíadas (OBMEP, Canguru), Khan, OpenStax e Euler ficam fora sem contrato.

---

## 2. Reflexões: textos e citações livres

### 2.1 Acervos

| Acervo | O que tem | Termo declarado | Observação |
|---|---|---|---|
| [Portal Domínio Público (MEC)](http://www.dominiopublico.gov.br) | Cerca de 200 mil obras, mais de 174 mil em texto, em jan/2025 ([Wikipedia](https://en.wikipedia.org/wiki/Portal_Dom%C3%ADnio_P%C3%BAblico)). Está migrando para o MEC Livros ([Pravaler](https://www.pravaler.com.br/blog/dicas-de-estudo/mec-livros/)) | Obras "já em domínio público ou que tenham a sua divulgação devidamente autorizada" ([ECAD](https://www4.ecad.org.br/blog/tudo-o-que-voce-precisa-saber-sobre-dominio-publico/)) | O site respondeu 403. **Autorizado para divulgação não significa livre para uso comercial.** Confira tradutor e data de cada tradução |
| [Wikisource pt](https://pt.wikisource.org/wiki/Wikisource:Direitos_de_autor) | Textos em PD; traduções de voluntários | "Trabalhos originais ou traduções disponibilizados no Wikisource são imediatamente licenciados sob a CC-BY-SA". A referência principal é a lei dos EUA | Pouca filosofia: a [Categoria:Filosofia](https://pt.wikisource.org/wiki/Categoria:Filosofia) tem 4 páginas (Críton, Ética de Espinosa em tradução...). Traduções de voluntários servem para uso comercial em CC BY-SA |
| [Project Gutenberg](https://www.gutenberg.org/policy/license.html) | Obras originais e traduções antigas em inglês, francês e alemão | "If you strip the Project Gutenberg license and all references to Project Gutenberg from the text, you are left with a text unrestricted by U.S. intellectual property law". Também: "The copyright laws of the place where you are located also govern what you can do" | Livre nos EUA não significa livre no Brasil: confira a data de morte do autor e do tradutor. Em português há quase só autores lusos do séc. XIX ([lista pt](https://www.gutenberg.org/browse/languages/pt)); não achei Platão, Descartes, Kant ou Rousseau em português |
| [Brasiliana Guita e José Mindlin (USP)](https://www.bbm.usp.br/en/standards-and-functioning/) | Mais de 4 mil títulos em acesso aberto ([BBM Digital](https://www.bbm.usp.br/en/bbm-digital-projects/digital-bbm/)) | Uso comercial da reprodução só com pedido formal à Diretoria; crédito "Biblioteca Brasiliana Guita e José Mindlin – PRCEU/USP" ([termo](https://www.bibliotecamindlin.usp.br/documents/4/2019_Termo_de_responsabilidade_reproducao_BBM.pdf)) | Boa para pensadores brasileiros antigos. **Pedir autorização** para usar as digitalizações |

### 2.2 Regra prática para tradução (o ponto crítico)

1. **Melhor caminho, que o app já usa:** traduzir o próprio app a partir do original em PD. A tradução do app pertence ao app (art. 14).
2. **Traduzir de uma tradução antiga em PD**, por exemplo do inglês de Benjamin Jowett (1817–1893) para Platão ([Gutenberg #1497](https://www.gutenberg.org/ebooks/1497)). Antes, confira a data de morte do **tradutor**: tradutor morto depois de 1955 ainda está protegido.
3. **Wikisource e Wikilivros:** podem ser usados comercialmente, com crédito e CC BY-SA.
4. **Evitar:** traduções de editoras modernas e citações "soltas" de sites de frases. Nenhuma das duas resolve o problema de direitos.

### 2.3 Autores em domínio público no Brasil em 2026 (morte até 1955)

As datas de morte são de conhecimento geral. **Confira cada uma na Wikipédia antes de publicar**; não abri a página de cada autor.

- **Filosofia:** pré-socráticos, Sócrates, Platão, Aristóteles, Epicuro, Sêneca, Epicteto, Marco Aurélio, Agostinho, Confúcio, Laozi, Mêncio; Montaigne (1592), Descartes (1650), Pascal (1662), Espinosa (1677), Locke (1704), Hume (1776), Rousseau (1778), Kant (1804), Hegel (1831), Kierkegaard (1855), Schopenhauer (1860), Mill (1873), Marx (1883), Nietzsche (1900), Unamuno (1936), Gramsci (1937), Husserl (1938), Bergson (1941), Simone Weil (1943), Wittgenstein (1951, PD desde 2022), Dewey e Santayana (1952, PD desde 2023), **Ortega y Gasset (1955, PD desde 1º/1/2026)**. No Brasil: Tobias Barreto (1889) e Farias Brito (1917).
- **Psicologia:** Ebbinghaus (1909), William James (1910), Binet (1911), Wundt (1920), Vygotsky (1934), Pavlov (1936), Adler (1937), **Freud (1939)**, Pierre Janet (1947), Karen Horney (1952).
- **Sociologia:** Comte (1857), Tocqueville (1859), Spencer (1903), Euclides da Cunha (1909), Joaquim Nabuco (1910), Durkheim (1917), Simmel (1918), **Max Weber (1920)**, Pareto (1923), Veblen e Cooley (1929), G. H. Mead (1931), Manoel Bomfim (1932), Tönnies (1936), Halbwachs (1945), Mannheim (1947), Mauss (1950).
- **Ainda protegidos** (só paráfrase ou citação curta pelo art. 46, III): Jung (1961, livre em 2032), Camus (1960), Du Bois (1963), Russell (1970), Arendt (1975), Sartre e Fromm (1980), Piaget (1980), Beauvoir (1986), Frankl (1997), Bauman (2017), Kahneman (2024).

**Achado para o `docs/CONTEUDO.md`:** o documento põe "Weber como conceito" entre os autores com obra protegida. **Weber morreu em 1920 e está em domínio público.** Dá para usar citação literal, desde que a tradução seja do próprio app.

---

## 3. Fórmulas de geração automática com verificação

O padrão atual (`make(seed)` com `verify(params, answer)` recalculando por outro caminho) já segue a literatura. Referências para ampliar:

| Referência | Ideia aproveitável | Como vira gerador |
|---|---|---|
| [Singh, Gulwani e Rajamani, *Automatically Generating Algebra Problems*, AAAI 2012](https://mlanthology.org/aaai/2012/singh2012aaai-automatically/) | Generalizar um problema-semente em um "esqueleto" com lacunas, testar a correção com identidade polinomial (avaliar em pontos aleatórios) e podar os casos triviais | Gerador de identidades e simplificação: `verify` avalia os dois lados em 5 valores aleatórios |
| [Polozov et al., *Personalized Mathematical Word Problem Generation*, IJCAI 2015](https://www.microsoft.com/en-us/research/publication/personalized-mathematical-word-problem-generation-2/) | Separar o modelo matemático (grafo lógico) da narrativa. Os temas personalizam o texto sem mudar a conta | `make` escolhe tema e personagens de listas, e as contas ficam iguais. Multiplica a variedade sem novo `verify` |
| [GSM-Symbolic, Mirzadeh et al., 2024](https://arxiv.org/abs/2410.05229) | Templates simbólicos a partir do GSM8K. Mudar só os números já derruba modelos; a dificuldade sobe com mais cláusulas | **Problemas de várias etapas:** template com N cláusulas (N controla o nível), restrições sobre os parâmetros (resultado inteiro e positivo) e `verify` por simulação passo a passo |
| [DeepMind mathematics_dataset (Apache-2.0)](https://github.com/google-deepmind/mathematics_dataset) | Módulos com dificuldade controlada: conversão de unidades, tempo, MDC/MMC, bases, arredondamento, valor posicional, amostragem sem reposição | Lista pronta de tópicos que faltam (tempo, bases, MDC/MMC, arredondamento). O código é Apache: dá para portar a lógica com o aviso de licença |
| [Feng et al., *Exploring Automated Distractor Generation for Math MCQs*, NAACL 2024 Findings](https://arxiv.org/abs/2404.02124) | Modelos de linguagem geram distratores matematicamente válidos, mas erram ao prever os erros reais dos alunos | Distratores **por regra de erro**, não por IA (ver abaixo) |
| [Scarlatos et al., *Overgenerate-and-rank*, 2024](https://arxiv.org/pdf/2405.05144) e [DiVERT, 2024](https://arxiv.org/pdf/2406.19356) | Gerar muitos distratores e ranquear pela chance de um aluno real escolher; explicar o erro em texto | O texto do erro vira a **dica** da alternativa errada |
| [Kurdi et al., revisão sistemática, IJAIED 2020](https://link.springer.com/article/10.1007/s40593-019-00186-y) | Lacunas da área: controlar a dificuldade, automatizar templates, gerar feedback | Checklist de avaliação dos geradores novos |

**Receita sugerida para novos geradores (sem dependência nova):**
1. **Restrições antes de sortear:** escolher primeiro a resposta, depois os dados. Por exemplo, sortear x inteiro e montar `a·x + b = c` a partir dele. Isso garante resposta "bonita" sem tentativa e erro.
2. **Várias etapas:** encadear 2 a 4 operações do mesmo enredo, e o número de etapas define o nível. `verify` simula a história passo a passo, sem usar a fórmula fechada.
3. **Distratores por erro típico**, se o app adotar múltipla escolha: esquecer uma etapa, inverter a operação, somar numeradores e denominadores, errar a porcentagem (usar 1,2 em vez de 0,2), erro de sinal, unidade não convertida. Regras: cada distrator ≠ resposta, todos distintos, e cada um vem com o rótulo do erro, que vira dica.
4. **Verificação dupla**, como o app já faz: forma fechada × enumeração ou simulação, mais 200 sementes no teste.
5. **Tópicos que ainda não têm gerador** (comparando com as chaves atuais): MDC/MMC, conversão de tempo e horas, arredondamento e notação científica, juros simples e compostos, progressão aritmética e geométrica, escala e mapas, estatística (mediana e moda), probabilidade sem reposição e análise combinatória (arranjo e combinação, verificáveis por enumeração).

---

## 4. Ranking: as 5 melhores fontes

Critérios: segurança da licença para uso comercial (peso maior), volume e esforço de importação.

| # | Fonte | Licença para uso comercial | Volume | Esforço de importação | Por quê |
|---|---|---|---|---|---|
| 1 | **Geradores próprios inspirados no [mathematics_dataset](https://github.com/google-deepmind/mathematics_dataset) e no [GSM-Symbolic](https://arxiv.org/abs/2410.05229)** | Segura (código próprio; Apache-2.0 se portar a lógica) | Ilimitado | Médio (código e testes, no padrão atual) | Sem risco de direitos e já verificável. É o que o app faz de melhor |
| 2 | **[GSM8K](https://huggingface.co/datasets/openai/gsm8k)** (MIT) | Segura | 8.792 | Médio (traduzir, adaptar ao contexto brasileiro e revisar) | Problemas de várias etapas com solução passo a passo. Também servem de semente para templates |
| 3 | **[ENEM/INEP](https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/provas-e-gabaritos)** via [maritaca-ai/enem](https://huggingface.co/datasets/maritaca-ai/enem) | Boa com limite: CC BY-ND, só reprodução literal e com crédito, sem adaptar. Itens com texto ou imagem de terceiros ficam de fora | Centenas de questões de matemática por década (não achei a contagem exata) | Baixo (JSON pronto e em português) | Contexto brasileiro e níveis 4 a 6. O ND impede reescrever: a questão entra como está |
| 4 | **[Portal da OBMEP](https://portaldaobmep.impa.br/index.php/site/usar)** (CC 3.0, link para BY BR) | Provável: confirmar a variante com o IMPA | Não achei | Médio (HTML e PDF por módulo) | Material brasileiro e didático, de todos os níveis |
| 5 | **[Comvest/Unicamp](https://www.comvest.unicamp.br/vestibulares-anteriores/1a-fase-2a-fase-comentadas/)** | Autorizada para questões avulsas com citação. A página não fala de uso comercial: confirmar | 29 anos de provas | Médio (PDF; respostas esperadas ajudam a montar o gabarito) | É a única banca que declara autorização de reprodução |

Para as reflexões, a fonte n.º 1 é **original em PD com tradução própria**, como o app já faz. A seção 2.3 lista os autores em PD; Wikisource pt é o reforço com CC BY-SA.

**Riscos e pendências:**
- O advogado precisa validar quatro pontos: (a) se o rodapé CC BY-ND do gov.br cobre as provas do ENEM em PDF; (b) a tese do art. 8º, IV para bancas de concurso; (c) a variante CC do Portal da OBMEP; (d) se a autorização da Comvest vale para app pago.
- Não abri nenhum PDF grande, não fiz cadastro e não entrei em contato com ninguém. Os sites do Domínio Público, da BNCC e do Portal do Professor responderam 403.
