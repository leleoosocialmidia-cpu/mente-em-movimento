import { checkAnswer } from './answers.ts';
import type { MathQuestion } from './types.ts';

/** PRNG determinístico (mulberry32): a mesma semente gera sempre a mesma variação. */
function rng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { int: (min: number, max: number) => min + Math.floor(next() * (max - min + 1)) };
}

const fmt = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 4 });

/** Polinômio legível: [[3, 'x²'], [-1, 'x'], [0, '']] → "3x² − x" (sem coeficiente 1 nem termo zero). */
const poly = (terms: [number, string][]) =>
  terms
    .filter(([k]) => k !== 0)
    .map(([k, v], i) => (i === 0 ? (k < 0 ? '−' : '') : k < 0 ? ' − ' : ' + ') + (Math.abs(k) === 1 && v ? '' : Math.abs(k)) + v)
    .join('') || '0';

interface Generator {
  topicId: string;
  difficulty: MathQuestion['difficulty'];
  make(seed: number): Omit<MathQuestion, 'id' | 'version' | 'topicId' | 'difficulty' | 'status' | 'source'> & {
    params: Record<string, number>;
  };
  /** Verificação independente: recalcula a resposta por outro caminho a partir dos parâmetros. */
  verify(params: Record<string, number>, answer: number): boolean;
}

