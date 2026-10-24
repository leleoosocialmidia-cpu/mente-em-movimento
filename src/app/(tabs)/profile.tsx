import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { useApp } from '@/state/app-context.tsx';
import { Icon, type IconName } from '@/ui/icon.tsx';
import { Button, Card, Chip, Field, Notice, Screen, T, useAsync } from '@/ui/kit.tsx';
import { space } from '@/ui/theme.ts';

export default function ProfileTab() {
  const { repo, profile, updateProfile, signOut, colors } = useApp();
  const content = useAsync(() => repo!.getContent(), [repo]);
  const [name, setName] = useState(profile!.displayName);
  const [saved, setSaved] = useState(false);
  const created = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' }).format(new Date(profile!.createdAt));

  return (
    <Screen>
      <T v="title">Perfil</T>
      {repo!.mode === 'demo' ? (
        <Notice>Modo demonstração: dados guardados só neste dispositivo. Crie uma conta para sincronizar (o progresso da demonstração não é transferido).</Notice>
      ) : null}
      <Card>
        <Field label="Nome ou apelido" value={name} onChangeText={(v) => { setName(v); setSaved(false); }} maxLength={60} />
        <T v="small">Conta criada em {created} · fuso {profile!.timezone} · idioma {profile!.locale}</T>
        <T v="small" color={colors.text} style={{ fontWeight: '700' }}>
          {profile!.plan === 'premium'
            ? 'Plano Premium: exercícios ilimitados por dia e anotações favoritas.'
            : 'Plano gratuito: 3 exercícios por dia. O Premium libera exercícios ilimitados e anotações favoritas.'}
        </T>
        <Button title={saved ? 'Salvo' : 'Salvar'} kind="secondary" disabled={saved} onPress={async () => { await updateProfile({ displayName: name.trim() }); setSaved(true); }} />
      </Card>

      <Card tone="math">
        <T v="heading">Nível de matemática</T>
        <T v="small">Mudar o nível não apaga seu histórico.</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {(content.data?.levels ?? []).map((l) => (
            <Chip key={l.id} label={`${l.id}. ${l.name}`} selected={profile!.mathLevel === l.id} onPress={() => updateProfile({ mathLevel: l.id })} />
          ))}
        </View>
        <Button title="Refazer avaliação diagnóstica" kind="ghost" onPress={() => router.push('/diagnostic')} />
      </Card>

      <Card style={{ padding: space.sm, gap: 0 }}>
        {([
          ['notifications', 'Notificações', '/notifications'],
          ['settings', 'Configurações, aparência e acessibilidade', '/settings'],
          ['star', 'Reflexões favoritas', '/favorites'],
          ['edit_note', 'Anotações', '/notes'],
          ['shield', 'Privacidade e seus dados', '/privacy'],
          ...(profile!.isAdmin ? [['admin_panel_settings', 'Administração de conteúdo', '/admin']] : []),
        ] as [IconName, string, string][]).map(([icon, label, href], n) => (
          <Pressable key={href} role="link" onPress={() => router.push(href as never)}
            style={({ hovered }: { hovered?: boolean }) => ({
              flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: 10,
              backgroundColor: hovered ? colors.surfaceAlt : 'transparent', borderTopWidth: n ? 1 : 0, borderColor: colors.border,
            })}>
            <Icon name={icon} color={colors.math} />
            <T style={{ flex: 1 }}>{label}</T>
            <Icon name="chevron_right" color={colors.muted} />
          </Pressable>
        ))}
      </Card>
      <Button title={repo!.mode === 'demo' ? 'Sair da demonstração' : 'Sair'} kind="ghost" onPress={signOut} />
    </Screen>
  );
}
