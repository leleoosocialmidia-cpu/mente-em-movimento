// Banco inicial de questões. Fonte única: usado no modo demonstração e para gerar supabase/seed.sql.
// Toda resposta aqui é conferida por testes (src/domain/__tests__/content.test.ts).
import { GENERATORS, generateVariant } from '../domain/generators.ts';
import type { MathLevel, MathQuestion, MathTopic } from '../domain/types.ts';

export const LEVELS: MathLevel[] = [
  { id: 1, slug: 'fundamentos', name: 'Fundamentos', description: 'Números naturais, contagem, comparação e operações básicas.' },
  { id: 2, slug: 'basica', name: 'Matemática básica', description: 'Operações, frações, decimais e porcentagens.' },
  { id: 3, slug: 'intermediario', name: 'Intermediário', description: 'Razão, proporção, regra de três, potências, raízes e expressões.' },
  { id: 4, slug: 'algebra', name: 'Pré-álgebra e álgebra', description: 'Variáveis, equações, inequações, produtos notáveis e sistemas.' },
  { id: 5, slug: 'geometria', name: 'Geometria', description: 'Figuras planas, perímetro, área, volume e ângulos.' },
  { id: 6, slug: 'avancada', name: 'Matemática avançada', description: 'Funções, exponenciais, logaritmos, trigonometria e introdução ao cálculo.' },
  { id: 7, slug: 'raciocinio', name: 'Raciocínio avançado', description: 'Combinatória, probabilidade, estatística e lógica.' },
];

const t = (id: string, levelId: number, unit: string, name: string, objectives: string[]): MathTopic => ({
  id, levelId, unit, name, objectives,
});

export const TOPICS: MathTopic[] = [
  t('fundamentos.contagem', 1, 'Números naturais', 'Contagem', ['Contar elementos de intervalos', 'Evitar o erro de "cerca e poste"']),
  t('fundamentos.comparacao', 1, 'Números naturais', 'Comparação de quantidades', ['Comparar números pelo valor posicional']),
  t('fundamentos.operacoes', 1, 'Operações', 'Operações básicas', ['Resolver problemas com as quatro operações']),
  t('basica.fracoes', 2, 'Números racionais', 'Frações', ['Somar e subtrair frações', 'Interpretar parte de um todo']),
  t('basica.decimais', 2, 'Números racionais', 'Decimais', ['Multiplicar e dividir decimais']),
  t('basica.porcentagem', 2, 'Números racionais', 'Porcentagem', ['Calcular porcentagens', 'Entender aumentos e descontos sucessivos']),
  t('intermediario.razao-proporcao', 3, 'Proporcionalidade', 'Razão e proporção', ['Dividir em partes proporcionais']),
  t('intermediario.regra-de-tres', 3, 'Proporcionalidade', 'Regra de três', ['Distinguir grandezas diretas e inversas']),
  t('intermediario.potencias-raizes', 3, 'Potências', 'Potências e raízes', ['Calcular potências e raízes exatas']),
  t('intermediario.expressoes', 3, 'Expressões', 'Expressões numéricas', ['Respeitar a ordem das operações']),
  t('algebra.equacoes', 4, 'Equações', 'Equações do 1º grau', ['Isolar a incógnita', 'Conferir por substituição']),
  t('algebra.inequacoes', 4, 'Equações', 'Inequações', ['Inverter o sinal ao multiplicar por negativo']),
  t('algebra.produtos-notaveis', 4, 'Expressões algébricas', 'Produtos notáveis', ['Usar (a + b)² = a² + 2ab + b²']),
  t('algebra.sistemas', 4, 'Equações', 'Sistemas de equações', ['Resolver por adição e substituição']),
  t('geometria.perimetros', 5, 'Figuras planas', 'Perímetro', ['Calcular perímetros de polígonos']),
  t('geometria.areas', 5, 'Figuras planas', 'Área', ['Calcular áreas de retângulos e triângulos']),
  t('geometria.volumes', 5, 'Sólidos', 'Volume', ['Calcular volume de prismas', 'Converter dm³ em litros']),
  t('geometria.angulos', 5, 'Figuras planas', 'Ângulos', ['Usar a soma dos ângulos internos do triângulo']),
  t('avancada.funcoes', 6, 'Funções', 'Funções e polinômios', ['Avaliar funções polinomiais']),
  t('avancada.exponenciais-logaritmos', 6, 'Funções', 'Exponenciais e logaritmos', ['Resolver equações exponenciais simples', 'Calcular logaritmos exatos']),
  t('avancada.trigonometria', 6, 'Trigonometria', 'Trigonometria', ['Conhecer seno e cosseno de ângulos notáveis']),
  t('avancada.calculo-intro', 6, 'Cálculo', 'Introdução ao cálculo', ['Derivar potências de x']),
  t('raciocinio.combinatoria', 7, 'Contagem avançada', 'Combinatória', ['Permutações', 'Combinações']),
  t('raciocinio.probabilidade', 7, 'Incerteza', 'Probabilidade', ['Contar casos favoráveis e possíveis']),
  t('raciocinio.estatistica', 7, 'Dados', 'Estatística', ['Média e mediana']),
  t('raciocinio.logica', 7, 'Lógica', 'Lógica matemática', ['Silogismos e quantificadores']),
];

