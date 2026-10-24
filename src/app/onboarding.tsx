import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useApp } from '@/state/app-context.tsx';
import { Button, Card, Chip, Field, Screen, T, useAsync } from '@/ui/kit.tsx';
import { READING_WIDTH, space } from '@/ui/theme.ts';

// Coleta só o essencial. O restante do perfil pode ser completado depois.
export default function Onboarding() {
  const { repo, profile, updateProfile, colors } = useApp();
  const content = useAsync(() => repo!.getContent(), [repo]);
  const [name, setName] = useState(profile?.displayName ?? '');
  const [level, setLevel] = useState(profile?.mathLevel ?? 1);
  const [busy, setBusy] = useState(false);

  return (
    <Screen width={READING_WIDTH}>
      <View style={{ gap: space.sm, marginTop: space.lg }}>
        <T v="label" color={colors.math}>Primeiros passos</T>
        <T v="title">Por onde começamos na matemática?</T>
        <T color={colors.muted}>Escolha o nível que parece adequado ou faça uma avaliação rápida (7 questões, sem tempo). Você pode mudar quando quiser, sem perder histórico.</T>
      </View>
      <Card>
        <Field label="Apelido (opcional)" value={name} onChangeText={setName} maxLength={60} />
        <T v="heading">Nível inicial</T>
        <View style={{ gap: space.sm }} role="radiogroup">
          {(content.data?.levels ?? []).map((l) => (
            <View key={l.id} style={{ gap: 2 }}>
              <Chip label={`${l.id}. ${l.name}`} selected={level === l.id} onPress={() => setLevel(l.id)} />
              {level === l.id ? <T v="small" style={{ paddingLeft: space.sm }}>{l.description}</T> : null}
            </View>
          ))}
        </View>
        <Button
          title="Começar"
          busy={busy}
          onPress={async () => {
            setBusy(true);
            await updateProfile({ displayName: name.trim(), mathLevel: level, onboarded: true });
          }}
        />
        <Button title="Fazer avaliação diagnóstica" kind="secondary" onPress={() => router.push('/diagnostic')} />
      </Card>
    </Screen>
  );
}
