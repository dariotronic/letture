import type { SQLiteDatabase } from 'expo-sqlite';

import { bestMangaMatch } from '@/api/manga';
import { addNote, deleteItem, getMangaByMalId, insertManga, setVolume, updateManga } from '@/db/repo';
import type { MangaStatus } from '@/db/types';
import type { ImportedBook } from '@/import/goodreads';

import { deleteCustomCover } from './customCover';

/** Raggruppa i volumi di Goodreads per serie: "Vol. 1" e "Vol. 2" diventano un solo manga. */
export function groupBySeries(rows: ImportedBook[]): Map<string, ImportedBook[]> {
  const groups = new Map<string, ImportedBook[]>();
  for (const r of rows) {
    const key = r.mangaSeries.toLowerCase().trim();
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return groups;
}

function seriesStatus(rows: ImportedBook[]): MangaStatus {
  if (rows.some((r) => r.status === 'reading')) return 'reading';
  if (rows.some((r) => r.status === 'read')) return 'reading';
  if (rows.every((r) => r.status === 'abandoned')) return 'dropped';
  return 'planned';
}

/**
 * Importa come manga le righe di Goodreads scelte dall'utente: cerca la serie su AniList,
 * la unisce a quella già in libreria (stesso id MyAnimeList) e segna i volumi letti e posseduti.
 * Se una riga era già stata importata come libro, la toglie dai libri.
 */
export async function importGoodreadsManga(
  db: SQLiteDatabase,
  rows: ImportedBook[],
  onProgress?: (done: number, total: number) => void,
): Promise<{ added: number; merged: number; moved: number }> {
  let added = 0,
    merged = 0,
    moved = 0,
    done = 0;
  const groups = [...groupBySeries(rows).values()];
  for (const vols of groups) {
    const first = vols[0];
    const match = await bestMangaMatch(first.mangaSeries).catch(() => null);
    const existing = match?.mal_id ? await getMangaByMalId(db, match.mal_id) : null;
    let mangaId: number;
    if (existing) {
      mangaId = existing.id;
      merged++;
    } else {
      const ratings = vols.map((v) => v.rating).filter((r): r is number => r !== null);
      const { type: _type, ...data } = match ?? { type: null };
      mangaId = await insertManga(db, {
        ...data,
        title: match?.title || first.mangaSeries,
        authors: match?.authors?.length ? match.authors : first.authors,
        status: seriesStatus(vols),
        rating: ratings.length ? Math.max(...ratings) : null,
        enriched: 1,
      });
      added++;
    }
    for (const v of vols) {
      if (v.volume) {
        if (v.status === 'read') {
          await setVolume(db, mangaId, v.volume, { read: true });
          if (v.dateRead) await db.runAsync('UPDATE manga_volumes SET read_at = ? WHERE manga_id = ? AND number = ?', v.dateRead, mangaId, v.volume);
        }
        if (v.owned) await setVolume(db, mangaId, v.volume, { owned: true });
        if (v.rating) await setVolume(db, mangaId, v.volume, { rating: v.rating });
      }
      const text = [v.review, v.privateNotes].filter(Boolean).join('\n\n');
      if (text && !existing) await addNote(db, { item_type: 'manga', item_id: mangaId, kind: 'note', text, location: v.volume ? `Vol. ${v.volume}` : null });
      // Era finito tra i libri con un import precedente: lo sposta.
      const asBook = await db.getFirstAsync<{ id: number; cover_url: string | null }>('SELECT id, cover_url FROM books WHERE goodreads_id = ?', v.goodreadsId);
      if (asBook) {
        await deleteItem(db, 'book', asBook.id);
        deleteCustomCover(asBook.cover_url);
        moved++;
      }
    }
    if (existing && existing.status === 'planned' && vols.some((v) => v.status !== 'to_read')) await updateManga(db, mangaId, { status: seriesStatus(vols) });
    onProgress?.(++done, groups.length);
  }
  return { added, merged, moved };
}
