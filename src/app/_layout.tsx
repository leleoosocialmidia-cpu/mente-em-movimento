import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform, View } from 'react-native';

import { DEMO_ENABLED } from '@/config.ts';
import { isSupabaseConfigured } from '@/lib/supabase.ts';
import { AppProvider, useApp } from '@/state/app-context.tsx';
import { NotificationSync } from '@/services/notification-sync.tsx';
import { Icon } from '@/ui/icon.tsx';
import { ErrorState, Loading, Tap } from '@/ui/kit.tsx';
import { fonts } from '@/ui/theme.ts';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

function Navigator() {
  const { ready, repo, profile, colors, scheme } = useApp();
  const signedIn = !!repo;
  const onboarded = !!profile?.onboarded;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);

  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: { ...base.colors, background: colors.bg, card: colors.surface, text: colors.text, border: colors.border, primary: colors.math },
  };

  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <Loading />
      </View>
    );
  }

  if (!isSupabaseConfigured && !DEMO_ENABLED) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <ErrorState message="Erro de configuração: este pacote foi gerado sem as variáveis do servidor (EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_KEY). Refaça o build com elas." />
      </View>
    );
  }

  const detail = {
    headerShown: true,
    headerBackTitle: 'Voltar',
    headerShadowVisible: false,
    headerStyle: { backgroundColor: colors.bg },
    headerTitleStyle: { color: colors.text, fontFamily: fonts.serif, fontWeight: '700' as const, fontSize: 18 },
    headerTintColor: colors.math,
    // Na web o voltar padrão tem 30 px; no celular fica o do sistema.
    headerLeft: Platform.OS === 'web'
      ? ({ canGoBack }: { canGoBack?: boolean }) => (canGoBack ? (
          <Tap role="button" accessibilityLabel="Voltar" onPress={() => router.back()} style={{ alignItems: 'center' }}>
            <Icon name="chevron_left" size={24} color={colors.math} />
          </Tap>
        ) : null)
      : undefined,
  };
  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      {signedIn && onboarded ? <NotificationSync /> : null}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="welcome" />
          <Stack.Screen name="login" options={{ ...detail, title: 'Entrar' }} />
          <Stack.Screen name="signup" options={{ ...detail, title: 'Criar conta' }} />
          <Stack.Screen name="forgot-password" options={{ ...detail, title: 'Recuperar senha' }} />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && !onboarded}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="diagnostic" options={{ ...detail, title: 'Avaliação diagnóstica' }} />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && onboarded} redirectTo={signedIn ? '/onboarding' : '/welcome'}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="challenge" options={{ ...detail, title: 'Desafio' }} />
          <Stack.Screen name="reflection/[id]" options={{ ...detail, title: 'Reflexão' }} />
          <Stack.Screen name="favorites" options={{ ...detail, title: 'Favoritos' }} />
          <Stack.Screen name="premium" options={{ ...detail, title: 'Premium', presentation: 'modal' }} />
          <Stack.Screen name="notes" options={{ ...detail, title: 'Anotações' }} />
          <Stack.Screen name="settings" options={{ ...detail, title: 'Configurações' }} />
          <Stack.Screen name="notifications" options={{ ...detail, title: 'Notificações' }} />
          <Stack.Screen name="admin/index" options={{ ...detail, title: 'Administração' }} />
          <Stack.Screen name="admin/question" options={{ ...detail, title: 'Questão' }} />
          <Stack.Screen name="admin/reflection" options={{ ...detail, title: 'Reflexão' }} />
        </Stack.Protected>
        <Stack.Screen name="reset-password" options={{ ...detail, title: 'Nova senha' }} />
        <Stack.Screen name="privacy" options={{ ...detail, title: 'Privacidade' }} />
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <AppProvider>
      <Navigator />
    </AppProvider>
  );
}
