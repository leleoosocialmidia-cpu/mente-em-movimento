import { Platform } from 'react-native';

// Paleta editorial sóbria. Contraste de texto/fundo ≥ 7:1; destaques ≥ 4.5:1 nos dois temas.
export const palettes = {
  light: {
    bg: '#F6F4EF',
    surface: '#FFFFFF',
    surfaceAlt: '#EFECE4',
    text: '#1C1B19',
    muted: '#5C5850',
    border: '#DDD7CB',
    math: '#2D5B4E',
    mathSoft: '#E3EEEA',
    reflection: '#8A4527',
    reflectionSoft: '#F5E8E0',
    success: '#2B6E46',
    successSoft: '#E2F1E7',
    danger: '#A3261B',
    dangerSoft: '#F8E3E0',
    onAccent: '#FFFFFF',
  },
  dark: {
    bg: '#121211',
    surface: '#1B1B19',
    surfaceAlt: '#252421',
    text: '#EDEAE3',
    muted: '#ABA69B',
    border: '#34322E',
    math: '#8BC4B1',
    mathSoft: '#1E2D28',
    reflection: '#E0A381',
    reflectionSoft: '#33241C',
    success: '#86CFA2',
    successSoft: '#1C2C22',
    danger: '#F0968B',
    dangerSoft: '#3A1F1C',
    onAccent: '#121211',
  },
} as const;

// Uma cor por nível de dificuldade (1–7). Texto sobre a cor: branco no claro, escuro no escuro (≥ 4.5:1).
export const levelColors = {
  light: ['#1F7A4D', '#2563A8', '#7A4FB0', '#B4531A', '#A3326B', '#0E7C86', '#806408'],
  dark: ['#6FCF97', '#7FB2F0', '#C3A3EE', '#F0A070', '#EE8FBF', '#6ED3DC', '#E2C35A'],
} as const;

export type Palette ={ [K in keyof typeof palettes.light]: string };

// Fontes do sistema (sem download): serifas de leitura disponíveis em Windows, macOS/iOS, Android e Linux.
export const fonts = {
  sans: Platform.select({ web: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif", default: undefined }),
  serif: Platform.select({ web: "Charter, 'Bitstream Charter', 'Sitka Text', Cambria, Georgia, serif", ios: 'Charter', default: 'serif' }),
};

export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;
export const radius = { sm: 8, md: 12, lg: 16 } as const;
// Durações de movimento em ms (nenhuma passa de 400). `stagger` escalona listas, até `maxStagger` itens.
export const motion = { fast: 150, base: 250, slow: 350, stagger: 50, maxStagger: 5 } as const;
export const MAX_WIDTH = 1040;
export const READING_WIDTH = 680;
