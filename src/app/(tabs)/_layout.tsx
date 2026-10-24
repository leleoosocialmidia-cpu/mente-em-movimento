import { Tabs } from 'expo-router';
import { Platform, StyleSheet, useWindowDimensions, View, type ColorValue } from 'react-native';

import { APP_NAME } from '@/config.ts';
import { useApp } from '@/state/app-context.tsx';
import { Icon, type IconName } from '@/ui/icon.tsx';
import { T } from '@/ui/kit.tsx';
import { space } from '@/ui/theme.ts';

const icon = (name: IconName) =>
  function TabIcon({ color }: { color: ColorValue | null }) {
    return <Icon name={name} size={22} color={color ?? 'gray'} />;
  };

export default function TabsLayout() {
  const { colors } = useApp();
  const wide = useWindowDimensions().width >= 900; // na web larga, navegação lateral
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarPosition: wide ? 'left' : 'bottom',
        tabBarVariant: wide ? 'material' : 'uikit',
        tabBarLabelPosition: wide ? 'beside-icon' : 'below-icon',
        tabBarActiveTintColor: colors.math,
        tabBarInactiveTintColor: colors.muted,
        tabBarActiveBackgroundColor: wide ? colors.mathSoft : undefined,
        tabBarItemStyle: wide ? { borderRadius: 12, marginHorizontal: space.sm, marginVertical: 2 } : undefined,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          ...(wide ? { width: 220, paddingTop: 96 } : Platform.OS === 'web' ? { height: 62, paddingBottom: 6 } : {}),
        },
        tabBarLabelStyle: { fontSize: 14, fontWeight: '600' },
        // Marca no topo da barra lateral (fica atrás dos itens, que começam abaixo dela).
        tabBarBackground: wide
          ? () => (
              <View style={[StyleSheet.absoluteFill, { padding: space.lg, gap: 2 }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                  <View style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: colors.math, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="psychology" size={18} color={colors.onAccent} />
                  </View>
                  <T v="heading" style={{ fontSize: 15 }}>{APP_NAME}</T>
                </View>
                <T v="small" style={{ fontSize: 12, marginLeft: 36 }}>pensar um pouco todo dia</T>
              </View>
            )
          : undefined,
      }}>
      <Tabs.Screen name="index" options={{ title: 'Início', tabBarIcon: icon('home') }} />
      <Tabs.Screen name="history" options={{ title: 'Histórico', tabBarIcon: icon('history') }} />
      <Tabs.Screen name="profile" options={{ title: 'Perfil', tabBarIcon: icon('person') }} />
    </Tabs>
  );
}
