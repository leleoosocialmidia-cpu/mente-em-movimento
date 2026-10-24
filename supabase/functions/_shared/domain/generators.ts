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
      return {
        params: { a, b, c },
        statement: `Uma biblioteca tinha ${a} livros. Recebeu ${b} doações e emprestou ${c}. Quantos livros ficaram na biblioteca?`,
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
      return {
        params: { p, n },
        statement: `Quanto é ${p}% de ${n}?`,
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
      return {
        params: { k, c, n },
        statement: `${k} cadernos custam R$ ${c}. Mantendo o mesmo preço por unidade, quanto custam ${n} cadernos (em reais)?`,
        answer: { kind: 'numeric', value: (c * n) / k },
        hints: ['As grandezas são diretamente proporcionais: mais cadernos, maior o custo na mesma razão.'],
        explanation: [`Monte a proporção: ${k}/${c} = ${n}/x.`, `x = ${c} × ${n} ÷ ${k} = ${fmt((c * n) / k)}.`],
        alternativeMethod: `Pelo preço unitário: ${c} ÷ ${k} = ${unit} reais cada; ${n} × ${unit} = ${n * unit}.`,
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
        statement: `Resolva a equação: ${a}x ${bTxt} = ${c}. Qual é o valor de x?`,
        answer: { kind: 'numeric', value: x },
        hints: ['Isole o termo com x: o que precisa sair do lado esquerdo primeiro?'],
        explanation: [
          b >= 0
            ? `Subtraia ${b} dos dois lados: ${a}x = ${c} − ${b} = ${c - b}.`
            : `Some ${-b} aos dois lados: ${a}x = ${c} + ${-b} = ${c - b}.`,
          `Divida os dois lados por ${a}: x = ${c - b} ÷ ${a} = ${x}.`,
          `Conferência: ${a} × ${x} ${bTxt} = ${c}.`,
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
      const bTxt = b >= 0 ? `+ ${b}x` : `− ${-b}x`;
      const cTxt = c >= 0 ? `+ ${c}` : `− ${-c}`;
      return {
        params: { a, b, c, k },
        statement: `Se f(x) = ${a}x² ${bTxt} ${cTxt}, quanto vale f(${k})?`,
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
      return {
        params: { a, b },
        statement: `Quantos números inteiros existem de ${a} a ${b}, incluindo os dois extremos?`,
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
        statement: `Quanto é ${a}/${b} + ${c}/${d}? Responda como fração (ex.: 5/6) ou decimal.`,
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
      return {
        params: { p, q, total },
        statement: `Divida R$ ${total} entre duas pessoas em partes proporcionais a ${p} e ${q}. Quanto recebe quem fica com a maior parte, em reais?`,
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
        statement: `Lançando dois dados comuns de seis faces, qual é a probabilidade de a soma ser ${s}? Responda como fração (ex.: 1/6) ou decimal.`,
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