export const GENERATORS: Record<string, Generator> = {
  'soma-subtracao': {
    topicId: 'fundamentos.operacoes',
    difficulty: 1,
    make(seed) {
      const r = rng(seed);
      const a = r.int(12, 60), b = r.int(5, 40), c = r.int(1, a);
      // o modelo é sorteado depois dos números: a mesma semente mantém a mesma resposta
      const statement = [
        `Uma biblioteca tinha ${a} livros. Recebeu ${b} doações e emprestou ${c}. Quantos livros ficaram na biblioteca?`,
        `Uma banca de feira abriu o dia com ${a} caixas de tomate. Chegaram ${b} caixas do fornecedor e foram vendidas ${c}. Quantas caixas sobraram?`,
        `Lia tinha R$ ${a} na conta. Recebeu um Pix de R$ ${b} e pagou um boleto de R$ ${c}. Com quantos reais ela ficou?`,
        `Um ônibus saiu do terminal com ${a} passageiros. No ponto seguinte subiram ${b} e desceram ${c}. Quantos passageiros seguiram viagem?`,
      ][r.int(0, 3)];
      return {
        params: { a, b, c },
        statement,
        answer: { kind: 'numeric', value: a + b - c },
        hints: ['Primeiro some o que entrou; depois subtraia o que saiu.'],
        explanation: [`Entraram ${b}: ${a} + ${b} = ${a + b}.`, `Saíram ${c}: ${a + b} − ${c} = ${a + b - c}.`],
        alternativeMethod: `Também dá para fazer o saldo primeiro: ${b} − ${c} = ${b - c}, e então ${a} + (${b - c}) = ${a + b - c}.`,
      };
    },
    verify: ({ a, b, c }, ans) => {
      let n = a; // contagem unitária, independente da fórmula
      for (let i = 0; i < b; i++) n++;
      for (let i = 0; i < c; i++) n--;
      return n === ans;
    },
  },
  porcentagem: {
    topicId: 'basica.porcentagem',
    difficulty: 2,
    make(seed) {
      const r = rng(seed);
      const p = [5, 10, 15, 20, 25, 30, 40, 50, 75][r.int(0, 8)];
      const n = r.int(2, 40) * 20;
      const ans = (n * p) / 100;
      const statement = [
        `Quanto é ${p}% de ${n}?`,
        `Uma TV de R$ ${n} está com ${p}% de desconto. De quantos reais é o desconto?`,
        `A conta de luz de R$ ${n} vai subir ${p}% com a bandeira vermelha. De quantos reais é o aumento?`,
        `Uma receita de pão leva ${n} g de farinha, e ${p}% dela pode ser integral. Quantos gramas de farinha integral dá para usar?`,
      ][r.int(0, 3)];
      return {
        params: { p, n },
        statement,
        answer: { kind: 'numeric', value: ans },
        hints: ['Porcentagem significa "por cem". Quanto é 1% desse valor?'],
        explanation: [`1% de ${n} é ${n} ÷ 100 = ${fmt(n / 100)}.`, `${p}% é ${p} × ${fmt(n / 100)} = ${fmt(ans)}.`],
        alternativeMethod: `Escreva ${p}% como fração: ${p}/100 × ${n} = ${fmt(ans)}.`,
      };
    },
    verify: ({ p, n }, ans) => Math.abs((ans / n) * 100 - p) < 1e-9,
  },
  'regra-de-tres': {
    topicId: 'intermediario.regra-de-tres',
    difficulty: 2,
    make(seed) {
      const r = rng(seed);
      const unit = r.int(2, 9), k = r.int(2, 6), n = r.int(7, 15);
      const c = unit * k;
      const item = ['cadernos', 'quilos de feijão', 'litros de leite', 'passagens de ônibus'][r.int(0, 3)];
      return {
        params: { k, c, n },
        statement: `${k} ${item} custam R$ ${c}. Mantendo o mesmo preço por unidade, quanto custam ${n} ${item} (em reais)?`,
        answer: { kind: 'numeric', value: (c * n) / k },
        hints: ['As grandezas são diretamente proporcionais: mais cadernos, maior o custo na mesma razão.'],
        explanation: [`Monte a proporção: ${k}/${c} = ${n}/x.`, `x = ${c} × ${n} ÷ ${k} = ${fmt((c * n) / k)}.`],
        alternativeMethod: `Pelo preço por unidade: ${c} ÷ ${k} = ${unit} reais cada; ${n} × ${unit} = ${n * unit}.`,
      };
    },
    verify: ({ k, c, n }, ans) => Math.abs((c / k) * n - ans) < 1e-9,
  },
  'equacao-1-grau': {
    topicId: 'algebra.equacoes',
    difficulty: 2,
    make(seed) {
      const r = rng(seed);
      const x = r.int(-9, 12), a = r.int(2, 9), b = r.int(-20, 20);
      const c = a * x + b;
      const bTxt = b >= 0 ? `+ ${b}` : `− ${-b}`;
      return {
        params: { a, b, c },
        statement: `Resolva a equação: ${poly([[a, 'x'], [b, '']])} = ${c}. Qual é o valor de x?`,
        answer: { kind: 'numeric', value: x },
        hints: ['Isole o termo com x: o que precisa sair do lado esquerdo primeiro?'],
        explanation: [
          b >= 0
            ? `Subtraia ${b} dos dois lados: ${a}x = ${c} − ${b} = ${c - b}.`
            : `Some ${-b} aos dois lados: ${a}x = ${c} + ${-b} = ${c - b}.`,
          `Divida os dois lados por ${a}: x = ${c - b} ÷ ${a} = ${x}.`,
          `Conferência: ${a} × (${x})${b ? ` ${bTxt}` : ''} = ${c}.`,
        ],
      };
    },
    verify: ({ a, b, c }, ans) => a * ans + b === c, // substituição
  },
  'area-retangulo': {
    topicId: 'geometria.areas',
    difficulty: 1,
    make(seed) {
      const r = rng(seed);
      const w = r.int(3, 15), h = r.int(2, 12);
      return {
        params: { w, h },
        statement: `Um terreno retangular mede ${w} m por ${h} m. Qual é a sua área, em m²?`,
        answer: { kind: 'numeric', value: w * h },
        hints: ['Imagine o terreno dividido em quadrados de 1 m × 1 m. Quantos cabem em cada fileira?'],
        explanation: [`Área do retângulo = base × altura.`, `${w} × ${h} = ${w * h} m².`],
      };
    },
    verify: ({ w, h }, ans) => {
      let squares = 0;
      for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) squares++;
      return squares === ans;
    },
  },
  'valor-funcao': {
    topicId: 'avancada.funcoes',
    difficulty: 2,
    make(seed) {
      const r = rng(seed);
      const a = r.int(1, 4), b = r.int(-6, 6), c = r.int(-9, 9), k = r.int(-3, 4);
      const ans = a * k * k + b * k + c;
      return {
        params: { a, b, c, k },
        statement: `Se f(x) = ${poly([[a, 'x²'], [b, 'x'], [c, '']])}, quanto vale f(${k})?`,
        answer: { kind: 'numeric', value: ans },
        hints: [`Substitua x por ${k}. Calcule a potência antes das multiplicações.`],
        explanation: [
          `${a} × (${k})² = ${a} × ${k * k} = ${a * k * k}.`,
          `${b} × (${k}) = ${b * k}.`,
          `Somando tudo: ${a * k * k} + (${b * k}) + (${c}) = ${ans}.`,
        ],
      };
    },
    verify: ({ a, b, c, k }, ans) => (a * k + b) * k + c === ans, // método de Horner
  },
  // ---------------------------------------------------------------- nível 1
  'contagem-intervalo': {
    topicId: 'fundamentos.contagem',
    difficulty: 1,
    make(seed) {
      const r = rng(seed);
      const a = r.int(3, 60), b = a + r.int(5, 40);
      const statement = [
        `Quantos números inteiros existem de ${a} a ${b}, incluindo os dois extremos?`,
        `Para a escola, Davi precisa ler um livro da página ${a} até a página ${b}, inclusive. Quantas páginas ele vai ler?`,
        `No posto de saúde, foram chamadas as senhas de ${a} a ${b}, inclusive. Quantas pessoas foram chamadas?`,
        `Numa rua, as casas de um lado são numeradas de um em um, de ${a} a ${b}. Quantas casas há desse lado?`,
      ][r.int(0, 3)];
      return {
        params: { a, b },
        statement,
        answer: { kind: 'numeric', value: b - a + 1 },
        hints: ['A diferença entre os extremos conta os "passos". E os próprios extremos?'],
        explanation: [`${b} − ${a} = ${b - a} passos entre o primeiro e o último.`, `Somando 1 (o primeiro número também conta): ${b - a + 1}.`],
      };
    },
    verify: ({ a, b }, ans) => {
      let n = 0;
      for (let i = a; i <= b; i++) n++;
      return n === ans;
    },
  },
  'maior-menos-menor': {
    topicId: 'fundamentos.comparacao',
    difficulty: 1,
    make(seed) {
      const r = rng(seed);
      const xs = [r.int(100, 999), r.int(100, 999), r.int(100, 999), r.int(100, 999)];
      const max = Math.max(...xs), min = Math.min(...xs);
      return {
        params: { a: xs[0], b: xs[1], c: xs[2], d: xs[3] },
        statement: `Entre os números ${xs.join(', ')}, qual é a diferença entre o maior e o menor?`,
        answer: { kind: 'numeric', value: max - min },
        hints: ['Compare primeiro as centenas, depois as dezenas, depois as unidades.'],
        explanation: [`Maior: ${max}. Menor: ${min}.`, `${max} − ${min} = ${max - min}.`],
      };
    },
    verify: ({ a, b, c, d }, ans) => {
      const s = [a, b, c, d].sort((x, y) => x - y);
      return s[3] - s[0] === ans;
    },
  },
  // ---------------------------------------------------------------- nível 2
  'soma-fracoes': {
    topicId: 'basica.fracoes',
    difficulty: 2,
    make(seed) {
      const r = rng(seed);
      const b = r.int(2, 9), d = r.int(2, 9), a = r.int(1, b - 1), c = r.int(1, d - 1);
      const num = a * d + c * b, den = b * d;
      return {
        params: { a, b, c, d },
        statement: `Quanto é ${a}/${b} + ${c}/${d}? Responda como fração (no formato a/b) ou decimal.`,
        answer: { kind: 'numeric', value: num / den, tolerance: 0.001 },
        hints: ['Escreva as duas frações com o mesmo denominador.'],
        explanation: [
          `Denominador comum: ${b} × ${d} = ${den}.`,
          `${a}/${b} = ${a * d}/${den} e ${c}/${d} = ${c * b}/${den}.`,
          `Soma: ${num}/${den}${num % den === 0 ? ` = ${num / den}` : ` ≈ ${fmt(num / den)}`}.`,
        ],
      };
    },
    verify: ({ a, b, c, d }, ans) => {
      const gcd = (x: number, y: number): number => (y ? gcd(y, x % y) : x);
      const l = (b * d) / gcd(b, d); // pelo MMC, caminho diferente do da explicação
      return Math.abs(((a * l) / b + (c * l) / d) / l - ans) < 1e-9;
    },
  },
  'produto-decimais': {
    topicId: 'basica.decimais',
    difficulty: 2,
    make(seed) {
      const r = rng(seed);
      const a = r.int(11, 99), b = r.int(2, 9);
      const ans = (a * b) / 100;
      return {
        params: { a, b },
        statement: `Quanto é ${fmt(a / 10)} × ${fmt(b / 10)}?`,
        answer: { kind: 'numeric', value: ans, tolerance: 1e-9 },
        hints: ['Multiplique como se fossem inteiros e depois conte as casas decimais.'],
        explanation: [`${a} × ${b} = ${a * b}.`, `Há duas casas decimais no total: ${fmt(ans)}.`],
      };
    },
    verify: ({ a, b }, ans) => {
      let s = 0;
      for (let i = 0; i < b; i++) s += a; // soma repetida
      return Math.abs(s / 100 - ans) < 1e-9;
    },
  },
  // ---------------------------------------------------------------- nível 3
  'divisao-proporcional': {
    topicId: 'intermediario.razao-proporcao',
    difficulty: 2,
    make(seed) {
      const r = rng(seed);
      const p = r.int(1, 5), q = r.int(p + 1, 7), k = r.int(3, 30);
      const total = k * (p + q), ans = Math.max(p, q) * k;
      const statement = [
        `Divida R$ ${total} entre duas pessoas em partes proporcionais a ${p} e ${q}. Quanto recebe quem fica com a maior parte, em reais?`,
        `Duas sócias investiram numa lanchonete na razão ${p} para ${q} e vão dividir um lucro de R$ ${total} na mesma razão. Quanto recebe quem investiu mais, em reais?`,
        `Uma receita usa açúcar e farinha na razão ${p} : ${q}, somando ${total} g. Quantos gramas tem o ingrediente que entra em maior quantidade?`,
        `Dois irmãos dividiram a conta de R$ ${total} da viagem na razão ${p} : ${q} dos dias que cada um ficou. Quanto pagou quem ficou mais dias, em reais?`,
      ][r.int(0, 3)];
      return {
        params: { p, q, total },
        statement,
        answer: { kind: 'numeric', value: ans },
        hints: [`A razão ${p} : ${q} divide o total em quantas partes iguais?`],
        explanation: [`${p} + ${q} = ${p + q} partes.`, `Cada parte vale ${total} ÷ ${p + q} = ${k}.`, `Maior parte: ${Math.max(p, q)} × ${k} = ${ans}.`],
      };
    },
    verify: ({ p, q, total }, ans) => {
      const other = total - ans; // as duas partes somam o total e mantêm a razão
      return other >= 0 && Math.abs(ans * Math.min(p, q) - other * Math.max(p, q)) < 1e-9;
    },
  },
  'potencia-menos-raiz': {
    topicId: 'intermediario.potencias-raizes',
    difficulty: 2,
    make(seed) {
      const r = rng(seed);
      const a = r.int(2, 5), n = r.int(2, 4), b = r.int(2, 15);
      const ans = a ** n - b;
      return {
        params: { a, n, b },
        statement: `Quanto vale ${a}${['', '', '²', '³', '⁴'][n]} − √${b * b}?`,
        answer: { kind: 'numeric', value: ans },
        hints: ['Calcule a potência e a raiz separadamente.'],
        explanation: [`${a}${['', '', '²', '³', '⁴'][n]} = ${a ** n}.`, `√${b * b} = ${b}, pois ${b} × ${b} = ${b * b}.`, `${a ** n} − ${b} = ${ans}.`],
      };
    },
    verify: ({ a, n, b }, ans) => {
      let p = 1;
      for (let i = 0; i < n; i++) p *= a;
      return p - Math.sqrt(b * b) === ans;
    },
  },
  // ---------------------------------------------------------------- nível 4
  'sistema-soma-diferenca': {
    topicId: 'algebra.sistemas',
    difficulty: 3,
    make(seed) {
      const r = rng(seed);
      const x = r.int(3, 30), y = r.int(1, x - 1);
      return {
        params: { s: x + y, d: x - y },
        statement: `No sistema x + y = ${x + y} e x − y = ${x - y}, qual é o valor de x?`,
        answer: { kind: 'numeric', value: x },
        hints: ['Some as duas equações: o que acontece com y?'],
        explanation: [`Somando: 2x = ${x + y} + ${x - y} = ${2 * x}.`, `x = ${x} (e y = ${y}).`, `Conferência: ${x} + ${y} = ${x + y} e ${x} − ${y} = ${x - y}.`],
      };
    },
    verify: ({ s, d }, ans) => {
      const y = s - ans; // substituição
      return ans - y === d;
    },
  },
  'diferenca-quadrados': {
    topicId: 'algebra.produtos-notaveis',
    difficulty: 3,
    make(seed) {
      const r = rng(seed);
      const a = r.int(2, 15), b = r.int(1, 12);
      return {
        params: { a, b },
        statement: `Calcule (${a} + ${b})² − (${a} − ${b})² usando produtos notáveis.`,
        answer: { kind: 'numeric', value: 4 * a * b },
        hints: ['Desenvolva (x + y)² e (x − y)². Quais termos se cancelam?'],
        explanation: [
          '(x + y)² − (x − y)² = (x² + 2xy + y²) − (x² − 2xy + y²) = 4xy.',
          `4 × ${a} × ${b} = ${4 * a * b}.`,
        ],
        alternativeMethod: `Conta direta: ${(a + b) ** 2} − ${(a - b) ** 2} = ${4 * a * b}.`,
      };
    },
    verify: ({ a, b }, ans) => (a + b) ** 2 - (a - b) ** 2 === ans,
  },
  // ---------------------------------------------------------------- nível 5
  'perimetro-retangulo': {
    topicId: 'geometria.perimetros',
    difficulty: 1,
    make(seed) {
      const r = rng(seed);
      const w = r.int(3, 40), h = r.int(2, 30);
      return {
        params: { w, h },
        statement: `Um jardim retangular mede ${w} m por ${h} m. Quantos metros de cerca são necessários para contorná-lo?`,
        answer: { kind: 'numeric', value: 2 * (w + h) },
        hints: ['O contorno passa por quatro lados: dois de cada medida.'],
        explanation: [`Perímetro = 2 × (base + altura).`, `2 × (${w} + ${h}) = ${2 * (w + h)} m.`],
      };
    },
    verify: ({ w, h }, ans) => w + h + w + h === ans,
  },
  'terceiro-angulo': {
    topicId: 'geometria.angulos',
    difficulty: 2,
    make(seed) {
      const r = rng(seed);
      const a = r.int(20, 100), b = r.int(15, 160 - a);
      return {
        params: { a, b },
        statement: `Dois ângulos internos de um triângulo medem ${a}° e ${b}°. Quanto mede o terceiro, em graus?`,
        answer: { kind: 'numeric', value: 180 - a - b },
        hints: ['Quanto vale a soma dos ângulos internos de qualquer triângulo?'],
        explanation: ['A soma é 180°.', `${a} + ${b} = ${a + b}.`, `180 − ${a + b} = ${180 - a - b}°.`],
      };
    },
    verify: ({ a, b }, ans) => a + b + ans === 180 && ans > 0,
  },
  'volume-litros': {
    topicId: 'geometria.volumes',
    difficulty: 2,
    make(seed) {
      const r = rng(seed);
      const a = r.int(2, 12), b = r.int(2, 10), c = r.int(2, 8);
      return {
        params: { a, b, c },
        statement: `Um aquário tem forma de bloco retangular com ${a} dm × ${b} dm × ${c} dm. Quantos litros ele comporta?`,
        answer: { kind: 'numeric', value: a * b * c },
        hints: ['Calcule o volume em dm³. Quantos litros cabem em 1 dm³?'],
        explanation: [`Volume = ${a} × ${b} × ${c} = ${a * b * c} dm³.`, `1 dm³ = 1 litro: ${a * b * c} litros.`],
      };
    },
    verify: ({ a, b, c }, ans) => {
      let cubes = 0;
      for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) for (let k = 0; k < c; k++) cubes++;
      return cubes === ans;
    },
  },
  // ---------------------------------------------------------------- nível 6
  'log-exato': {
    topicId: 'avancada.exponenciais-logaritmos',
    difficulty: 3,
    make(seed) {
      const r = rng(seed);
      const b = [2, 3, 5, 10][r.int(0, 3)], k = r.int(1, b === 2 ? 10 : 5);
      return {
        params: { b, k },
        statement: `Quanto vale log₍${b}₎ ${b ** k}? (logaritmo de ${b ** k} na base ${b})`,
        answer: { kind: 'numeric', value: k },
        hints: [`Pergunte: ${b} elevado a quanto dá ${b ** k}?`],
        explanation: [`log₍${b}₎ ${b ** k} = y significa ${b}ʸ = ${b ** k}.`, `${b}${k === 1 ? '' : `^${k}`} = ${b ** k}, então y = ${k}.`],
      };
    },
    verify: ({ b, k }, ans) => {
      let v = 1;
      for (let i = 0; i < ans; i++) v *= b;
      return v === b ** k;
    },
  },
  'derivada-potencia': {
    topicId: 'avancada.calculo-intro',
    difficulty: 3,
    make(seed) {
      const r = rng(seed);
      const a = r.int(1, 6), n = r.int(2, 4), k = r.int(1, 3);
      const ans = a * n * k ** (n - 1);
      return {
        params: { a, n, k },
        statement: `Se f(x) = ${a === 1 ? '' : a}x${['', '', '²', '³', '⁴'][n]}, quanto vale f′(${k})?`,
        answer: { kind: 'numeric', value: ans },
        hints: ['Pela regra da potência, a derivada de xⁿ é n·xⁿ⁻¹.'],
        explanation: [`f′(x) = ${a * n}x${n - 1 === 1 ? '' : ['', '', '²', '³'][n - 1]}.`, `f′(${k}) = ${a * n} × ${k ** (n - 1)} = ${ans}.`],
      };
    },
    // derivada numérica (diferença central), sem usar a regra da potência
    verify: ({ a, n, k }, ans) => Math.abs((a * (k + 1e-4) ** n - a * (k - 1e-4) ** n) / 2e-4 - ans) < 1e-3,
  },
  'seno-cosseno': {
    topicId: 'avancada.trigonometria',
    difficulty: 2,
    make(seed) {
      const r = rng(seed);
      const a = r.int(2, 20), b = r.int(2, 20);
      return {
        params: { a, b },
        statement: `Quanto vale ${a}·sen 30° + ${b}·cos 60°?`,
        answer: { kind: 'numeric', value: (a + b) / 2, tolerance: 1e-9 },
        hints: ['sen 30° e cos 60° valem a mesma coisa. Qual é esse valor?'],
        explanation: ['sen 30° = cos 60° = 1/2.', `${a} × 1/2 + ${b} × 1/2 = (${a} + ${b}) ÷ 2 = ${fmt((a + b) / 2)}.`],
      };
    },
    verify: ({ a, b }, ans) => Math.abs(a * Math.sin(Math.PI / 6) + b * Math.cos(Math.PI / 3) - ans) < 1e-9,
  },
  // ---------------------------------------------------------------- nível 7
  comissoes: {
    topicId: 'raciocinio.combinatoria',
    difficulty: 3,
    make(seed) {
      const r = rng(seed);
      const n = r.int(4, 10), k = r.int(2, 3);
      const c = k === 2 ? (n * (n - 1)) / 2 : (n * (n - 1) * (n - 2)) / 6;
      return {
        params: { n, k },
        statement: `De um grupo de ${n} pessoas, quantas comissões diferentes de ${k} pessoas podem ser formadas?`,
        answer: { kind: 'numeric', value: c },
        hints: ['A ordem das pessoas dentro da comissão importa?'],
        explanation: [
          `Escolhas em ordem: ${Array.from({ length: k }, (_, i) => n - i).join(' × ')} = ${c * (k === 2 ? 2 : 6)}.`,
          `Cada comissão aparece ${k === 2 ? '2' : '6'} vezes (${k}! ordens): ${c * (k === 2 ? 2 : 6)} ÷ ${k === 2 ? 2 : 6} = ${c}.`,
        ],
      };
    },
    verify: ({ n, k }, ans) => {
      let count = 0; // conta subconjuntos de tamanho k por máscara de bits
      for (let m = 0; m < 1 << n; m++) if (m.toString(2).split('1').length - 1 === k) count++;
      return count === ans;
    },
  },
  'media-aritmetica': {
    topicId: 'raciocinio.estatistica',
    difficulty: 2,
    make(seed) {
      const r = rng(seed);
      const xs = Array.from({ length: 5 }, () => r.int(1, 20));
      const sum = xs.reduce((s, x) => s + x, 0);
      return {
        params: Object.fromEntries(xs.map((x, i) => [`x${i}`, x])),
        statement: `Qual é a média aritmética de ${xs.join(', ')}? Responda com até duas casas decimais.`,
        answer: { kind: 'numeric', value: sum / 5, tolerance: 0.006 },
        hints: ['Some os valores e divida pela quantidade.'],
        explanation: [`Soma: ${xs.join(' + ')} = ${sum}.`, `Média: ${sum} ÷ 5 = ${fmt(sum / 5)}.`],
      };
    },
    verify: (p, ans) => {
      let m = 0; // média incremental, outro caminho de cálculo
      Object.values(p).forEach((x, i) => (m += (x - m) / (i + 1)));
      return Math.abs(m - ans) < 1e-9;
    },
  },
  'urna-bolas': {
    topicId: 'raciocinio.probabilidade',
    difficulty: 2,
    make(seed) {
      const r = rng(seed);
      const v = r.int(1, 12), a = r.int(1, 12), g = r.int(0, 8);
      const total = v + a + g;
      return {
        params: { v, a, g },
        statement: `Uma urna tem ${v} bolas vermelhas, ${a} azuis${g ? ` e ${g} verdes` : ''}. Sorteando uma bola ao acaso, qual é a probabilidade de ela ser vermelha? Responda como fração ou decimal.`,
        answer: { kind: 'numeric', value: v / total, tolerance: 0.001 },
        hints: ['Probabilidade = casos favoráveis ÷ casos possíveis.'],
        explanation: [`Total de bolas: ${v} + ${a}${g ? ` + ${g}` : ''} = ${total}.`, `Favoráveis (vermelhas): ${v}.`, `Probabilidade = ${v}/${total} ≈ ${fmt(v / total)}.`],
      };
    },
    verify: ({ v, a, g }, ans) => {
      const urn = [...Array(v).fill('v'), ...Array(a).fill('a'), ...Array(g).fill('g')];
      return Math.abs(urn.filter((x) => x === 'v').length / urn.length - ans) < 1e-9;
    },
  },
  'soma-dois-dados': {
    topicId: 'raciocinio.probabilidade',
    difficulty: 3,
    make(seed) {
      const s = rng(seed).int(2, 12);
      const ways = 6 - Math.abs(s - 7);
      return {
        params: { s },
        statement: `Lançando dois dados comuns de seis faces, qual é a probabilidade de a soma ser ${s}? Responda como fração (no formato a/b) ou decimal.`,
        answer: { kind: 'numeric', value: ways / 36, tolerance: 0.001 },
        hints: ['Quantos resultados possíveis existem ao todo? Liste os pares que dão essa soma.'],
        explanation: [
          'Há 6 × 6 = 36 resultados igualmente prováveis.',
          `Pares com soma ${s}: ${ways}.`,
          `Probabilidade = ${ways}/36${ways === 36 ? '' : ` ≈ ${fmt(ways / 36)}`}.`,
        ],
      };
    },
    verify: ({ s }, ans) => {
      let count = 0;
      for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (a + b === s) count++;
      return Math.abs(count / 36 - ans) < 1e-9;
    },
  },
  // ------------------------------------------------ problemas de 2 a 3 etapas (níveis 1 a 7)
  'troco-compras': {
    topicId: 'fundamentos.operacoes',
    difficulty: 2,
    make(seed) {
      const r = rng(seed);
      const n = r.int(2, 6), p = r.int(3, 15), q = r.int(2, 20);
      const total = n * p + q, note = [20, 50, 100, 200].find((x) => x >= total)!;
      return {
        params: { n, p, q, note },
        statement: `Na padaria, Carla comprou ${n} pães de queijo a R$ ${p} cada e um café de R$ ${q}. Pagou com uma nota de R$ ${note}. Quantos reais ela recebeu de troco?`,
        answer: { kind: 'numeric', value: note - total },
        hints: ['Calcule primeiro o valor da compra; depois, quanto falta para chegar à nota.'],
        explanation: [`Pães: ${n} × ${p} = ${n * p}.`, `Compra: ${n * p} + ${q} = ${total}.`, `Troco: ${note} − ${total} = ${note - total}.`],
      };
    },
    verify: ({ n, p, q, note }, ans) => {
      let rest = note; // paga item por item
      for (let i = 0; i < n; i++) rest -= p;
      return rest - q === ans;
    },
  },
  'desconto-acrescimo': {
    topicId: 'basica.porcentagem',
    difficulty: 3,
    make(seed) {
      const r = rng(seed);
      const price = r.int(2, 30) * 100, d = [10, 20, 25, 30, 40, 50][r.int(0, 5)], a = [10, 20, 25, 50][r.int(0, 3)];
      const mid = (price * (100 - d)) / 100, ans = (price * (100 - d) * (100 + a)) / 10000;
      return {
        params: { price, d, a },
        statement: `Uma geladeira custava R$ ${fmt(price)}. Na promoção, teve ${d}% de desconto; um mês depois, o preço promocional subiu ${a}%. Qual é o novo preço, em reais?`,
        answer: { kind: 'numeric', value: ans },
        hints: ['O aumento é calculado sobre o preço já com desconto, não sobre o original.'],
        explanation: [
          `Desconto: ${d}% de ${fmt(price)} = ${fmt((price * d) / 100)}; preço promocional ${fmt(mid)}.`,
          `Aumento: ${a}% de ${fmt(mid)} = ${fmt(ans - mid)}.`,
          `Novo preço: ${fmt(mid)} + ${fmt(ans - mid)} = ${fmt(ans)}.`,
        ],
        alternativeMethod: `Pelos fatores: ${fmt(price)} × ${fmt((100 - d) / 100)} × ${fmt((100 + a) / 100)} = ${fmt(ans)}.`,
      };
    },
    verify: ({ price, d, a }, ans) => {
      let v = price;
      v -= (v * d) / 100;
      v += (v * a) / 100;
      return Math.abs(v - ans) < 1e-9;
    },
  },
  'porcentagem-de-porcentagem': {
    topicId: 'basica.porcentagem',
    difficulty: 3,
    make(seed) {
      const r = rng(seed);
      const pcts = [10, 20, 25, 40, 50, 60, 75, 80];
      const n = r.int(1, 25) * 400, p = pcts[r.int(0, 7)], q = pcts[r.int(0, 7)];
      const part = (n * p) / 100, ans = (part * q) / 100; // inteiros: n é múltiplo de 400 e p, q de 5
      return {
        params: { n, p, q },
        statement: `Uma escola tem ${fmt(n)} alunos. ${p}% deles vão de ônibus e, desses, ${q}% pegam dois ônibus. Quantos alunos pegam dois ônibus?`,
        answer: { kind: 'numeric', value: ans },
        hints: [`O ${q}% é de quem vai de ônibus, não do total da escola.`],
        explanation: [`Vão de ônibus: ${p}% de ${fmt(n)} = ${fmt(part)}.`, `Pegam dois: ${q}% de ${fmt(part)} = ${fmt(ans)}.`],
        alternativeMethod: `${q}% de ${p}% é ${fmt((p * q) / 100)}% do total: ${fmt((p * q) / 100)}% de ${fmt(n)} = ${fmt(ans)}.`,
      };
    },
    verify: ({ n, p, q }, ans) => Math.abs(((n * q) / 100) * (p / 100) - ans) < 1e-9, // outra ordem
  },
  'escala-mapa': {
    topicId: 'intermediario.razao-proporcao',
    difficulty: 2,
    make(seed) {
      const r = rng(seed);
      const e = [50000, 100000, 200000, 250000, 500000][r.int(0, 4)], c = r.int(2, 20);
      const ans = (c * e) / 100000;
      return {
        params: { e, c },
        statement: `Num mapa rodoviário na escala 1 : ${fmt(e)}, duas cidades estão a ${c} cm uma da outra. Qual é a distância real entre elas, em km?`,
        answer: { kind: 'numeric', value: ans },
        hints: ['Cada 1 cm no mapa vale quantos centímetros reais? E quantos centímetros tem 1 km?'],
        explanation: [`Distância real: ${c} × ${fmt(e)} = ${fmt(c * e)} cm.`, `1 km = 100.000 cm: ${fmt(c * e)} ÷ 100.000 = ${fmt(ans)} km.`],
      };
    },
    verify: ({ e, c }, ans) => {
      let m = 0; // soma, centímetro a centímetro, os metros reais
      for (let i = 0; i < c; i++) m += e / 100;
      return Math.abs(m / 1000 - ans) < 1e-9;
    },
  },
  'velocidade-tempo': {
    topicId: 'intermediario.regra-de-tres',
    difficulty: 3,
    make(seed) {
      const r = rng(seed);
      const speeds = [60, 80, 100, 120], times = [15, 30, 45, 60, 90];
      const v1 = speeds[r.int(0, 3)], t1 = times[r.int(0, 4)], v2 = speeds[r.int(0, 3)], t2 = times[r.int(0, 4)];
      const d1 = (v1 * t1) / 60, d2 = (v2 * t2) / 60; // inteiros: velocidades múltiplas de 20 e tempos de 15
      return {
        params: { d1, v1, d2, v2 },
        statement: `Numa viagem de férias, a família percorreu ${d1} km de estrada a ${v1} km/h e depois ${d2} km a ${v2} km/h. Quanto tempo durou a viagem, em minutos?`,
        answer: { kind: 'numeric', value: t1 + t2 },
        hints: ['Tempo = distância ÷ velocidade. Calcule cada trecho e converta horas em minutos.'],
        explanation: [
          `1º trecho: ${d1} ÷ ${v1} = ${fmt(t1 / 60)} h = ${t1} min.`,
          `2º trecho: ${d2} ÷ ${v2} = ${fmt(t2 / 60)} h = ${t2} min.`,
          `Total: ${t1} + ${t2} = ${t1 + t2} min.`,
        ],
      };
    },
    verify: ({ d1, v1, d2, v2 }, ans) => Math.abs(d1 / (v1 / 60) + d2 / (v2 / 60) - ans) < 1e-9, // km por minuto
  },
  'mistura-concentracao': {
    topicId: 'algebra.equacoes',
    difficulty: 3,
    make(seed) {
      const r = rng(seed);
      const [p, q] = [[20, 10], [30, 10], [40, 10], [30, 15], [40, 20], [60, 20], [60, 40], [45, 30], [50, 25], [60, 30]][r.int(0, 9)];
      const a = 2 * r.int(1, 10), final = (a * p) / q; // a par: inteiro também na razão 3/2
      return {
        params: { a, p, q },
        statement: `Uma jarra tem ${a} litros de suco com ${p}% de polpa. Quantos litros de água é preciso acrescentar para o suco ficar com ${q}% de polpa?`,
        answer: { kind: 'numeric', value: final - a },
        hints: ['A água muda o volume, mas não a quantidade de polpa.'],
        explanation: [
          `Polpa: ${p}% de ${a} = ${fmt((a * p) / 100)} L.`,
          `Com x litros de água: ${fmt((a * p) / 100)} = ${q}% de (${a} + x), então ${a} + x = ${fmt((a * p) / 100)} ÷ ${fmt(q / 100)} = ${final}.`,
          `x = ${final} − ${a} = ${final - a} L.`,
        ],
      };
    },
    verify: ({ a, p, q }, ans) => Math.abs(((a * p) / 100 / (a + ans)) * 100 - q) < 1e-9, // substituição
  },
  'caixas-piso': {
    topicId: 'geometria.areas',
    difficulty: 2,
    make(seed) {
      const r = rng(seed);
      const w = r.int(2, 8), h = r.int(2, 8), c = r.int(2, 4), price = r.int(3, 12) * 10;
      const boxes = Math.ceil((w * h) / c);
      return {
        params: { w, h, c, price },
        statement: `Uma sala retangular de ${w} m por ${h} m vai receber piso novo. Cada caixa cobre ${c} m² e custa R$ ${price}, e a loja só vende caixas inteiras. Quanto se gasta, em reais, comprando o mínimo de caixas?`,
        answer: { kind: 'numeric', value: boxes * price },
        hints: ['Calcule a área; se a divisão não for exata, a última caixa ainda precisa ser comprada.'],
        explanation: [
          `Área: ${w} × ${h} = ${w * h} m².`,
          (w * h) % c
            ? `Caixas: ${w * h} ÷ ${c} dá ${Math.floor((w * h) / c)} e sobram ${(w * h) % c} m², então são ${boxes} caixas.`
            : `Caixas: ${w * h} ÷ ${c} = ${boxes} caixa${boxes > 1 ? 's' : ''}.`,
          `Custo: ${boxes} × ${price} = ${fmt(boxes * price)}.`,
        ],
      };
    },
    verify: ({ w, h, c, price }, ans) => {
      let covered = 0, spent = 0; // compra caixa por caixa até cobrir a sala
      while (covered < w * h) {
        covered += c;
        spent += price;
      }
      return spent === ans;
    },
  },
  'juros-simples-compostos': {
    topicId: 'avancada.exponenciais-logaritmos',
    difficulty: 3,
    make(seed) {
      const r = rng(seed);
      const c = r.int(1, 10) * 1000, i = [10, 20][r.int(0, 1)], n = r.int(2, 3);
      const simple = (c * i * n) / 100, compound = (c * (100 + i) ** n) / 100 ** n - c; // inteiros com c múltiplo de 1000
      return {
        params: { c, i, n },
        statement: `Ana aplicou R$ ${fmt(c)} a juros compostos de ${i}% ao mês por ${n} meses. Bruno aplicou o mesmo valor, pelo mesmo prazo, a juros simples de ${i}% ao mês. Quantos reais de juros Ana ganhou a mais que Bruno?`,
        answer: { kind: 'numeric', value: compound - simple },
        hints: ['Nos juros compostos, cada mês rende sobre o saldo do mês anterior; nos simples, sempre sobre o valor inicial.'],
        explanation: [
          `Simples: ${fmt(c)} × ${i}% × ${n} = ${fmt(simple)}.`,
          `Compostos: ${fmt(c)} × ${fmt(1 + i / 100)}${n === 2 ? '²' : '³'} = ${fmt(c + compound)}; juros = ${fmt(compound)}.`,
          `Diferença: ${fmt(compound)} − ${fmt(simple)} = ${fmt(compound - simple)}.`,
        ],
      };
    },
    verify: ({ c, i, n }, ans) => {
      let comp = c, simp = c; // mês a mês
      for (let m = 0; m < n; m++) {
        comp += (comp * i) / 100;
        simp += (c * i) / 100;
      }
      return Math.abs(comp - simp - ans) < 1e-6;
    },
  },
  'pa-poupanca': {
    topicId: 'avancada.funcoes',
    difficulty: 2,
    make(seed) {
      const r = rng(seed);
      const a1 = r.int(2, 10) * 10, d = r.int(1, 5) * 5, n = r.int(4, 12);
      const an = a1 + (n - 1) * d, ans = ((a1 + an) * n) / 2;
      return {
        params: { a1, d, n },
        statement: `Lucas guardou R$ ${a1} no primeiro mês e, a cada mês, guardou R$ ${d} a mais que no mês anterior. Quantos reais ele terá guardado ao todo depois de ${n} meses?`,
        answer: { kind: 'numeric', value: ans },
        hints: ['Os depósitos formam uma progressão aritmética. Quanto ele guarda no último mês?'],
        explanation: [`Último mês: ${a1} + (${n} − 1) × ${d} = ${an}.`, `Soma da PA: (${a1} + ${an}) × ${n} ÷ 2 = ${fmt(ans)}.`],
      };
    },
    verify: ({ a1, d, n }, ans) => {
      let total = 0;
      for (let m = 0; m < n; m++) total += a1 + m * d;
      return total === ans;
    },
  },
  'media-ponderada': {
    topicId: 'raciocinio.estatistica',
    difficulty: 3,
    make(seed) {
      const r = rng(seed);
      const [w1, w2, w3] = [[2, 3, 5], [3, 3, 4], [2, 4, 4], [1, 4, 5], [3, 2, 5], [2, 2, 6]][r.int(0, 5)];
      const g1 = r.int(3, 10), g2 = r.int(3, 10), x = r.int(4, 10);
      const s = w1 * g1 + w2 * g2 + w3 * x; // pesos somam 10: média = s / 10, com uma casa
      return {
        params: { w1, w2, w3, g1, g2, s },
        statement: `Num curso, a média final é ponderada: a prova 1 tem peso ${w1}, a prova 2 peso ${w2} e a prova 3 peso ${w3}. Rita tirou ${g1} e ${g2} nas duas primeiras. Que nota ela precisa tirar na prova 3 para fechar com média ${fmt(s / 10)}?`,
        answer: { kind: 'numeric', value: x },
        hints: ['Média ponderada = soma de (nota × peso) ÷ soma dos pesos.'],
        explanation: [
          `Pesos: ${w1} + ${w2} + ${w3} = 10, então a soma ponderada precisa ser ${fmt(s / 10)} × 10 = ${s}.`,
          `Já tem: ${w1} × ${g1} + ${w2} × ${g2} = ${w1 * g1 + w2 * g2}.`,
          `Falta ${s - w1 * g1 - w2 * g2}, que ÷ ${w3} = ${x}.`,
        ],
      };
    },
    verify: ({ w1, w2, w3, g1, g2, s }, ans) => {
      const grades = [...Array(w1).fill(g1), ...Array(w2).fill(g2), ...Array(w3).fill(ans)]; // peso = repetições
      return Math.abs(grades.reduce((t, g) => t + g, 0) / grades.length - s / 10) < 1e-9;
    },
  },
};