type Q = Omit<MathQuestion, 'version' | 'status' | 'source'>;
const num = (value: number, tolerance?: number) => ({ kind: 'numeric' as const, value, tolerance });

const MANUAL: Q[] = [
  {
    id: 'f-cont-1', topicId: 'fundamentos.contagem', difficulty: 1,
    statement: 'Quantos números inteiros existem de 15 a 23, incluindo os dois extremos?',
    answer: num(9),
    hints: ['Contar de 15 a 23 é o mesmo que contar de 1 até quanto?'],
    explanation: ['A diferença 23 − 15 = 8 conta os "passos" entre os números.', 'Como os dois extremos entram, somamos 1: 8 + 1 = 9.'],
    alternativeMethod: 'Liste: 15, 16, 17, 18, 19, 20, 21, 22, 23 — são 9.',
  },
  {
    id: 'f-comp-1', topicId: 'fundamentos.comparacao', difficulty: 1,
    statement: 'Qual destes números é o maior?',
    options: [{ id: 'a', text: '4.083' }, { id: 'b', text: '4.308' }, { id: 'c', text: '4.038' }, { id: 'd', text: '4.380' }],
    answer: { kind: 'choice', correctOptionId: 'd' },
    hints: ['Compare casa por casa, da esquerda para a direita.'],
    explanation: ['Todos têm 4 milhares.', 'Nas centenas, 4.308 e 4.380 têm 3; os outros têm 0.', 'Nas dezenas, 8 > 0, então 4.380 é o maior.'],
  },
  {
    id: 'f-op-1', topicId: 'fundamentos.operacoes', difficulty: 2,
    statement: 'Um ônibus faz 4 viagens por dia, levando 38 passageiros em cada uma. Quantos passageiros ele leva em 5 dias?',
    answer: num(760),
    hints: ['Descubra primeiro quantos passageiros ele leva em um dia.'],
    explanation: ['Por dia: 4 × 38 = 152 passageiros.', 'Em 5 dias: 5 × 152 = 760.'],
    alternativeMethod: 'Total de viagens: 4 × 5 = 20; 20 × 38 = 760.',
  },
  {
    id: 'b-frac-1', topicId: 'basica.fracoes', difficulty: 2,
    statement: 'Quanto é 1/2 + 1/3? Responda como fração (ex.: 2/7) ou decimal.',
    answer: num(5 / 6, 0.001),
    hints: ['Para somar frações, elas precisam do mesmo denominador. Qual é um múltiplo comum de 2 e 3?'],
    explanation: ['O menor múltiplo comum de 2 e 3 é 6.', '1/2 = 3/6 e 1/3 = 2/6.', '3/6 + 2/6 = 5/6.'],
  },
  {
    id: 'b-frac-2', topicId: 'basica.fracoes', difficulty: 3,
    statement: 'Ana comeu 3/8 de uma pizza e Bruno comeu 1/4. Que fração da pizza sobrou?',
    answer: num(3 / 8, 0.001),
    hints: ['Escreva 1/4 com denominador 8.'],
    explanation: ['1/4 = 2/8.', 'Comeram 3/8 + 2/8 = 5/8.', 'Sobrou 8/8 − 5/8 = 3/8.'],
  },
  {
    id: 'b-dec-1', topicId: 'basica.decimais', difficulty: 2,
    statement: 'Quanto é 2,5 × 0,4?',
    answer: num(1),
    hints: ['Multiplique como inteiros (25 × 4) e depois conte as casas decimais.'],
    explanation: ['25 × 4 = 100.', 'Há uma casa decimal em 2,5 e uma em 0,4: duas no total.', '100 com duas casas decimais é 1,00 = 1.'],
    alternativeMethod: '0,4 = 2/5, e 2,5 × 2/5 = 5/5 = 1.',
  },
  {
    id: 'b-pct-1', topicId: 'basica.porcentagem', difficulty: 3,
    statement: 'Uma camiseta custava R$ 80. Teve aumento de 10% e, depois, desconto de 10% sobre o novo preço. Qual é o preço final, em reais?',
    answer: num(79.2, 0.001),
    hints: ['O desconto de 10% é calculado sobre qual valor: o original ou o novo?'],
    explanation: ['Com aumento: 80 × 1,10 = 88.', 'Com desconto sobre 88: 88 × 0,90 = 79,20.', 'Aumento e desconto de mesma taxa não se anulam: o resultado final é 1,1 × 0,9 = 0,99 do original.'],
  },
  {
    id: 'i-razao-1', topicId: 'intermediario.razao-proporcao', difficulty: 2,
    statement: 'Em uma turma, a razão entre meninas e meninos é 3 : 2. Se a turma tem 30 estudantes, quantas são meninas?',
    answer: num(18),
    hints: ['A razão 3 : 2 divide a turma em quantas partes iguais?'],
    explanation: ['São 3 + 2 = 5 partes.', 'Cada parte vale 30 ÷ 5 = 6 estudantes.', 'Meninas: 3 × 6 = 18.'],
  },
  {
    id: 'i-r3-1', topicId: 'intermediario.regra-de-tres', difficulty: 3,
    statement: 'Seis pedreiros constroem um muro em 10 dias. Trabalhando no mesmo ritmo, em quantos dias 4 pedreiros constroem o mesmo muro?',
    answer: num(15),
    hints: ['Com menos pedreiros, o prazo aumenta ou diminui? Que tipo de proporção é essa?'],
    explanation: ['As grandezas são inversamente proporcionais.', 'Trabalho total: 6 × 10 = 60 "pedreiro-dias".', 'Com 4 pedreiros: 60 ÷ 4 = 15 dias.'],
  },
  {
    id: 'i-pot-1', topicId: 'intermediario.potencias-raizes', difficulty: 2,
    statement: 'Quanto vale 2⁵ − √81?',
    answer: num(23),
    hints: ['2⁵ é 2 multiplicado por ele mesmo quantas vezes?'],
    explanation: ['2⁵ = 2 × 2 × 2 × 2 × 2 = 32.', '√81 = 9, pois 9 × 9 = 81.', '32 − 9 = 23.'],
  },
  {
    id: 'i-expr-1', topicId: 'intermediario.expressoes', difficulty: 3,
    statement: 'Calcule: 18 − 3 × (4 + 2) ÷ 9',
    answer: num(16),
    hints: ['Parênteses primeiro; depois multiplicação e divisão, da esquerda para a direita.'],
    explanation: ['Parênteses: 4 + 2 = 6.', '3 × 6 = 18; 18 ÷ 9 = 2.', '18 − 2 = 16.'],
  },
  {
    id: 'a-eq-1', topicId: 'algebra.equacoes', difficulty: 2,
    statement: 'Resolva: 3x − 7 = 11. Qual é o valor de x?',
    answer: num(6),
    hints: ['Some 7 aos dois lados da equação.'],
    explanation: ['3x = 11 + 7 = 18.', 'x = 18 ÷ 3 = 6.', 'Conferência: 3 × 6 − 7 = 11.'],
  },
  {
    id: 'a-ineq-1', topicId: 'algebra.inequacoes', difficulty: 3,
    statement: 'Qual é a solução da inequação −2x + 5 > 1?',
    options: [{ id: 'a', text: 'x > 2' }, { id: 'b', text: 'x < 2' }, { id: 'c', text: 'x > −2' }, { id: 'd', text: 'x < −2' }],
    answer: { kind: 'choice', correctOptionId: 'b' },
    hints: ['O que acontece com o sinal da desigualdade quando dividimos por um número negativo?'],
    explanation: ['−2x > 1 − 5, ou seja, −2x > −4.', 'Dividindo por −2, o sinal se inverte: x < 2.', 'Teste: x = 0 dá 5 > 1 (verdadeiro); x = 3 dá −1 > 1 (falso).'],
  },
  {
    id: 'a-prod-1', topicId: 'algebra.produtos-notaveis', difficulty: 3,
    statement: 'Se a + b = 7 e ab = 10, quanto vale a² + b²?',
    answer: num(29),
    hints: ['Desenvolva (a + b)². Onde aparece a² + b²?'],
    explanation: ['(a + b)² = a² + 2ab + b².', '49 = a² + b² + 20.', 'a² + b² = 29.'],
    alternativeMethod: 'Os números são 2 e 5 (somam 7, multiplicam 10): 4 + 25 = 29.',
  },
  {
    id: 'a-sis-1', topicId: 'algebra.sistemas', difficulty: 3,
    statement: 'No sistema x + y = 10 e x − y = 4, qual é o valor de x?',
    answer: num(7),
    hints: ['Somar as duas equações elimina uma das incógnitas.'],
    explanation: ['Somando: 2x = 14.', 'x = 7 (e y = 3).', 'Conferência: 7 + 3 = 10 e 7 − 3 = 4.'],
  },
  {
    id: 'g-per-1', topicId: 'geometria.perimetros', difficulty: 1,
    statement: 'Qual é o perímetro, em cm, de um quadrado com lado de 7 cm?',
    answer: num(28),
    hints: ['Perímetro é a soma de todos os lados.'],
    explanation: ['O quadrado tem 4 lados iguais.', '4 × 7 = 28 cm.'],
  },
  {
    id: 'g-area-1', topicId: 'geometria.areas', difficulty: 2,
    statement: 'Um triângulo tem base de 10 cm e altura de 6 cm. Qual é a sua área, em cm²?',
    answer: num(30),
    hints: ['Um triângulo é metade de um retângulo com a mesma base e altura.'],
    explanation: ['Área = base × altura ÷ 2.', '10 × 6 ÷ 2 = 30 cm².'],
  },
  {
    id: 'g-vol-1', topicId: 'geometria.volumes', difficulty: 2,
    statement: 'Uma caixa-d’água tem forma de bloco retangular com 4 dm × 5 dm × 3 dm. Quantos litros ela comporta?',
    answer: num(60),
    hints: ['Calcule o volume em dm³. Quantos litros cabem em 1 dm³?'],
    explanation: ['Volume = 4 × 5 × 3 = 60 dm³.', '1 dm³ = 1 litro, então são 60 litros.'],
  },
  {
    id: 'g-ang-1', topicId: 'geometria.angulos', difficulty: 2,
    statement: 'Dois ângulos internos de um triângulo medem 48° e 67°. Quanto mede o terceiro, em graus?',
    answer: num(65),
    hints: ['Quanto vale a soma dos ângulos internos de qualquer triângulo?'],
    explanation: ['A soma é 180°.', '48 + 67 = 115.', '180 − 115 = 65°.'],
  },
  {
    id: 'av-func-1', topicId: 'avancada.funcoes', difficulty: 2,
    statement: 'Se f(x) = 2x² − 3x + 1, quanto vale f(3)?',
    answer: num(10),
    hints: ['Substitua x por 3 e respeite a potência antes da multiplicação.'],
    explanation: ['2 × 3² = 2 × 9 = 18.', '3 × 3 = 9.', '18 − 9 + 1 = 10.'],
  },
  {
    id: 'av-log-1', topicId: 'avancada.exponenciais-logaritmos', difficulty: 3,
    statement: 'Quanto vale log₂ 64?',
    answer: num(6),
    hints: ['Pergunte: 2 elevado a quanto dá 64?'],
    explanation: ['log₂ 64 = y significa 2ʸ = 64.', '2⁶ = 64, então y = 6.'],
  },
  {
    id: 'av-exp-1', topicId: 'avancada.exponenciais-logaritmos', difficulty: 4,
    statement: 'Resolva: 2^(x + 1) = 32. Qual é o valor de x?',
    answer: num(4),
    hints: ['Escreva 32 como potência de 2.'],
    explanation: ['32 = 2⁵.', 'Então x + 1 = 5.', 'x = 4.'],
  },
  {
    id: 'av-trig-1', topicId: 'avancada.trigonometria', difficulty: 3,
    statement: 'Quanto vale sen 30° + cos 60°?',
    answer: num(1),
    hints: ['Lembre dos valores no triângulo equilátero dividido ao meio.'],
    explanation: ['sen 30° = 1/2.', 'cos 60° = 1/2.', '1/2 + 1/2 = 1.'],
    alternativeMethod: '30° e 60° são complementares, então sen 30° = cos 60°; a soma é 2 × 1/2.',
  },
  {
    id: 'av-calc-1', topicId: 'avancada.calculo-intro', difficulty: 4,
    statement: 'Qual é a derivada de f(x) = x³ no ponto x = 2?',
    answer: num(12),
    hints: ['A regra da potência diz que a derivada de xⁿ é n·xⁿ⁻¹.'],
    explanation: ['f′(x) = 3x².', 'f′(2) = 3 × 4 = 12.'],
    alternativeMethod: 'Pela definição: ((2 + h)³ − 8)/h = 12 + 6h + h², que tende a 12 quando h → 0.',
  },
  {
    id: 'r-comb-1', topicId: 'raciocinio.combinatoria', difficulty: 3,
    statement: 'Quantos anagramas tem a palavra AMOR?',
    answer: num(24),
    hints: ['Quantas letras podem ocupar a primeira posição? E a segunda?'],
    explanation: ['As 4 letras são distintas.', 'Permutações: 4! = 4 × 3 × 2 × 1 = 24.'],
  },
  {
    id: 'r-comb-2', topicId: 'raciocinio.combinatoria', difficulty: 4,
    statement: 'De um grupo de 6 pessoas, quantas comissões diferentes de 2 pessoas podem ser formadas?',
    answer: num(15),
    hints: ['A comissão {Ana, Bia} é a mesma que {Bia, Ana}. A ordem importa?'],
    explanation: ['Pares ordenados: 6 × 5 = 30.', 'Cada comissão foi contada 2 vezes: 30 ÷ 2 = 15.'],
  },
  {
    id: 'r-prob-1', topicId: 'raciocinio.probabilidade', difficulty: 3,
    statement: 'Uma moeda honesta é lançada 3 vezes. Qual é a probabilidade de sair exatamente 2 caras? Responda como fração ou decimal.',
    answer: num(3 / 8, 0.001),
    hints: ['Quantas sequências possíveis existem? Liste as que têm duas caras.'],
    explanation: ['São 2³ = 8 sequências igualmente prováveis.', 'Com exatamente 2 caras: KKC, KCK, CKK — 3 sequências.', 'Probabilidade = 3/8 = 0,375.'],
  },
  {
    id: 'r-est-1', topicId: 'raciocinio.estatistica', difficulty: 2,
    statement: 'Qual é a média aritmética de 4, 8, 6, 10 e 7?',
    answer: num(7),
    hints: ['Some os valores e divida pela quantidade de valores.'],
    explanation: ['Soma: 4 + 8 + 6 + 10 + 7 = 35.', 'Quantidade: 5.', 'Média: 35 ÷ 5 = 7.'],
  },
  {
    id: 'r-est-2', topicId: 'raciocinio.estatistica', difficulty: 3,
    statement: 'Qual é a mediana de 3, 9, 1, 7, 5, 11?',
    answer: num(6),
    hints: ['Coloque os valores em ordem. Com quantidade par, o que fazer com os dois do meio?'],
    explanation: ['Em ordem: 1, 3, 5, 7, 9, 11.', 'Os dois centrais são 5 e 7.', 'Mediana = (5 + 7) ÷ 2 = 6.'],
  },
  {
    id: 'r-log-1', topicId: 'raciocinio.logica', difficulty: 3,
    statement: 'Se todo A é B e nenhum B é C, o que se pode concluir?',
    options: [
      { id: 'a', text: 'Algum A é C' },
      { id: 'b', text: 'Nenhum A é C' },
      { id: 'c', text: 'Todo C é A' },
      { id: 'd', text: 'Nada se pode concluir' },
    ],
    answer: { kind: 'choice', correctOptionId: 'b' },
    hints: ['Desenhe B como um círculo, A dentro dele e C fora.'],
    explanation: ['Todo A está dentro de B.', 'Nada de B toca C.', 'Logo, nada de A toca C: nenhum A é C.'],
  },
];

// 20 variações por gerador: com 3 exercícios por nível por dia, reduz repetições.
const VARIANT_SEEDS = [11, 23, 37, ...Array.from({ length: 17 }, (_, i) => 101 + i * 7)];

export const QUESTIONS: MathQuestion[] = [
  ...MANUAL.map((q) => ({ ...q, version: 1, status: 'approved' as const, source: 'manual' as const })),
  // Sementes diferentes podem gerar o mesmo enunciado; mantém só a primeira.
  ...Object.keys(GENERATORS)
    .flatMap((g) => VARIANT_SEEDS.map((s) => generateVariant(g, s)))
    .filter((q, i, all) => all.findIndex((x) => x.statement === q.statement) === i),
];

/** Uma questão por nível (a mais fácil, manual) para a avaliação diagnóstica. */
export function diagnosticQuestions(): MathQuestion[] {
  const levelOf = new Map(TOPICS.map((tp) => [tp.id, tp.levelId]));
  return LEVELS.map((l) =>
    QUESTIONS.filter((q) => q.source === 'manual' && levelOf.get(q.topicId) === l.id).sort(
      (a, b) => a.difficulty - b.difficulty,
    )[0],
  ).filter(Boolean);
}
