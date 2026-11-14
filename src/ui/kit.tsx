// Componentes base. Poucos e reutilizados em todas as telas.
import { useEffect, useState, type DependencyList, type ReactNode } from 'react';
import {
  ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, useWindowDimensions, View,
  type PressableProps, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useApp } from '../state/app-context.tsx';
import { Icon, type IconName } from './icon.tsx';
import { usePressScale } from './motion.tsx';
import { fonts, MAX_WIDTH, radius, space } from './theme.ts';

// Transição CSS (só web) para hover suave. A escala de pressão é do Reanimated (usePressScale), em todas as plataformas.
const smoothWeb = { transitionProperty: 'background-color, opacity, border-color', transitionDuration: '160ms', transitionTimingFunction: 'ease-out' } as unknown;

// `focused` só é informado na web; no nativo o anel nunca entra.
const focusRing = (color: string) => ({ outlineColor: color, outlineWidth: 2, outlineStyle: 'solid', outlineOffset: 2, zIndex: 1 }) as ViewStyle;

type Variant ='display' | 'title' | 'heading' | 'body' | 'reading' | 'small' | 'label' | 'quote';

const sizes: Record<Variant, TextStyle> = {
  display: { fontSize: 32, lineHeight: 40, fontWeight: '700', fontFamily: fonts.serif, letterSpacing: -0.3 },
  title: { fontSize: 26, lineHeight: 34, fontWeight: '700', fontFamily: fonts.serif, letterSpacing: -0.2 },
  heading: { fontSize: 17, lineHeight: 24, fontWeight: '600', fontFamily: fonts.sans },
  body: { fontSize: 16, lineHeight: 24, fontFamily: fonts.sans },
  reading: { fontSize: 20, lineHeight: 32, fontFamily: fonts.serif },
  quote: { fontSize: 22, lineHeight: 34, fontStyle: 'italic', fontFamily: fonts.serif },
  small: { fontSize: 14, lineHeight: 20, fontFamily: fonts.sans },
  label: { fontSize: 12, lineHeight: 16, fontWeight: '700', letterSpacing: 1, textTransform: 'uppercase', fontFamily: fonts.sans },
};

export function T({
  v = 'body', color, style, children, ...rest
}: { v?: Variant; color?: string; style?: StyleProp<TextStyle>; children: ReactNode } & React.ComponentProps<typeof Text>) {
  const { colors, profile } = useApp();
  const scale = profile?.fontScale ?? 1;
  const base = sizes[v];
  const role = v === 'display' || v === 'title' ? 'heading' : undefined;
  return (
    <Text
      role={role}
      maxFontSizeMultiplier={2}
      style={[base, { color: color ?? (v === 'small' || v === 'label' ? colors.muted : colors.text), fontSize: (base.fontSize ?? 16) * scale, lineHeight: (base.lineHeight ?? 24) * scale }, style]}
      {...rest}>
      {children}
    </Text>
  );
}

/** `onScroll` aceita um handler do Reanimated (useAnimatedScrollHandler); `overlay` fica fixo sobre a rolagem. */
export function Screen({ children, width = MAX_WIDTH, scroll = true, onScroll, overlay }: {
  children: ReactNode; width?: number; scroll?: boolean; onScroll?: React.ComponentProps<typeof Animated.ScrollView>['onScroll']; overlay?: ReactNode;
}) {
  const { colors } = useApp();
  const inner = <View style={[styles.inner, { maxWidth: width }]}>{children}</View>;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'left', 'right']}>
      {scroll && onScroll ? (
        <Animated.ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" onScroll={onScroll} scrollEventThrottle={16}>
          {inner}
        </Animated.ScrollView>
      ) : scroll ? (
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {inner}
        </ScrollView>
      ) : (
        inner
      )}
      {overlay}
    </SafeAreaView>
  );
}

