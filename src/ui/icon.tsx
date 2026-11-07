import { SymbolView, type SFSymbol } from 'expo-symbols';
import type { ColorValue, StyleProp, ViewStyle } from 'react-native';

// Nome Material (Android/web) → SF Symbol (iOS).
const SF: Record<string, SFSymbol> = {
  home: 'house', history: 'clock.arrow.circlepath', person: 'person.crop.circle', calculate: 'function',
  chevron_left: 'chevron.left', chevron_right: 'chevron.right', check_circle: 'checkmark.circle.fill',
  cancel: 'xmark.circle.fill', radio_button_unchecked: 'circle', lightbulb: 'lightbulb', star: 'star.fill',
  kid_star: 'star', auto_stories: 'book', psychology: 'brain.head.profile', function: 'function',
  lock: 'lock', workspace_premium: 'crown', edit_note: 'square.and.pencil', today: 'calendar',
  local_fire_department: 'flame', trending_up: 'chart.line.uptrend.xyaxis', settings: 'gearshape',
  notifications: 'bell', menu_book: 'book.closed', school: 'graduationcap', check: 'checkmark', arrow_forward: 'arrow.right',
  format_quote: 'quote.opening', bookmark: 'bookmark', admin_panel_settings: 'person.badge.key', shield: 'checkmark.shield',
  music_note: 'music.note', music_off: 'speaker.slash', volume_up: 'speaker.wave.2', volume_off: 'speaker.slash.fill',
  celebration: 'party.popper', emoji_events: 'trophy', volume_down: 'speaker.wave.1', graphic_eq: 'waveform',
  headphones: 'headphones', close: 'xmark', share: 'square.and.arrow.up',
};

export type IconName = keyof typeof SF;

/** Ícone decorativo (oculto para leitores de tela); o texto ao lado ou o rótulo do botão dá o sentido. */
export function Icon({ name, size = 20, color, style }: { name: IconName; size?: number; color: ColorValue; style?: StyleProp<ViewStyle> }) {
  return <SymbolView name={{ ios: SF[name], android: name as never, web: name as never }} size={size} tintColor={color} style={style} aria-hidden />;
}
