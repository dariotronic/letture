import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import type { SQLiteDatabase } from 'expo-sqlite';

/** Copertine scelte dall'utente (foto o galleria): vivono nei documenti dell'app. */
const DIR_NAME = 'covers';

function coversDir(): Directory {
  const dir = new Directory(Paths.document, DIR_NAME);
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

export function isCustomCover(url: string | null | undefined): boolean {
  return !!url && url.startsWith('file:') && url.includes(`/${DIR_NAME}/`);
}

/** Nome del file di una copertina personalizzata (per il backup). */
export function customCoverName(url: string): string {
  return url.slice(url.lastIndexOf('/') + 1);
}

export function deleteCustomCover(url: string | null | undefined) {
  if (!isCustomCover(url)) return;
  try {
    const f = new File(url!);
    if (f.exists) f.delete();
  } catch {
    // già sparita
  }
}

/** Riduce l'immagine (900 px di altezza le copertine, 400 px la foto profilo), la salva e ne restituisce l'URI. */
async function store(sourceUri: string, key: string, size: { height: number } | { width: number } = { height: 900 }): Promise<string> {
  const ref = await ImageManipulator.manipulate(sourceUri).resize(size).renderAsync();
  const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
  const dest = new File(coversDir(), `${key}-${Date.now()}.jpg`);
  new File(out.uri).moveSync(dest);
  return dest.uri;
}

async function pickImage(source: 'camera' | 'library', aspect: [number, number]): Promise<string | null> {
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect, quality: 1 };
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error('camera-denied');
  }
  const r = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (r.canceled || !r.assets[0]) return null;
  return r.assets[0].uri;
}

/** Foto o galleria → URI della copertina salvata, oppure null se l'utente annulla. */
export async function pickCustomCover(source: 'camera' | 'library', key: string): Promise<string | null> {
  const uri = await pickImage(source, [2, 3]);
  return uri ? store(uri, key) : null;
}

/** Foto profilo quadrata. */
export async function pickAvatar(source: 'camera' | 'library'): Promise<string | null> {
  const uri = await pickImage(source, [1, 1]);
  return uri ? store(uri, 'avatar', { width: 400 }) : null;
}

/** Copertine personalizzate da mettere nel backup: nome file → base64. */
export async function collectCustomCovers(urls: (string | null)[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const u of urls) {
    if (!isCustomCover(u)) continue;
    const f = new File(u!);
    if (f.exists) out[customCoverName(u!)] = await f.base64();
  }
  return out;
}

/** Riscrive i file dal backup e restituisce l'URI locale per ciascun nome. */
export async function restoreCustomCovers(covers: Record<string, string>): Promise<Record<string, string>> {
  const dir = coversDir();
  const uris: Record<string, string> = {};
  for (const [name, b64] of Object.entries(covers)) {
    if (!/^[\w.-]+\.jpg$/.test(name)) continue; // niente percorsi strani da un file esterno
    const f = new File(dir, name);
    if (f.exists) f.delete();
    f.create();
    await f.write(b64, { encoding: 'base64' });
    uris[name] = f.uri;
  }
  return uris;
}

/**
 * Elimina i file non più usati da nessun libro, manga o dalla foto profilo.
 * Le copertine non si cancellano subito, così un'eliminazione si può annullare: ci pensa questa all'avvio.
 */
export async function cleanupCustomCovers(db: SQLiteDatabase): Promise<void> {
  const rows = await db.getAllAsync<{ u: string | null }>(
    `SELECT cover_url u FROM books UNION SELECT cover_url u FROM manga UNION SELECT value u FROM settings WHERE key = 'avatar'`,
  );
  const used = new Set(
    rows
      .map((r) => (r.u ?? '').replace(/^"|"$/g, ''))
      .filter(isCustomCover)
      .map(customCoverName),
  );
  for (const item of coversDir().list()) {
    if (item instanceof File && !used.has(item.name)) item.delete();
  }
}