/** Cartão. `accent` desenha uma faixa fina à esquerda (cor de matemática, reflexão ou nível). */
export function Card({ children, style, tone, accent }: { children: ReactNode; style?: StyleProp<ViewStyle>; tone?: 'math' | 'reflection'; accent?: string }) {
  const { colors } = useApp();
  const bar = accent ?? (tone === 'math' ? colors.math : tone === 'reflection' ? colors.reflection : undefined);
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, bar && { borderLeftColor: bar, borderLeftWidth: 4 }, style]}>
      {children}
    </View>
  );
}

/** Rótulo + título de seção, fora dos cartões. */
export function Section({ label, title, right, children }: { label?: string; title?: string; right?: ReactNode; children?: ReactNode }) {
  return (
    <View style={{ gap: space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: space.md }}>
        <View style={{ flexShrink: 1 }}>
          {label ? <T v="label">{label}</T> : null}
          {title ? <T v="heading" role="heading" style={{ fontSize: 19 }}>{title}</T> : null}
        </View>
        {right}
      </View>
      {children}
    </View>
  );
}

type TapState = { pressed: boolean; hovered?: boolean; focused?: boolean };

type TapProps = {
  style?: StyleProp<ViewStyle> | ((s: TapState) => StyleProp<ViewStyle>); ringColor?: string;
} & Omit<PressableProps, 'style'>;

/**
 * Pressable da casa: alvo mínimo de 44 pt e anel de foco na web.
 * Com `pressScale`, encolhe de leve ao tocar; `outerStyle` recebe o posicionamento (largura, flex), já que a escala fica num invólucro.
 */
export function Tap({ pressScale, outerStyle, ...props }: TapProps & { pressScale?: number; outerStyle?: StyleProp<ViewStyle> }) {
  return pressScale ? <ScaledTap to={pressScale} outerStyle={outerStyle} {...props} /> : <PlainTap {...props} />;
}

function PlainTap({ style, ringColor, ...rest }: TapProps) {
  const { colors } = useApp();
  return (
    <Pressable
      {...rest}
      style={(s: TapState) => [styles.tap, typeof style === 'function' ? style(s) : style, s.focused && focusRing(ringColor ?? colors.math)]}
    />
  );
}

function ScaledTap({ to, outerStyle, onPressIn, onPressOut, ...rest }: TapProps & { to: number; outerStyle?: StyleProp<ViewStyle> }) {
  const press = usePressScale(to);
  return (
    <Animated.View style={[outerStyle, press.style]}>
      <PlainTap {...rest}
        onPressIn={(e) => { press.onPressIn(); onPressIn?.(e); }}
        onPressOut={(e) => { press.onPressOut(); onPressOut?.(e); }} />
    </Animated.View>
  );
}

/** Link de texto: mesmo com fonte pequena, o alvo tem 44 pt de altura. */
export function TextLink({ children, v = 'small', color, style, ...rest }: {
  children: ReactNode; v?: Variant; color?: string; style?: StyleProp<ViewStyle>;
} & Omit<PressableProps, 'style' | 'children'>) {
  const { colors } = useApp();
  const c = color ?? colors.math;
  return (
    <Tap role="link" ringColor={c} style={style} {...rest}>
      <T v={v} color={c} style={{ textDecorationLine: 'underline' }}>{children}</T>
    </Tap>
  );
}

