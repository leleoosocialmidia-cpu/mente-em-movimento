import { Pressable, View } from 'react-native';

import { setSoundPrefs, useSoundPrefs } from '../services/sound.ts';
import { useApp } from '../state/app-context.tsx';
import { Icon } from './icon.tsx';
import { T } from './kit.tsx';
import { radius, space } from './theme.ts';

/** Botões compactos para ligar/desligar música e efeitos, usados no exercício e na reflexão. */
export function SoundToggle({ musicLabel }: { musicLabel: string }) {
  const { colors } = useApp();
  const { music, effects } = useSoundPrefs();
  const item = (on: boolean, icon: 'music_note' | 'music_off' | 'volume_up' | 'volume_off', label: string, text: string, onPress: () => void) => (
    <Pressable role="switch" accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={onPress}
      style={({ hovered }: { hovered?: boolean }) => ({
        flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 10, borderRadius: radius.md,
        backgroundColor: hovered ? colors.surfaceAlt : 'transparent',
      })}>
      <Icon name={icon} size={18} color={on ? colors.math : colors.muted} />
      <T v="small" color={on ? colors.text : colors.muted} style={{ fontSize: 12, textDecorationLine: on ? 'none' : 'line-through' }}>{text}</T>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', gap: space.xs }}>
      {item(music, music ? 'music_note' : 'music_off', `Música de fundo: ${musicLabel}`, 'Música', () => setSoundPrefs({ music: !music }))}
      {item(effects, effects ? 'volume_up' : 'volume_off', 'Efeitos sonoros', 'Efeitos', () => setSoundPrefs({ effects: !effects }))}
    </View>
  );
}
