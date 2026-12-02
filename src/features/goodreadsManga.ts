import type { SQLiteDatabase } from 'expo-sqlite';

import { bestComicMatch } from '@/api/comics';
import { bestMangaMatch } from '@/api/manga';
import { addNote, deleteItem, insertManga, setVolume, updateManga, type NewManga } from '@/db/repo';
import type { MangaStatus, SeriesKind } from '@/db/types';
import type { Lang } from '@/i18n/strings';
import type { ImportedBook } from '@/import/goodreads';

import { existingSeries } from './convert';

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
 * Importa come manga (o fumetti) le righe di Goodreads scelte dall'utente: cerca la serie online
 * (AniList per i manga, Apple Books e GCD per i fumetti), la unisce a quella già in libreria e
 * segna i volumi letti e posseduti. Una graphic novel senza numero è il volume 1 di 1.
 * Se una riga era già stata importata come libro, la toglie dai libri.
 */
export async function importGoodreadsManga(
  db: SQLiteDatabase,
  rows: ImportedBook[],
  onProgress?: (done: number, total: number) => void,
  kind: SeriesKind = 'manga',
  lang: Lang = 'it',
): Promise<{ added: number; merged: number; moved: number }> {
  let added = 0,
    merged = 0,
    moved = 0,
    done = 0;
  const groups = [...groupBySeries(rows).values()];
  for (const vols of groups) {
    const first = vols[0];
    const match: NewManga | null =
      kind === 'manga'
        ? await bestMangaMatch(first.mangaSeries)
            .then((m) => (m ? (({ type: _t, ...rest }) => rest)(m) : null))
            .catch(() => null)
        : await bestComicMatch(first.mangaSeries, first.authors, lang).catch(() => null);
    const existing = await existingSeries(db, kind, match, first.mangaSeries);
    let mangaId: number;
    if (existing) {
      mangaId = existing.id;
      merged++;
    } else {
      const ratings = vols.map((v) => v.rating).filter((r): r is number => r !== null);
      const single = vols.every((v) => !v.volume);
      mangaId = await insertManga(db, {
        ...match,
        kind,
        total_volumes: match?.total_volumes || (single ? 1 : 0),
        publisher: match?.publisher ?? first.publisher,
        title: match?.title || first.mangaSeries,
        authors: match?.authors?.length ? match.authors : first.authors,
        status: seriesStatus(vols),
        rating: ratings.length ? Math.max(...ratings) : null,
        enriched: 1,
      });
      added++;
    }
    for (const v of vols) {
      // Un fumetto senza numero (graphic novel) è il volume 1.
      const volume = v.volume ?? (kind === 'comic' ? 1 : null);
      if (volume) {
        if (v.status === 'read') {
          await setVolume(db, mangaId, volume, { read: true });
          if (v.dateRead) await db.runAsync('UPDATE manga_volumes SET read_at = ? WHERE manga_id = ? AND number = ?', v.dateRead, mangaId, volume);
        }
        if (v.owned) await setVolume(db, mangaId, volume, { owned: true });
        if (v.rating) await setVolume(db, mangaId, volume, { rating: v.rating });
      }
      const text = [v.review, v.privateNotes].filter(Boolean).join('\n\n');
      if (text && !existing) await addNote(db, { item_type: 'manga', item_id: mangaId, kind: 'note', text, location: v.volume ? `Vol. ${v.volume}` : null });
      // Era finito tra i libri con un import precedente: lo sposta.
      const asBook = await db.getFirstAsync<{ id: number; cover_url: string | null }>('SELECT id, cover_url FROM books WHERE goodreads_id = ?', v.goodreadsId);
      if (asBook) {
        await deleteItem(db, 'book', asBook.id);
        moved++;
      }
    }
    if (existing && existing.status === 'planned' && vols.some((v) => v.status !== 'to_read')) await updateManga(db, mangaId, { status: seriesStatus(vols) });
    onProgress?.(++done, groups.length);
  }
  return { added, merged, moved };
}
