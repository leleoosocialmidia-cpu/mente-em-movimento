// Efeitos sonoros e música de fundo. Preferências por dispositivo (não vão para o servidor).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';

export interface SoundPrefs {
  effects: boolean;
  music: boolean;
}

const KEY = 'mente-em-movimento.sound';
let prefs: SoundPrefs = { effects: true, music: true };
const listeners = new Set<() => void>();
AsyncStorage.getItem(KEY)
  .then((raw) => raw && setSoundPrefs(JSON.parse(raw)))
  .catch(() => undefined);
// Respeita o modo silencioso do iPhone e mistura com outros apps (não interrompe a música do usuário).
setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => undefined);

export function setSoundPrefs(patch: Partial<SoundPrefs>) {
  prefs = { ...prefs, ...patch };
  listeners.forEach((l) => l());
  AsyncStorage.setItem(KEY, JSON.stringify(prefs)).catch(() => undefined);
}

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

const MUSIC = {
  math: require('../../assets/audio/math-bach.wav'), // Bach, BWV 846 (domínio público), sintetizado
  reflection: require('../../assets/audio/reflection-lofi.wav'), // lofi original
};

/** Música de fundo em loop enquanto a tela está em foco; pausa ao sair ou ao desligar. */
export function useBackgroundMusic(track: keyof typeof MUSIC) {
  const ref = useRef<AudioPlayer | null>(null);
  const { music } = useSoundPrefs();

  useEffect(() => {
    const p = createAudioPlayer(MUSIC[track]);
    p.loop = true;
    p.volume = 0.28; // baixo: acompanha sem competir com a leitura
    ref.current = p;
    return () => {
      p.pause();
      p.remove();
      ref.current = null;
    };
  }, [track]);

  useFocusEffect(
    useCallback(() => {
      const p = ref.current;
      if (!p) return;
      if (music) p.play();
      else p.pause();
      return () => p.pause();
    }, [music]),
  );
}