export function Button({
  title, onPress, kind = 'primary', tone = 'math', disabled, busy, style, accessibilityHint, icon, iconRight, size = 'md', ...rest
}: {
  title: string; onPress?: () => void; kind?: 'primary' | 'secondary' | 'ghost' | 'danger'; tone?: 'math' | 'reflection';
  disabled?: boolean; busy?: boolean; style?: StyleProp<ViewStyle>; icon?: IconName; iconRight?: IconName; size?: 'md' | 'sm';
} & Omit<PressableProps, 'style' | 'children'>) {
  const { colors } = useApp();
  // No celular os botões ocupam a largura (alvo de toque); no desktop, só o necessário.
  const narrow = useWindowDimensions().width < 600;
  const accent = tone === 'math' ? colors.math : colors.reflection;
  const bg = kind === 'primary' ? accent : kind === 'danger' ? colors.danger : kind === 'secondary' ? colors.surface : 'transparent';
  const fg = kind === 'primary' || kind === 'danger' ? colors.onAccent : accent;
  const press = usePressScale(0.97);
  // A escala fica num invólucro, que também recebe o posicionamento (alignSelf, `style`); o botão o preenche.
  return (
    <Animated.View style={[{ maxWidth: '100%', alignSelf: narrow && kind !== 'ghost' && size === 'md' ? 'stretch' : 'flex-start' }, style, press.style]}>
    <Pressable
      role="button"
      accessibilityLabel={title} // carregando, o texto some; sem isto o leitor de tela anuncia um botão sem nome
      accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }}
      accessibilityHint={accessibilityHint}
      disabled={disabled || busy}
      onPress={onPress}
      onPressIn={disabled || busy ? undefined : press.onPressIn}
      onPressOut={press.onPressOut}
      style={({ pressed, hovered, focused }: { pressed: boolean; hovered?: boolean; focused?: boolean }) => [
        styles.button,
        size === 'sm' && { paddingHorizontal: space.md },
        kind === 'ghost' && { paddingHorizontal: space.sm },
        { backgroundColor: bg, borderColor: kind === 'secondary' ? colors.border : 'transparent' },
        { opacity: disabled ? 0.45 : pressed ? 0.85 : 1 },
        Platform.OS === 'web' && (smoothWeb as ViewStyle),
        hovered && !disabled && (kind === 'primary' ? { opacity: 0.92 } : { backgroundColor: tone === 'math' ? colors.mathSoft : colors.reflectionSoft }),
        focused && focusRing(accent),
      ]}
      {...rest}>
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, flexShrink: 1 }}>
          {icon ? <Icon name={icon} size={18} color={fg} /> : null}
          <T v="heading" color={fg} style={{ fontSize: size === 'sm' ? 14 : 15, flexShrink: 1, textAlign: 'center' }}>{title}</T>
          {iconRight ? <Icon name={iconRight} size={18} color={fg} /> : null}
        </View>
      )}
    </Pressable>
    </Animated.View>
  );
}

export function Field({ label, hint, error, ...props }: { label: string; hint?: string; error?: string } & TextInputProps) {
  const { colors, profile } = useApp();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: space.xs }}>
      <T v="small" color={colors.text} style={{ fontWeight: '600' }}>{label}</T>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={hint}
        placeholderTextColor={colors.muted}
        {...props}
        onFocus={(e) => { setFocused(true); props.onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); props.onBlur?.(e); }}
        style={[
          styles.input,
          { color: colors.text, backgroundColor: colors.surface, fontSize: Math.max(16, 16 * (profile?.fontScale ?? 1)) }, // menos de 16 faz o iPhone dar zoom na web
          { borderColor: error ? colors.danger : focused ? colors.math : colors.border, borderWidth: focused ? 2 : 1 },
          { outlineStyle: 'none' } as unknown as TextStyle, // a borda mais grossa já indica o foco na web
          props.multiline && { minHeight: 140, textAlignVertical: 'top' },
        ]}
      />
      {hint && !error ? <T v="small">{hint}</T> : null}
      {error ? <T v="small" color={colors.danger} role="alert">{error}</T> : null}
    </View>
  );
}

export function SwitchRow({ label, value, onChange, hint }: { label: string; value: boolean; onChange(v: boolean): void; hint?: string }) {
  const { colors } = useApp();
  return (
    <View style={styles.row}>
      <View style={{ flex: 1 }}>
        <T>{label}</T>
        {hint ? <T v="small">{hint}</T> : null}
      </View>
      <View style={styles.tap}>
        <Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ true: colors.math, false: colors.border }} />
        {/* O interruptor da web tem 20 px de altura: esta camada só amplia o clique; o teclado continua indo direto a ele. */}
        {Platform.OS === 'web' ? <Pressable aria-hidden tabIndex={-1} onPress={() => onChange(!value)} style={StyleSheet.absoluteFill} /> : null}
      </View>
    </View>
  );
}

