import * as Linking from 'expo-linking';
import { useState } from 'react';
import { z } from 'zod';

import { getSupabase } from '@/lib/supabase.ts';
import { Button, Card, Field, Notice, Screen, T, friendlyError } from '@/ui/kit.tsx';
import { READING_WIDTH } from '@/ui/theme.ts';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string }>();
  const [busy, setBusy] = useState(false);

  async function submit() {
    const parsed = z.email().safeParse(email.trim());
    if (!parsed.success) return setMsg({ tone: 'danger', text: 'Informe um e-mail válido.' });
    setBusy(true);
    const { error } = await getSupabase().auth.resetPasswordForEmail(parsed.data, { redirectTo: Linking.createURL('/reset-password') });
    setBusy(false);
    // Mesma mensagem exista ou não a conta: não revela quais e-mails estão cadastrados.
    setMsg(error ? { tone: 'danger', text: friendlyError(error.message) } : { tone: 'success', text: 'Se houver uma conta com este e-mail, você receberá um link para criar uma nova senha.' });
  }

  return (
    <Screen width={READING_WIDTH}>
      <Card>
        <T>Informe o e-mail da sua conta.</T>
        <Field label="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" inputMode="email" />
        {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
        <Button title="Enviar link" onPress={submit} busy={busy} />
      </Card>
    </Screen>
  );
}
