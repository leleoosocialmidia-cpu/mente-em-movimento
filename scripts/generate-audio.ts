/// <reference types="node" />
// Gera os áudios do app por síntese (sem gravações de terceiros, sem direitos autorais pendentes):
//   correct.wav, wrong.wav, complete.wav — efeitos sonoros
//   math-bach.wav      — Bach, Prelúdio em Dó maior BWV 846 (compassos 1–11, domínio público), em loop
//   reflection-lofi.wav — faixa lofi original (Fmaj7–Em7–Dm7–Cmaj7), em loop
//   focus-piano / focus-ambient / focus-rain.wav — faixas de foco originais para a tela inicial
// Uso: npm run audio:generate   (os arquivos ficam em assets/audio e são versionados)
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const SR = 22050; // mono, 16 bits: qualidade suficiente e arquivos pequenos
const midi = (m: number) => 440 * 2 ** ((m - 69) / 12);

/** Buffer circular: o que passa do fim volta ao começo, então o loop não tem emenda. */
function track(seconds: number, wrap: boolean) {
  const buf = new Float32Array(Math.round(seconds * SR));
  const add = (i: number, v: number) => {
    if (i < buf.length) buf[i] += v;
    else if (wrap) buf[i % buf.length] += v;
  };
  return { buf, add };
}

type Add = (i: number, v: number) => void;

/** Piano simples: harmônicos com decaimento exponencial. */
function piano(add: Add, f: number, t0: number, hold: number, vel = 0.25, tau = 0.9) {
  const n = Math.round((hold + tau * 4) * SR);
  const start = Math.round(t0 * SR);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const att = Math.min(1, t / 0.004);
    const rel = t > hold ? Math.exp(-(t - hold) / 0.25) : 1;
    const env = att * Math.exp(-t / tau) * rel * vel;
    const s = Math.sin(2 * Math.PI * f * t) + 0.45 * Math.sin(4 * Math.PI * f * t) * Math.exp(-t / 0.4) + 0.18 * Math.sin(6 * Math.PI * f * t) * Math.exp(-t / 0.25);
    add(start + i, s * env);
  }
}

/** Piano elétrico (lofi): ataque suave, trêmulo leve. */
function ep(add: Add, f: number, t0: number, dur: number, vel = 0.12) {
  const n = Math.round((dur + 0.6) * SR);
  const start = Math.round(t0 * SR);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const env = Math.min(1, t / 0.02) * Math.exp(-t / 2.2) * (t > dur ? Math.exp(-(t - dur) / 0.15) : 1) * vel;
    const trem = 1 + 0.15 * Math.sin(2 * Math.PI * 4.5 * t);
    add(start + i, (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t)) * env * trem);
  }
}

function sine(add: Add, f: number, t0: number, dur: number, vel: number, tau = 0.3) {
  const start = Math.round(t0 * SR);
  for (let i = 0; i < Math.round(dur * SR); i++) {
    const t = i / SR;
    add(start + i, Math.sin(2 * Math.PI * f * t) * Math.min(1, t / 0.005) * Math.exp(-t / tau) * vel);
  }
}

let seed = 7;
const noise = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 31) - 1; // determinístico

function kick(add: Add, t0: number, vel = 0.5) {
  const start = Math.round(t0 * SR);
  let phase = 0;
  for (let i = 0; i < Math.round(0.35 * SR); i++) {
    const t = i / SR;
    phase += (2 * Math.PI * (45 + 75 * Math.exp(-t / 0.03))) / SR;
    add(start + i, Math.sin(phase) * Math.exp(-t / 0.12) * vel);
  }
}

function snare(add: Add, t0: number, vel = 0.18) {
  const start = Math.round(t0 * SR);
  let lp = 0;
  for (let i = 0; i < Math.round(0.25 * SR); i++) {
    const t = i / SR;
    lp += 0.35 * (noise() - lp); // ruído abafado (estilo lofi)
    add(start + i, (lp * Math.exp(-t / 0.07) + 0.3 * Math.sin(2 * Math.PI * 185 * t) * Math.exp(-t / 0.04)) * vel);
  }
}

function hat(add: Add, t0: number, vel = 0.05) {
  const start = Math.round(t0 * SR);
  let prev = 0;
  for (let i = 0; i < Math.round(0.06 * SR); i++) {
    const n = noise();
    add(start + i, (n - prev) * Math.exp(-i / SR / 0.015) * vel); // passa-altas simples
    prev = n;
  }
}

function lowpass(buf: Float32Array, a: number) {
  let y = buf[buf.length - 1];
  for (let i = 0; i < buf.length; i++) buf[i] = y += a * (buf[i] - y);
}

function normalize(buf: Float32Array, peak: number) {
  let max = 0;
  for (const v of buf) max = Math.max(max, Math.abs(v));
  if (!Number.isFinite(max) || max === 0) throw new Error('áudio vazio ou inválido');
  for (let i = 0; i < buf.length; i++) buf[i] = Math.tanh((buf[i] / max) * peak * 1.1) ;
}

