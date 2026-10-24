import { useState } from 'react';
import { z } from 'zod';

import { getSupabase } from '@/lib/supabase.ts';
import { Button, Card, Field, Notice, Screen, T, friendlyError } from '@/ui/kit.tsx';
import { READING_WIDTH } from '@/ui/theme.ts';

const schema = z.object({
  displayName: z.string().trim().max(60, 'Use até 60 caracteres'),
  email: z.email('Informe um e-mail válido'),
  password: z.string().min(8, 'A senha precisa ter pelo menos 8 caracteres').max(72),
});

export default function Signup() {
  const [form, setForm] = useState({ displayName: '', email: '', password: '' });
  const [error, setError] = useState<string>();
  const [info, setInfo] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit() {
    const parsed = schema.safeParse({ ...form, email: form.email.trim() });
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    setBusy(true);
    setError(undefined);
    const { data, error } = await getSupabase().auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        // Apenas o necessário: apelido (opcional) e fuso do dispositivo para calcular o "dia".
        data: { display_name: parsed.data.displayName, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
      },
    });
    setBusy(false);
    if (error) return setError(friendlyError(error.message));
    if (!data.session) setInfo('Conta criada. Enviamos um e-mail de confirmação; abra o link para entrar.');
  }

  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  return (
    <Screen width={READING_WIDTH}>
      <Card>
        <Field label="Como quer ser chamado(a)? (opcional)" value={form.displayName} onChangeText={set('displayName')} autoComplete="nickname" />
        <Field label="E-mail" value={form.email} onChangeText={set('email')} autoCapitalize="none" keyboardType="email-address" autoComplete="email" inputMode="email" />
        <Field label="Senha" hint="Mínimo de 8 caracteres." value={form.password} onChangeText={set('password')} secureTextEntry autoComplete="new-password" />
        {error ? <Notice tone="danger">{error}</Notice> : null}
        {info ? <Notice tone="success">{info}</Notice> : null}
        <Button title="Criar conta" onPress={submit} busy={busy} />
        <T v="small">Ao criar a conta você concorda com o tratamento de dados descrito em Privacidade. Você pode exportar ou excluir seus dados a qualquer momento.</T>
      </Card>
    </Screen>
  );
}