/** Recria uma variação a partir do id (`gen.<gerador>.<semente>`); null se o id não for de gerador. */
export function variantById(id: string): MathQuestion | null {
  const m = /^gen\.(.+)\.(\d+)$/.exec(id);
  return m && GENERATORS[m[1]] ? generateVariant(m[1], Number(m[2])) : null;
}

/**
 * Novas variações verificadas para os tópicos dados, para o banco nunca se esgotar.
 * Sementes a partir de 1000, pulando ids existentes e enunciados repetidos. Determinístico:
 * chamadas concorrentes geram os mesmos ids (o banco ignora duplicados).
 */
export function moreVariants(p: { topicIds: string[]; existingIds: Set<string>; existingStatements: Set<string>; perGenerator?: number }): MathQuestion[] {
  const per = p.perGenerator ?? 10;
  const out: MathQuestion[] = [];
  for (const [g, gen] of Object.entries(GENERATORS)) {
    if (!p.topicIds.includes(gen.topicId)) continue;
    let added = 0;
    for (let seed = 1000; added < per && seed < 1000 + per * 60; seed++) {
      if (p.existingIds.has(`gen.${g}.${seed}`)) continue;
      const q = generateVariant(g, seed);
      if (q.status !== 'approved' || p.existingStatements.has(q.statement)) continue;
      p.existingStatements.add(q.statement);
      out.push(q);
      added++;
    }
  }
  return out;
}

/**
 * Gera uma variação. Só sai como 'approved' se a verificação independente concordar com a resposta
 * e se a própria correção automática aceitar a resposta formatada; caso contrário fica em 'review'.
 */
export function generateVariant(generatorId: string, seed: number): MathQuestion {
  const g = GENERATORS[generatorId];
  if (!g) throw new Error(`Gerador desconhecido: ${generatorId}`);
  const { params, ...q } = g.make(seed);
  const value = q.answer.kind === 'numeric' ? q.answer.value : NaN;
  const ok = g.verify(params, value) && checkAnswer(q.answer, String(value).replace('.', ','));
  return {
    ...q,
    id: `gen.${generatorId}.${seed}`,
    version: 1,
    topicId: g.topicId,
    difficulty: g.difficulty,
    status: ok ? 'approved' : 'review',
    source: 'generator',
  };
}