function wav(buf: Float32Array): Buffer {
  const out = Buffer.alloc(44 + buf.length * 2);
  out.write('RIFF', 0);
  out.writeUInt32LE(36 + buf.length * 2, 4);
  out.write('WAVEfmt ', 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20); // PCM
  out.writeUInt16LE(1, 22); // mono
  out.writeUInt32LE(SR, 24);
  out.writeUInt32LE(SR * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36);
  out.writeUInt32LE(buf.length * 2, 40);
  buf.forEach((v, i) => out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v * 32767))), 44 + i * 2));
  return out;
}

// ---------------------------------------------------------------- efeitos
function correct() {
  const { buf, add } = track(0.8, false);
  piano(add, midi(79), 0, 0.1, 0.5, 0.25); // G5
  piano(add, midi(86), 0.09, 0.2, 0.5, 0.35); // D6
  normalize(buf, 0.7);
  return buf;
}

function wrong() {
  const { buf, add } = track(0.6, false);
  sine(add, midi(64), 0, 0.25, 0.5, 0.12); // E4
  sine(add, midi(60), 0.14, 0.45, 0.5, 0.18); // C4, descendente e suave
  lowpass(buf, 0.3);
  normalize(buf, 0.55);
  return buf;
}

function complete() {
  const { buf, add } = track(1.6, false);
  [72, 76, 79, 84].forEach((m, i) => piano(add, midi(m), i * 0.08, 0.1, 0.4, 0.5));
  [72, 76, 79, 84, 88].forEach((m) => piano(add, midi(m), 0.36, 0.6, 0.18, 0.7));
  normalize(buf, 0.7);
  return buf;
}

// ---------------------------------------------------------------- Bach BWV 846 (c. 1–11)
const PRELUDE = [
  [60, 64, 67, 72, 76], [60, 62, 69, 74, 77], [59, 62, 67, 74, 77], [60, 64, 67, 72, 76],
  [60, 64, 69, 76, 81], [60, 62, 66, 69, 74], [59, 62, 67, 74, 79], [59, 60, 64, 67, 72],
  [57, 60, 64, 67, 72], [50, 57, 62, 66, 72], [55, 59, 62, 67, 71],
];

function bach() {
  const s16 = 0.2; // semicolcheia (♩ ≈ 75)
  const { buf, add } = track(PRELUDE.length * 16 * s16, true);
  PRELUDE.forEach((ch, bar) => {
    for (let half = 0; half < 2; half++) {
      const t = (bar * 16 + half * 8) * s16;
      const fig = [ch[0], ch[1], ch[2], ch[3], ch[4], ch[2], ch[3], ch[4]];
      fig.forEach((m, k) => {
        // as duas notas graves ficam sustentadas pela meia figura, como na partitura
        const hold = k === 0 ? 8 * s16 : k === 1 ? 7 * s16 : s16;
        piano(add, midi(m), t + k * s16, hold, k < 2 ? 0.2 : 0.16, k < 2 ? 1.6 : 0.8);
      });
    }
  });
  lowpass(buf, 0.55);
  normalize(buf, 0.6);
  return buf;
}

// ---------------------------------------------------------------- lofi original
function lofi() {
  const beat = 0.75; // 80 bpm
  const bar = beat * 4;
  const chords = [
    { notes: [53, 57, 60, 64], bass: 41 }, // Fmaj7
    { notes: [52, 55, 59, 62], bass: 40 }, // Em7
    { notes: [50, 53, 57, 60], bass: 38 }, // Dm7
    { notes: [55, 59, 60, 64], bass: 36 }, // Cmaj7
  ];
  const melody: [number, number, number][] = [ // [compasso, tempo, nota]
    [4, 1, 69], [4, 2.5, 72], [5, 1, 71], [5, 3, 67], [6, 1, 69], [6, 2.5, 65], [7, 1, 64], [7, 3, 67],
  ];
  const { buf, add } = track(8 * bar, true);
  for (let b = 0; b < 8; b++) {
    const t = b * bar;
    const { notes, bass } = chords[b % 4];
    notes.forEach((m) => ep(add, midi(m), t, beat * 2.4));
    notes.forEach((m) => ep(add, midi(m), t + beat * 2.5, beat * 1.3, 0.07));
    sine(add, midi(bass), t, bar, 0.35, 1.2);
    kick(add, t);
    kick(add, t + beat * 2.5, 0.35);
    snare(add, t + beat);
    snare(add, t + beat * 3);
    for (let e = 0; e < 8; e++) hat(add, t + e * (beat / 2) + (e % 2 ? 0.07 : 0), e % 2 ? 0.035 : 0.05); // swing
  }
  for (const [b, at, m] of melody) piano(add, midi(m), b * bar + (at - 1) * beat, beat, 0.12, 0.7);
  for (let i = 0; i < buf.length; i += 1 + Math.floor(((noise() + 1) / 2) * 1500)) add(i, noise() * 0.02); // estalos de vinil
  lowpass(buf, 0.45);
  normalize(buf, 0.55);
  return buf;
}

