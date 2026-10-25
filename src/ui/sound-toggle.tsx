import { Pressable, View } from 'react-native';

import { HOME_TRACKS, MUSIC, setSoundPrefs, useSoundPrefs } from '../services/sound.ts';
import { useApp } from '../state/app-context.tsx';
import { Icon, type IconName } from './icon.tsx';
import { Chip, T } from './kit.tsx';
import { radius, space } from './theme.ts';

const STEPS = 5;
const clamp = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * STEPS) / STEPS;

/**
 * Controles de som: mudo da música, volume (5 níveis), efeitos e, se `chooser`, a faixa da
 * tela inicial. Volume é um "adjustable": setas/gestos do leitor de tela aumentam e diminuem.
 */
export function SoundToggle({ musicLabel, chooser }: { musicLabel: string; chooser?: boolean }) {
  const { colors } = useApp();
  const { music, effects, volume, homeTrack } = useSoundPrefs();
  const level = Math.round(volume * STEPS);

  const iconBtn = (icon: IconName, label: string, on: boolean, onPress: () => void, role: 'switch' | 'button' = 'switch') => (
    <Pressable role={role} accessibilityState={role === 'switch' ? { checked: on } : undefined} accessibilityLabel={label} onPress={onPress}
      style={({ hovered }: { hovered?: boolean }) => ({ padding: 8, borderRadius: radius.md, backgroundColor: hovered ? colors.surfaceAlt : 'transparent' })}>
      <Icon name={icon} size={20} color={on ? colors.math : colors.muted} />
    </Pressable>
  );

  return (
    <View style={{ gap: space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
        {iconBtn(music ? 'music_note' : 'music_off', `Música de fundo (${musicLabel}): ${music ? 'tocando, toque para silenciar' : 'silenciada, toque para ligar'}`,
          music, () => setSoundPrefs({ music: !music }))}
        {iconBtn('volume_down', 'Diminuir volume da música', music, () => setSoundPrefs({ volume: clamp(volume - 1 / STEPS), music: true }), 'button')}
        <View
          accessibilityRole="adjustable"
          accessibilityLabel="Volume da música"
          accessibilityValue={{ min: 0, max: STEPS, now: music ? level : 0, text: music ? `${level * 20}%` : 'mudo' }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => setSoundPrefs({ volume: clamp(volume + (e.nativeEvent.actionName === 'increment' ? 1 : -1) / STEPS), music: true })}
          style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, paddingHorizontal: 4 }}>
          {Array.from({ length: STEPS }, (_, i) => (
            <Pressable key={i} accessibilityElementsHidden importantForAccessibility="no" onPress={() => setSoundPrefs({ volume: (i + 1) / STEPS, music: true })}
              hitSlop={6} style={{ width: 8, height: 8 + i * 4, borderRadius: 2, backgroundColor: music && i < level ? colors.math : colors.border }} />
          ))}
        </View>
        {iconBtn('volume_up', 'Aumentar volume da música', music, () => setSoundPrefs({ volume: clamp(volume + 1 / STEPS), music: true }), 'button')}
        <View style={{ width: 1, height: 20, backgroundColor: colors.border, marginHorizontal: space.xs }} />
        {iconBtn(effects ? 'graphic_eq' : 'volume_off',`Efeitos sonoros: ${effects ? 'ligados' : 'desligados'}`, effects,
          () => setSoundPrefs({ effects: !effects }))}
        <T v="small" style={{ fontSize: 12 }}>{music ? musicLabel : 'Música silenciada'}</T>
      </View>
      {chooser ? (
        <View role="radiogroup" accessibilityLabel="Escolha a música para foco" style={{ flexDirection: 'row', gap: space.xs, flexWrap: 'wrap' }}>
          {HOME_TRACKS.map((id) => (
            <Chip key={id} label={MUSIC[id].label} selected={homeTrack === id} onPress={() => setSoundPrefs({ homeTrack: id, music: true })} />
          ))}
        </View>
      ) : null}
    </View>
  );
}
