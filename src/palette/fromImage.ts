import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import jpeg from 'jpeg-js';

import { extractPalette, type Palette } from './extract';

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Scarica la copertina, la riduce a 40 px e ne estrae la palette. */
export async function paletteFromImageUrl(url: string): Promise<Palette> {
  const dest = new File(Paths.cache, `palette-${Date.now()}.jpg`);
  const file = await File.downloadFileAsync(url, dest, { idempotent: true });
  try {
    const ref = await ImageManipulator.manipulate(file.uri).resize({ width: 40 }).renderAsync();
    const out = await ref.saveAsync({ format: SaveFormat.JPEG, base64: true, compress: 1 });
    if (!out.base64) throw new Error('no base64');
    const decoded = jpeg.decode(base64ToBytes(out.base64), { useTArray: true, formatAsRGBA: true });
    return extractPalette(decoded.data as Uint8Array);
  } finally {
    try {
      file.delete();
    } catch {
      // ignora
    }
  }
}
