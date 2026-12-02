import { hueDistance, rgbToHex, rgbToHsl } from '@/theme/color';

export type Palette = { primary: string; accent: string; swatches: string[] };

type Bucket = { r: number; g: number; b: number; n: number };

/**
 * Estrae i colori dominanti da pixel RGBA. Raggruppa i colori in cubi 16x16x16,
 * scarta quasi-bianchi e quasi-neri e premia i colori saturi.
 */
export function extractPalette(rgba: Uint8Array, count = 5): Palette {
  const buckets = new Map<number, Bucket>();
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if (rgba[i + 3] < 128) continue;
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const bk = buckets.get(key);
    if (bk) {
      bk.r += r; bk.g += g; bk.b += b; bk.n++;
    } else buckets.set(key, { r, g, b, n: 1 });
  }
  const scored = [...buckets.values()]
    .map((bk) => {
      const rgb = { r: bk.r / bk.n, g: bk.g / bk.n, b: bk.b / bk.n };
      const hsl = rgbToHsl(rgb);
      const extreme = hsl.l > 0.93 || hsl.l < 0.06;
      const score = bk.n * (0.25 + hsl.s) * (extreme ? 0.05 : 1) * (hsl.l > 0.85 ? 0.4 : 1);
      return { hex: rgbToHex(rgb), hsl, score };
    })
    .sort((a, b) => b.score - a.score);

  // Tiene colori distinti tra loro (tonalità o luminosità diverse).
  const picked: typeof scored = [];
  for (const c of scored) {
    const distinct = picked.every(
      (p) => hueDistance(p.hsl.h, c.hsl.h) > 25 || Math.abs(p.hsl.l - c.hsl.l) > 0.25,
    );
    if (distinct) picked.push(c);
    if (picked.length >= count) break;
  }
  if (picked.length === 0) return { primary: '#2B2A27', accent: '#B08A3E', swatches: ['#2B2A27', '#B08A3E'] };
  const primary = picked[0];
  const accent =
    picked.find((c) => c !== primary && hueDistance(c.hsl.h, primary.hsl.h) > 40 && c.hsl.s > 0.2) ??
    picked[1] ??
    primary;
  return { primary: primary.hex, accent: accent.hex, swatches: picked.map((p) => p.hex) };
}

/** "Rimescola": usa lo swatch successivo come primario. */
export function rotatePalette(p: Palette): Palette {
  if (p.swatches.length < 2) return p;
  const idx = p.swatches.indexOf(p.primary);
  const next = p.swatches[(idx + 1) % p.swatches.length];
  const accent = p.swatches.find((s) => s !== next && s !== p.primary) ?? p.primary;
  return { ...p, primary: next, accent };
}
