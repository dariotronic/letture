import * as DocumentPicker from 'expo-document-picker';
import { Directory, File } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';

import { exportBackup, importBooks, importManga, isBackup, restoreBackup } from '@/db/repo';
import { parseGoodreadsCsv, type ImportedBook } from '@/import/goodreads';
import { malBytesToXml, parseMalXml, type ImportedManga } from '@/import/mal';

async function pick(types: string[]): Promise<File | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: types, copyToCacheDirectory: true });
  if (r.canceled) return null;
  return new File(r.assets[0].uri);
}

export async function pickGoodreads(): Promise<ImportedBook[] | null> {
  const f = await pick(['text/csv', 'text/comma-separated-values', 'text/plain', 'application/octet-stream', '*/*']);
  if (!f) return null;
  const books = parseGoodreadsCsv(await f.text());
  if (books.length === 0) throw new Error('invalid');
  return books;
}

export async function pickMal(): Promise<ImportedManga[] | null> {
  const f = await pick(['application/gzip', 'application/x-gzip', 'text/xml', 'application/xml', '*/*']);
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
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
  const file = dir.createFile(`letture-backup-${stamp}.json`, 'application/json');
  await file.write(JSON.stringify(data));
  return true;
}

export async function pickBackup(): Promise<Awaited<ReturnType<typeof exportBackup>> | null> {
  const f = await pick(['application/json', '*/*']);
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

export { restoreBackup };
