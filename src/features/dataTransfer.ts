import * as DocumentPicker from 'expo-document-picker';
import { Directory, File } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';

import { exportBackup, importBooks, importManga, isBackup, restoreBackup as restoreTables, type Backup } from '@/db/repo';
import { parseGoodreadsCsv, type ImportedBook } from '@/import/goodreads';
import { malBytesToXml, parseMalXml, type ImportedManga } from '@/import/mal';

import { collectCustomCovers, customCoverName, isCustomCover, restoreCustomCovers } from './customCover';

// Nessun filtro sul tipo: su Android i MIME di .gz/.csv cambiano da un file manager all'altro
// e alcuni nascondono il file giusto. Il contenuto viene controllato dopo la scelta.
async function pick(): Promise<File | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (r.canceled) return null;
  return new File(r.assets[0].uri);
}

export async function pickGoodreads(): Promise<ImportedBook[] | null> {
  const f = await pick();
  if (!f) return null;
  const books = parseGoodreadsCsv(await f.text());
  if (books.length === 0) throw new Error('invalid');
  return books;
}

export async function pickMal(): Promise<ImportedManga[] | null> {
  const f = await pick();
  if (!f) return null;
  const list = parseMalXml(malBytesToXml(f.bytesSync()));
  if (list.length === 0) throw new Error('invalid');
  return list;
}

export { importBooks, importManga };

/** Salva il backup in una cartella scelta dall'utente (es. Download). */
export async function saveBackup(db: SQLiteDatabase): Promise<boolean> {
  const dir = await Directory.pickDirectoryAsync().catch(() => null);
  if (!dir) return false;
  const data = await exportBackup(db);
  const avatar = (data.tables.settings ?? []).find((r) => r.key === 'avatar');
  data.covers = await collectCustomCovers([
    ...(data.tables.books ?? []).map((b) => (b.cover_url as string) ?? null),
    ...(data.tables.manga ?? []).map((m) => (m.cover_url as string) ?? null),
    avatar ? (JSON.parse(String(avatar.value)) as string | null) : null,
  ]);
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
  const file = dir.createFile(`letture-backup-${stamp}.json`, 'application/json');
  await file.write(JSON.stringify(data));
  return true;
}

export async function pickBackup(): Promise<Awaited<ReturnType<typeof exportBackup>> | null> {
  const f = await pick();
  if (!f) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(await f.text());
  } catch {
    throw new Error('invalid');
  }
  if (!isBackup(parsed)) throw new Error('invalid');
  return parsed;
}

/** Ripristina dati e copertine personalizzate, rimettendo i percorsi giusti per questo telefono. */
export async function restoreBackup(db: SQLiteDatabase, backup: Backup): Promise<void> {
  const uris = backup.covers ? await restoreCustomCovers(backup.covers) : {};
  const local = (url: string | null) => (isCustomCover(url) ? (uris[customCoverName(url!)] ?? null) : url);
  for (const r of [...(backup.tables.books ?? []), ...(backup.tables.manga ?? [])]) r.cover_url = local((r.cover_url as string | null) ?? null);
  for (const r of backup.tables.settings ?? []) {
    if (r.key !== 'avatar') continue;
    try {
      r.value = JSON.stringify(local(JSON.parse(String(r.value)) as string | null));
    } catch {
      r.value = 'null';
    }
  }
  await restoreTables(db, backup);
}
