import { useState } from 'react';
import { Platform, Share, View } from 'react-native';

import { isValidTimeZone } from '@/domain/dates.ts';
import { setSoundPrefs, useSoundPrefs } from '@/services/sound.ts';
import { useApp } from '@/state/app-context.tsx';
import { Button, Card, Chip, Field, Notice, Screen, SwitchRow, T, friendlyError } from '@/ui/kit.tsx';
import { READING_WIDTH, space } from '@/ui/theme.ts';

export default function Settings() {
  const { repo, profile, updateProfile, signOut } = useApp();
  const sound = useSoundPrefs();
  const [tz, setTz] = useState(profile!.timezone);
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string }>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const p = profile!;

  async function exportData() {
    try {
      const json = JSON.stringify(await repo!.exportData(), null, 2);
      if (Platform.OS === 'web') {
        const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = 'meus-dados-mente-em-movimento.json';
        a.click();
        URL.revokeObjectURL(url);
      } else {
        await Share.share({ message: json, title: 'Meus dados' });
      }
    } catch (e) {
      setMsg({ tone: 'danger', text: friendlyError((e as Error).message) });
    }
  }

  return (
    <Screen width={READING_WIDTH}>
      <Card>
        <T v="heading">Aparência</T>
        <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }} role="radiogroup">
          {(['system', 'light', 'dark'] as const).map((t) => (
            <Chip key={t} label={{ system: 'Automático', light: 'Claro', dark: 'Escuro' }[t]} selected={p.theme === t} onPress={() => updateProfile({ theme: t })} />
          ))}
        </View>
        <T v="heading">Tamanho do texto</T>
        <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }} role="radiogroup">
          {[0.9, 1, 1.15, 1.3].map((s) => (
            <Chip key={s} label={`${Math.round(s * 100)}%`} selected={p.fontScale === s} onPress={() => updateProfile({ fontScale: s })} />
          ))}
        </View>
        <SwitchRow label="Reduzir animações" value={p.reduceMotion} onChange={(v) => updateProfile({ reduceMotion: v })} />
        <SwitchRow label="Música de fundo" hint="Foco na tela inicial, clássica nos exercícios, natureza na reflexão. Vale para este dispositivo." value={sound.music}
          onChange={(v) => setSoundPrefs({ music: v })} />
        <SwitchRow label="Efeitos sonoros" hint="Acerto, erro e conclusão." value={sound.effects} onChange={(v) => setSoundPrefs({ effects: v })} />
        {Platform.OS !== 'web' ? (
          <SwitchRow label="Vibração" hint="Leve, só no acerto, no erro, na troca de nível e na conclusão. Fica desligada com “Reduzir animações”. Vale para este dispositivo."
            value={sound.haptics} onChange={(v) => setSoundPrefs({ haptics: v })} />
        ) : null}
      </Card>

      <Card>
        <T v="heading">Meta pessoal</T>
        <T v="small">Quantos dias por semana você quer praticar? Não há penalidade por dias perdidos.</T>
        <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
          {[1, 2, 3, 4, 5, 6, 7].map((n) => <Chip key={n} label={`${n}`} selected={p.weeklyGoal === n} onPress={() => updateProfile({ weeklyGoal: n })} />)}
        </View>
      </Card>

      <Card>
        <Field label="Fuso horário" hint="Define quando começa o seu dia. Pode ser trocado uma vez a cada 24 horas. Ex.: America/Sao_Paulo, Europe/Lisbon." value={tz} onChangeText={setTz} autoCapitalize="none" />
        <Button title="Salvar fuso" kind="secondary" onPress={async () => {
          if (!isValidTimeZone(tz)) return setMsg({ tone: 'danger', text: 'Fuso horário desconhecido.' });
          if (tz === p.timezone) return setMsg({ tone: 'success', text: 'Este já é o seu fuso.' });
          try {
            await updateProfile({ timezone: tz });
            setMsg({ tone: 'success', text: repo!.mode === 'demo'
              ? 'Fuso atualizado. Atividades já criadas para hoje são mantidas.'
              : 'Fuso atualizado. Os lembretes já seguem o novo fuso; o dia dos exercícios e o limite de exercícios de dias anteriores passam a segui-lo em 24 horas.' });
          } catch (e) {
            setMsg({ tone: 'danger', text: friendlyError((e as Error).message) });
          }
        }} />
        <Button title="Usar o fuso deste dispositivo" kind="ghost" onPress={() => setTz(Intl.DateTimeFormat().resolvedOptions().timeZone)} />
      </Card>

      <Card>
        <T v="heading">Seus dados (LGPD)</T>
        <Button title="Exportar meus dados (JSON)" kind="secondary" onPress={exportData} />
        {!confirmDelete ? (
          <Button title={repo!.mode === 'demo' ? 'Apagar dados da demonstração' : 'Excluir minha conta'} kind="ghost" onPress={() => setConfirmDelete(true)} />
        ) : (
          <Notice tone="danger">
            <T v="small">Isto apaga definitivamente perfil, histórico, anotações e favoritos. Não pode ser desfeito.</T>
            <Button title="Confirmar exclusão" kind="danger" onPress={async () => {
              try {
                await repo!.deleteAccount();
                await signOut();
              } catch (e) {
                setMsg({ tone: 'danger', text: friendlyError((e as Error).message) });
              }
            }} />
            <Button title="Cancelar" kind="ghost" onPress={() => setConfirmDelete(false)} />
          </Notice>
        )}
      </Card>
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
    </Screen>
  );
}
