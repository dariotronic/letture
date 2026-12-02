import { contrast } from '@/theme/color';
import { buildTheme } from '@/theme/buildTheme';

import { extractPalette, rotatePalette } from '../extract';

function image(colors: [number, number, number, number][]): Uint8Array {
  const out: number[] = [];
  for (const [r, g, b, n] of colors) for (let i = 0; i < n; i++) out.push(r, g, b, 255);
  return new Uint8Array(out);
}

describe('extractPalette', () => {
  it('sceglie il colore saturo dominante e un accento di tonalità diversa', () => {
    // Copertina rossa con dettagli oro e molto bianco.
    const p = extractPalette(image([[142, 44, 31, 500], [212, 166, 74, 120], [250, 250, 250, 900]]));
    expect(p.primary).toBe('#8E2C1F');
    expect(p.accent).toBe('#D4A64A');
    expect(p.swatches.length).toBeGreaterThanOrEqual(2);
  });

  it('ruota gli swatch', () => {
    const p = extractPalette(image([[142, 44, 31, 500], [212, 166, 74, 120], [47, 93, 138, 100]]));
    const r = rotatePalette(p);
    expect(r.primary).not.toBe(p.primary);
  });
});

describe('buildTheme', () => {
  it('garantisce testo leggibile in chiaro e scuro', () => {
    for (const dark of [false, true]) {
      const t = buildTheme({ primary: '#D4A64A', accent: '#2F5D8A' }, dark);
      expect(contrast(t.colors.text, t.colors.bg)).toBeGreaterThanOrEqual(7);
      expect(contrast(t.colors.muted, t.colors.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.colors.primary, t.colors.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.colors.onPrimary, t.colors.primary)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