export function Notice({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'success' | 'danger' }) {
  const { colors } = useApp();
  const bg = tone === 'success' ? colors.successSoft : tone === 'danger' ? colors.dangerSoft : colors.surfaceAlt;
  const fg = tone === 'success' ? colors.success : tone === 'danger' ? colors.danger : colors.text;
  const icon: IconName = tone === 'success' ? 'check_circle' : tone === 'danger' ? 'cancel' : 'lightbulb';
  return (
    <View role={tone === 'danger' ? 'alert' : undefined} style={[styles.notice, { backgroundColor: bg }]}>
      <Icon name={icon} size={18} color={tone === 'info' ? colors.muted : fg} style={{ marginTop: 1 }} />
      <View style={{ flex: 1, gap: space.xs }}>{typeof children === 'string' ? <T v="small" color={fg}>{children}</T> : children}</View>
    </View>
  );
}

export function Loading({ label = 'Carregando…' }: { label?: string }) {
  const { colors } = useApp();
  return (
    <View style={styles.center} accessibilityLabel={label} role="progressbar">
      <ActivityIndicator color={colors.math} />
      <T v="small">{label}</T>
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={[styles.center, { gap: space.md }]}>
      <T v="heading">Algo não saiu como esperado</T>
      <T v="small" style={{ textAlign: 'center' }}>{friendlyError(message)}</T>
      {onRetry ? <Button title="Tentar de novo" kind="secondary" onPress={onRetry} /> : null}
    </View>
  );
}

export function friendlyError(message: string): string {
  if (/fetch|network|timeout|NetworkError/i.test(message)) return 'Sem conexão com o servidor. Verifique sua internet e tente novamente; nada foi perdido.';
  if (/Invalid login credentials/i.test(message)) return 'E-mail ou senha incorretos.';
  if (/already registered/i.test(message)) return 'Já existe uma conta com este e-mail.';
  if (/Password should be/i.test(message)) return 'A senha precisa ter pelo menos 8 caracteres.';
  if (/get_past_quota|unlock_past_exercise/.test(message)) return 'Exercícios de dias anteriores estão indisponíveis agora. Os de hoje e o histórico concluído continuam abertos.';
  if (/rate limit/i.test(message)) return 'Muitas tentativas seguidas. Aguarde alguns minutos.';
  return message;
}

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress?: () => void }) {
  const { colors } = useApp();
  return (
    <Tap
      role={onPress ? 'button' : undefined}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, { borderColor: selected ? colors.math : colors.border, backgroundColor: selected ? colors.mathSoft : 'transparent' }]}>
      <T v="small" color={selected ? colors.math : colors.muted} style={{ fontWeight: '600' }}>{label}</T>
    </Tap>
  );
}

/** Carrega dados assíncronos com estados de carregamento/erro e recarga. */
export function useAsync<T>(fn: () => Promise<T>, deps: DependencyList) {
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    Promise.resolve()
      .then(() => {
        if (alive) setState((s) => ({ ...s, loading: true, error: undefined }));
        return fn();
      })
      .then(
      (data) => alive && setState({ data, loading: false }),
      (e: Error) => alive && setState({ error: e.message ?? String(e), loading: false }),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}

export const styles = StyleSheet.create({
  scroll: { flexGrow: 1, alignItems: 'center', paddingBottom: space.xxl },
  inner: { width: '100%', paddingHorizontal: space.md, paddingTop: space.lg, gap: space.lg },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space.lg, gap: space.md },
  tap: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  button: { minHeight: 44, minWidth: 44, maxWidth: '100%', paddingHorizontal: space.lg, borderRadius: radius.md, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  input: { borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space.md, paddingVertical: 12, minHeight: 48 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.xs },
  notice: { borderRadius: radius.md, padding: space.md, gap: space.sm, flexDirection: 'row', alignItems: 'flex-start' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl, gap: space.sm, minHeight: 240 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: space.md, paddingVertical: 6, maxWidth: '100%' },
});
