import { ensureContrast, hexToHsl, hslToHex } from './color';

export type Seed = { primary: string; accent: string };

export type ThemeColors = {
  bg: string;
  surface: string;
  tint: string;
  border: string;
  text: string;
  muted: string;
  primary: string;
  onPrimary: string;
  accent: string;
  /** Colore per icone di voto e dettagli d'accento, leggibile sullo sfondo. */
  accentInk: string;
  danger: string;
};

export type Theme = { dark: boolean; colors: ThemeColors; seed: Seed };

export const DEFAULT_SEED: Seed = { primary: '#2B2A27', accent: '#B08A3E' };

/** Costruisce i colori dell'app a partire dai colori estratti dalla copertina. */
export function buildTheme(seed: Seed, dark: boolean): Theme {
  const p = hexToHsl(seed.primary);
  const h = p.h;
  const sat = Math.min(p.s, 0.45);
  const colors: ThemeColors = dark
    ? (() => {
        const bg = hslToHex({ h, s: sat * 0.35, l: 0.07 });
        const primary = ensureContrast(hslToHex({ h, s: Math.max(p.s, 0.35), l: Math.max(p.l, 0.62) }), bg, 4.5);
        return {
          bg,
          surface: hslToHex({ h, s: sat * 0.3, l: 0.115 }),
          tint: hslToHex({ h, s: sat * 0.5, l: 0.17 }),
          border: hslToHex({ h, s: sat * 0.25, l: 0.2 }),
          text: hslToHex({ h, s: 0.08, l: 0.92 }),
          muted: ensureContrast(hslToHex({ h, s: 0.08, l: 0.66 }), bg, 4.5),
          primary,
          onPrimary: bg,
          accent: seed.accent,
          accentInk: ensureContrast(seed.accent, bg, 3),
          danger: '#F08A7E',
        };
      })()
    : (() => {
        const bg = hslToHex({ h, s: sat * 0.6, l: 0.965 });
        const primary = ensureContrast(ensureContrast(seed.primary, bg, 4.5), '#FFFFFF', 4.5);
        return {
          bg,
          surface: '#FFFFFF',
          tint: hslToHex({ h, s: sat * 0.7, l: 0.92 }),
          border: hslToHex({ h, s: sat * 0.4, l: 0.86 }),
          text: hslToHex({ h, s: 0.12, l: 0.11 }),
          muted: ensureContrast(hslToHex({ h, s: 0.08, l: 0.4 }), bg, 4.5),
          primary,
          onPrimary: '#FFFFFF',
          accent: seed.accent,
          accentInk: ensureContrast(seed.accent, bg, 3),
          danger: '#B3261E',
        };
      })();
  return { dark, colors, seed };
}
