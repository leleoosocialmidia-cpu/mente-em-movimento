import { Link } from 'expo-router';
import { useState } from 'react';
import { Platform } from 'react-native';
import { z } from 'zod';

import { getSupabase } from '@/lib/supabase.ts';
import { Button, Card, Field, Notice, Screen, friendlyError } from '@/ui/kit.tsx';
import { READING_WIDTH } from '@/ui/theme.ts';

const schema = z.object({ email: z.email('Informe um e-mail válido'), password: z.string().min(1, 'Informe a senha') });
const oauthProviders = (process.env.EXPO_PUBLIC_OAUTH_PROVIDERS ?? '').split(',').filter(Boolean);

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit() {
    const parsed = schema.safeParse({ email: email.trim(), password });
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    setBusy(true);
    setError(undefined);
    const { error } = await getSupabase().auth.signInWithPassword(parsed.data);
    setBusy(false);
    if (error) setError(friendlyError(error.message)); // sucesso: o AppProvider troca de tela sozinho
  }

  return (
    <Screen width={READING_WIDTH}>
      <Card>
        <Field label="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" inputMode="email" />
        <Field label="Senha" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" onSubmitEditing={submit} />
        {error ? <Notice tone="danger">{error}</Notice> : null}
        <Button title="Entrar" onPress={submit} busy={busy} />
        <Link href="/forgot-password" asChild><Button title="Esqueci minha senha" kind="ghost" /></Link>
        {Platform.OS === 'web' && oauthProviders.includes('google') ? (
          <Button
            title="Entrar com Google"
            kind="secondary"
            onPress={() => getSupabase().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } })}
          />
        ) : null}
      </Card>
    </Screen>
  );
}
