// Efeitos sonoros, música de fundo e vibração. Preferências por dispositivo (não vão para o servidor).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';

export interface SoundPrefs {
  effects: boolean;
  music: boolean; // false = mudo
  volume: number; // 0..1, volume da música
  homeTrack: TrackId; // faixa escolhida para a tela inicial
  haptics: boolean; // vibração nos momentos-chave (ver services/haptics.ts)
}

const KEY = 'mente-em-movimento.sound';
let prefs: SoundPrefs = { effects: true, music: true, volume: 0.6, homeTrack: 'focus-piano', haptics: true };
const listeners = new Set<() => void>();
AsyncStorage.getItem(KEY)
  .then((raw) => raw && setSoundPrefs(JSON.parse(raw))) // mescla com os padrões: versões antigas não tinham volume/faixa
  .catch(() => undefined);
// Respeita o modo silencioso do iPhone e mistura com outros apps (não interrompe a música do usuário).
setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => undefined);

export function setSoundPrefs(patch: Partial<SoundPrefs>) {
  prefs = { ...prefs, ...patch };
  listeners.forEach((l) => l());
  AsyncStorage.setItem(KEY, JSON.stringify(prefs)).catch(() => undefined);
}

export const getSoundPrefs = (): SoundPrefs => prefs;

export function useSoundPrefs(): SoundPrefs {
  return useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => prefs,
    () => prefs,
  );
}

const EFFECTS = {
  correct: require('../../assets/audio/correct.wav'),
  wrong: require('../../assets/audio/wrong.wav'),
  complete: require('../../assets/audio/complete.wav'),
};
const effectPlayers = new Map<keyof typeof EFFECTS, AudioPlayer>();

/** Toca um efeito curto. Nunca lança erro: som é complemento, não pode quebrar o fluxo. */
export function playEffect(name: keyof typeof EFFECTS) {
  if (!prefs.effects) return;
  try {
    let p = effectPlayers.get(name);
    if (!p) {
      p = createAudioPlayer(EFFECTS[name]);
      p.volume = 0.7;
      effectPlayers.set(name, p); // um player por efeito, reaproveitado durante todo o uso do app
    }
    p.seekTo(0).catch(() => undefined);
    p.play();
  } catch {
    /* sem som neste dispositivo */
  }
}

// `base` equilibra o volume percebido entre as faixas; o controle do usuário multiplica por cima.
export const MUSIC = {
  math: { label: 'Clássica (Bach)', base: 0.3, src: require('../../assets/audio/math-bach.wav') }, // BWV 846, domínio público
  reflection: { label: 'Natureza calma', base: 0.35, src: require('../../assets/audio/reflection-nature.wav') }, // original
  'focus-piano': { label: 'Piano sereno', base: 0.4, src: require('../../assets/audio/focus-piano.wav') },
  'focus-ambient': { label: 'Ambiente suave', base: 0.45, src: require('../../assets/audio/focus-ambient.wav') },
  'focus-rain': { label: 'Chuva e sinos', base: 0.4, src: require('../../assets/audio/focus-rain.wav') },
} as const;
export type TrackId = keyof typeof MUSIC;
export const HOME_TRACKS: TrackId[] = ['focus-piano', 'focus-ambient', 'focus-rain'];

/**
 * Música de fundo em loop enquanto a tela está em foco. Ao sair da tela (ex.: Início → exercício)
 * o player é encerrado, e a tela seguinte inicia a própria faixa — nunca tocam duas ao mesmo tempo.
 */
export function useBackgroundMusic(track: TrackId) {
  const ref = useRef<AudioPlayer | null>(null);
  const { music, volume } = useSoundPrefs();

  useFocusEffect(
    useCallback(() => {
      if (!music) return;
      const p = createAudioPlayer(MUSIC[track].src);
      p.loop = true;
      p.volume = MUSIC[track].base * prefs.volume;
      p.play();
      ref.current = p;
      // Web: se o navegador bloqueou o início automático, toca no primeiro toque/clique.
      const retry = () => ref.current === p && p.play();
      if (typeof document !== 'undefined') document.addEventListener('pointerdown', retry, { once: true });
      return () => {
        if (typeof document !== 'undefined') document.removeEventListener('pointerdown', retry);
        p.pause();
        p.remove();
        ref.current = null;
      };
    }, [music, track]),
  );

  useEffect(() => {
    if (ref.current) ref.current.volume = MUSIC[track].base * volume;
  }, [volume, track]);
}