// ---------------------------------------------------------------- faixas de foco (Início)
/** Reverberação simples (filtros pente em paralelo), circular para o loop continuar sem emenda. */
function reverb(buf: Float32Array, mix: number) {
  const out = new Float32Array(buf.length);
  for (const [d, g] of [[0.0297, 0.78], [0.0371, 0.76], [0.0411, 0.74], [0.0437, 0.72]] as const) {
    const delay = Math.round(d * SR * 3); // salas maiores = mais calmo
    const comb = new Float32Array(buf.length);
    for (let pass = 0; pass < 2; pass++) // 2ª volta propaga a cauda do fim para o começo
      for (let i = 0; i < buf.length; i++) comb[i] = buf[i] + g * comb[(i - delay + buf.length) % buf.length];
    for (let i = 0; i < buf.length; i++) out[i] += comb[i] / 4;
  }
  for (let i = 0; i < buf.length; i++) buf[i] = buf[i] * (1 - mix) + out[i] * mix * 0.35;
}

/** Pad: senos levemente desafinados com entrada e saída lentas (sem ataque, sem batida). */
function pad(add: Add, f: number, t0: number, dur: number, vel = 0.08) {
  const n = Math.round(dur * SR);
  const start = Math.round(t0 * SR);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const env = Math.sin(Math.PI * Math.min(1, t / dur)) ** 1.5 * vel; // sobe e desce suave
    const s = Math.sin(2 * Math.PI * f * t) + Math.sin(2 * Math.PI * f * 1.003 * t) * 0.7 + Math.sin(2 * Math.PI * f * 0.997 * t) * 0.7;
    add(start + i, s * env);
  }
}

function focusPiano() {
  const beat = 1; // 60 bpm, notas esparsas
  const chords = [[48, 55, 64, 71, 74], [45, 52, 60, 67, 71], [41, 48, 57, 64, 67], [43, 50, 59, 62, 69]]; // Cmaj9, Am9, Fmaj9, G6/9
  const { buf, add } = track(chords.length * 8 * beat, true);
  chords.forEach((ch, c) => {
    const t = c * 8 * beat;
    piano(add, midi(ch[0]), t, 6, 0.16, 2.5); // baixo longo
    [1, 2, 3, 4, 3, 2].forEach((k, i) => piano(add, midi(ch[k]), t + 1 + i * 1.1, 0.4, 0.09 + (i === 3 ? 0.03 : 0), 1.8));
  });
  reverb(buf, 0.45);
  lowpass(buf, 0.5);
  normalize(buf, 0.5);
  return buf;
}

function focusAmbient() {
  const chord = 10; // segundos por acorde, com sobreposição
  const chords = [[48, 55, 62, 64, 71], [45, 52, 59, 60, 67], [41, 48, 55, 57, 64], [43, 50, 57, 59, 66]];
  const { buf, add } = track(chords.length * chord, true);
  chords.forEach((ch, c) => ch.forEach((m) => pad(add, midi(m), c * chord - 2, chord + 4, m < 50 ? 0.07 : 0.045)));
  reverb(buf, 0.35);
  lowpass(buf, 0.25);
  normalize(buf, 0.45);
  return buf;
}

function focusRain() {
  const { buf, add } = track(36, true);
  let lp = 0, prev = 0;
  for (let i = 0; i < buf.length; i++) { // chuva: ruído rosado-ish com respiração lenta
    const n = noise();
    lp += 0.12 * (n - lp);
    const hp = lp - prev;
    prev = lp;
    const swell = 0.8 + 0.2 * Math.sin((2 * Math.PI * i) / buf.length * 3);
    buf[i] += (lp * 0.5 + hp * 2) * 0.08 * swell;
  }
  for (let i = 0; i < 900; i++) hat(add, ((noise() + 1) / 2) * 36, 0.012); // gotas
  const bells = [72, 74, 76, 79, 81, 84]; // pentatônica
  for (let k = 0; k < 12; k++) {
    const m = bells[Math.floor(((noise() + 1) / 2) * bells.length)];
    piano(add, midi(m), k * 3 + ((noise() + 1) / 2) * 1.2, 0.2, 0.05, 2.2);
  }
  reverb(buf, 0.3);
  normalize(buf, 0.42);
  return buf;
}

const dir = resolve(import.meta.dirname, '../assets/audio');
mkdirSync(dir, { recursive: true });
const files: [string, Float32Array][] = [
  ['correct.wav', correct()], ['wrong.wav', wrong()], ['complete.wav', complete()],
  ['math-bach.wav', bach()], ['reflection-lofi.wav', lofi()],
  ['focus-piano.wav', focusPiano()], ['focus-ambient.wav', focusAmbient()], ['focus-rain.wav', focusRain()],
];
for (const [name, buf] of files) {
  if (buf.some((v) => !Number.isFinite(v) || Math.abs(v) > 1)) throw new Error(`${name}: amostra inválida`);
  writeFileSync(resolve(dir, name), wav(buf));
  console.log(`${name}: ${(buf.length / SR).toFixed(1)} s, ${((44 + buf.length * 2) / 1024).toFixed(0)} KB`);
}
