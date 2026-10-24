import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { getSupabase, isSupabaseConfigured } from '@/lib/supabase.ts';
import { Button, Card, Field, Notice, Screen, friendlyError } from '@/ui/kit.tsx';
import { READING_WIDTH } from '@/ui/theme.ts';

// Destino do link de recuperação. Na web, o supabase-js lê o token da URL sozinho;
// no app, o deep link traz ?code=..., trocado aqui por uma sessão.
export default function ResetPassword() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string }>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (code && isSupabaseConfigured) {
      getSupabase().auth.exchangeCodeForSession(code).then(({ error }) => {
        if (error) setMsg({ tone: 'danger', text: 'O link expirou ou já foi usado. Peça um novo.' });
      });
    }
  }, [code]);

  async function submit() {
    if (password.length < 8) return setMsg({ tone: 'danger', text: 'A senha precisa ter pelo menos 8 caracteres.' });
    setBusy(true);
    const { error } = await getSupabase().auth.updateUser({ password });
    setBusy(false);
    if (error) return setMsg({ tone: 'danger', text: friendlyError(error.message) });
    setMsg({ tone: 'success', text: 'Senha atualizada.' });
    setTimeout(() => router.replace('/'), 800);
  }

  return (
    <Screen width={READING_WIDTH}>
      <Card>
        <Field label="Nova senha" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" />
        {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
        <Button title="Salvar nova senha" onPress={submit} busy={busy} />
      </Card>
    </Screen>
  );
}
