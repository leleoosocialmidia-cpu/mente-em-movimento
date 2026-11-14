// Animações discretas com Reanimated. Todas respeitam "Reduzir animações" (perfil) e a preferência
// de acessibilidade do sistema: nesses casos o conteúdo aparece sem movimento. Nada passa de 400 ms nem
// repete em loop; na web o Reanimated roda no JS, por isso animamos só transform e opacidade.
import { useEffect, useState, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  Easing, FadeIn, FadeInDown, LinearTransition, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withTiming,
  ZoomIn,
} from 'react-native-reanimated';

import { vibrate, type HapticKind } from '../services/haptics.ts';
import { useApp } from '../state/app-context.tsx';
import { motion } from './theme.ts';

/** Curva "emphasized decelerate" do Material 3, para entradas. */
export const EASE_ENTER = Easing.bezier(0.2, 0, 0, 1);

export function useMotionAllowed(): boolean {
  const { profile } = useApp();
  const systemReduce = useReducedMotion();
  return !systemReduce && !profile?.reduceMotion;
}

/** Vibração nos momentos-chave. Desliga com a preferência "Vibração" e também com "Reduzir animações". */
export function useHaptics(): (kind: HapticKind) => void {
  const allowed = useMotionAllowed();
  return (kind) => {
    if (allowed) vibrate(kind);
  };
}

/**
 * Entrada suave (sobe e aparece). `order` escalona elementos de uma lista.
 * `layout` anima mudanças de posição: use só onde a altura do conteúdo muda de fato.
 */
export function Appear({ children, order = 0, style, layout }: { children: ReactNode; order?: number; style?: StyleProp<ViewStyle>; layout?: boolean }) {
  const allowed = useMotionAllowed();
  return (
    <Animated.View
      style={style}
      entering={allowed ? FadeInDown.duration(motion.base + 30).delay(Math.min(order, motion.maxStagger) * motion.stagger).easing(EASE_ENTER) : undefined}
      layout={allowed && layout ? LinearTransition.duration(motion.base) : undefined}>
      {children}
    </Animated.View>
  );
}

/** Troca de conteúdo (ex.: outro nível): apenas aparece, sem deslocamento. */
export function FadeSwap({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const allowed = useMotionAllowed();
  return <Animated.View style={style} entering={allowed ? FadeIn.duration(motion.base) : undefined}>{children}</Animated.View>;
}

/** Retorno de resposta: acerto "salta" de leve; erro faz um balanço curto (sem piscar nem cores fortes). */
export function Feedback({ children, kind }: { children: ReactNode; kind: 'success' | 'error' }) {
  const allowed = useMotionAllowed();
  const x = useSharedValue(0);
  useEffect(() => {
    if (allowed && kind === 'error') {
      x.value = withSequence(withTiming(-8, { duration: 60 }), withTiming(8, { duration: 80 }), withTiming(-5, { duration: 70 }), withTiming(0, { duration: 90 }));
    }
  }, [kind, allowed, x]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <Animated.View style={style} entering={allowed ? (kind === 'success' ? ZoomIn.springify().damping(15) : FadeIn.duration(200)) : undefined}>
      {children}
    </Animated.View>
  );
}

/** Destaque celebrativo (resultado final, conclusão). */
export function Pop({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  const allowed = useMotionAllowed();
  return <Animated.View entering={allowed ? ZoomIn.delay(delay).springify().damping(15) : undefined}>{children}</Animated.View>;
}

/** Escala de pressão no UI thread. Devolve o estilo animado e os handlers de onPressIn/onPressOut. */
export function usePressScale(to = 0.97) {
  const allowed = useMotionAllowed();
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return {
    style,
    onPressIn: () => {
      if (allowed) scale.set(withTiming(to, { duration: 90 })); // .set(): forma compatível com o React Compiler
    },
    onPressOut: () => {
      scale.set(allowed ? withTiming(1, { duration: motion.fast }) : 1);
    },
  };
}

/** Barra fina que se preenche da esquerda (0 → 1) em 250 ms. Decorativa: o estado já é anunciado em outro lugar. */
export function FillBar({ filled, color, track, height = 4 }: { filled: boolean; color: string; track: string; height?: number }) {
  const allowed = useMotionAllowed();
  const p = useSharedValue(filled ? 1 : 0);
  useEffect(() => {
    p.value = allowed ? withTiming(filled ? 1 : 0, { duration: motion.base, easing: EASE_ENTER }) : filled ? 1 : 0;
  }, [filled, allowed, p]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleX: p.value }] }));
  return (
    <Animated.View aria-hidden style={{ flex: 1, height, borderRadius: height / 2, backgroundColor: track, overflow: 'hidden' }}>
      <Animated.View style={[{ flex: 1, backgroundColor: color, transformOrigin: 'left' }, style]} />
    </Animated.View>
  );
}

/** "Carimbo" de professor: entra maior e torto e assenta inclinado em -3°, uma única vez (300 ms). */
export function Stamp({ children }: { children: ReactNode }) {
  const allowed = useMotionAllowed();
  const scale = useSharedValue(allowed ? 1.15 : 1);
  const rot = useSharedValue(allowed ? -8 : -3);
  useEffect(() => {
    if (!allowed) return;
    const cfg = { duration: 300, easing: Easing.out(Easing.back(1.2)) };
    scale.value = withTiming(1, cfg);
    rot.value = withTiming(-3, cfg);
  }, [allowed, scale, rot]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }, { rotate: `${rot.value}deg` }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** Conta de 0 até `to` em passos de 90 ms (são no máximo 3). Sem movimento permitido, mostra o valor final. */
export function useCountUp(to: number): number {
  const allowed = useMotionAllowed();
  const [n, setN] = useState(allowed ? 0 : to);
  useEffect(() => {
    if (!allowed) return;
    const timers = Array.from({ length: to }, (_, k) => setTimeout(() => setN(k + 1), (k + 1) * 90));
    return () => timers.forEach(clearTimeout);
  }, [to, allowed]);
  return allowed ? n : to;
}
