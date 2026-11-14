import { useWindowDimensions, View, type DimensionValue } from 'react-native';

import { useApp } from '../state/app-context.tsx';
import { Screen } from './kit.tsx';
import { radius, space } from './theme.ts';

/** Esqueleto estático da tela inicial (sem shimmer nem loop): o formato da Home enquanto os dados chegam. */
export function HomeSkeleton() {
  const { colors } = useApp();
  const wide = useWindowDimensions().width >= 900;
  const block = (height: number, width: DimensionValue = '100%', r: number = radius.md) => (
    <View style={{ height, width, borderRadius: r, backgroundColor: colors.surfaceAlt }} />
  );
  const card = (height: number) => (
    <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: space.lg, gap: space.md, backgroundColor: colors.surface }}>
      {block(12, 120, 6)}
      {block(28, '70%')}
      {block(height)}
    </View>
  );
  return (
    <Screen>
      <View accessibilityLabel="Preparando o seu dia" role="progressbar" style={{ gap: space.lg }}>
        <View style={{ gap: space.sm }}>
          {block(12, 100, 6)}
          {block(32, '60%')}
        </View>
        {block(56, '100%', radius.lg)}
        <View style={{ flexDirection: wide ? 'row' : 'column', gap: space.lg }}>
          <View style={wide ? { width: 220, gap: space.sm } : { flexDirection: 'row', justifyContent: 'space-between' }}>
            {Array.from({ length: 7 }, (_, n) => <View key={n} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: colors.surfaceAlt }} />)}
          </View>
          <View style={{ flex: 1, gap: space.xl }}>
            {card(64)}
            {card(40)}
          </View>
        </View>
      </View>
    </Screen>
  );
}
