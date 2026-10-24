// Animações discretas com Reanimated. Todas respeitam "Reduzir animações" (perfil) e a preferência
// de acessibilidade do sistema: nesses casos o conteúdo aparece sem movimento.
import { useEffect, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  FadeIn, FadeInDown, LinearTransition, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming,
  ZoomIn,
} from 'react-native-reanimated';

import { useApp } from '../state/app-context.tsx';

export function useMotionAllowed(): boolean {
  const { profile } = useApp();
  const systemReduce = useReducedMotion();
  return !systemReduce && !profile?.reduceMotion;
}

/** Entrada suave (sobe e aparece). `order` escalona elementos de uma lista. */
export function Appear({ children, order = 0, style }: { children: ReactNode; order?: number; style?: StyleProp<ViewStyle> }) {
  const motion = useMotionAllowed();
  return (
    <Animated.View
      style={style}
      entering={motion ? FadeInDown.duration(420).delay(Math.min(order, 8) * 70).springify().damping(18) : undefined}
      layout={motion ? LinearTransition.springify().damping(20) : undefined}>
      {children}
    </Animated.View>
  );
}

/** Troca de conteúdo (ex.: outro nível): apenas aparece, sem deslocamento. */
export function FadeSwap({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const motion = useMotionAllowed();
  return <Animated.View style={style} entering={motion ? FadeIn.duration(260) : undefined}>{children}</Animated.View>;
}

/** Retorno de resposta: acerto "salta" de leve; erro faz um balanço curto (sem piscar nem cores fortes). */
export function Feedback({ children, kind }: { children: ReactNode; kind: 'success' | 'error' }) {
  const motion = useMotionAllowed();
  const x = useSharedValue(0);
  useEffect(() => {
    if (motion && kind === 'error') {
      x.value = withSequence(withTiming(-8, { duration: 60 }), withTiming(8, { duration: 80 }), withTiming(-5, { duration: 70 }), withSpring(0));
    }
  }, [kind, motion, x]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <Animated.View style={style} entering={motion ? (kind === 'success' ? ZoomIn.springify().damping(12) : FadeIn.duration(200)) : undefined}>
      {children}
    </Animated.View>
  );
}

/** Destaque celebrativo (resultado final, conclusão). */
export function Pop({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  const motion = useMotionAllowed();
  return <Animated.View entering={motion ? ZoomIn.delay(delay).springify().damping(10) : undefined}>{children}</Animated.View>;
}
