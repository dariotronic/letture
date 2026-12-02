import type { SQLiteDatabase } from 'expo-sqlite';

import { bestMangaMatch } from '@/api/manga';
import { splitVolume } from '@/api/match';
import { deleteItem, getMangaByMalId, getVolumes, insertBook, insertManga, setVolume, updateManga } from '@/db/repo';
import type { Book, BookStatus, Manga, MangaStatus } from '@/db/types';

import { isCustomCover } from './customCover';

const toMangaStatus: Record<BookStatus, MangaStatus> = { reading: 'reading', read: 'reading', to_read: 'planned', abandoned: 'dropped' };
const toBookStatus: Record<MangaStatus, BookStatus> = { reading: 'reading', paused: 'reading', completed: 'read', planned: 'to_read', dropped: 'abandoned' };

/** Sposta le note da un elemento all'altro. Le liste no: quelle dei libri e dei manga sono separate. */
async function moveNotes(db: SQLiteDatabase, from: { type: 'book' | 'manga'; id: number }, to: { type: 'book' | 'manga'; id: number }) {
  await db.runAsync('UPDATE notes SET item_type = ?, item_id = ? WHERE item_type = ? AND item_id = ?', to.type, to.id, from.type, from.id);
}

/**
 * Un libro che in realtà è un volume manga: cerca la serie su AniList (o la unisce a quella già
 * in libreria), riporta stato, voto, letto/posseduto sul volume e sposta le note. Restituisce l'id del manga.
 */
export async function moveBookToManga(db: SQLiteDatabase, book: Book): Promise<number> {
  const fromSeries = book.series?.match(/^(.*?),?\s*#\s*(\d+)/);
  const fromTitle = splitVolume(book.title);
  const series = fromSeries?.[1].trim() || fromTitle.series;
  const volume = fromTitle.volume ?? (fromSeries ? parseInt(fromSeries[2], 10) : null) ?? 1;

  const match = await bestMangaMatch(series).catch(() => null);
  const existing = match?.mal_id ? await getMangaByMalId(db, match.mal_id) : null;
  let mangaId: number;
  if (existing) {
    mangaId = existing.id;
    if (existing.status === 'planned' && book.status !== 'to_read') await updateManga(db, mangaId, { status: toMangaStatus[book.status] });
  } else {
    const { type: _type, ...data } = match ?? { type: null };
    // Una copertina scelta a mano vale più di quella trovata.
    const cover = isCustomCover(book.cover_url) ? book.cover_url : (match?.cover_url ?? book.cover_url);
    mangaId = await insertManga(db, {
      ...data,
      title: match?.title || series,
      authors: match?.authors?.length ? match.authors : book.authors,
      synopsis: match?.synopsis ?? book.description,
      year_start: match?.year_start ?? book.original_year ?? book.year,
      cover_url: cover,
      status: match?.total_volumes === 1 && book.status === 'read' ? 'completed' : toMangaStatus[book.status],
      rating: book.rating,
      enriched: 1,
    });
  }
  if (book.status === 'read') {
    await setVolume(db, mangaId, volume, { read: true });
    if (book.finished_at) await db.runAsync('UPDATE manga_volumes SET read_at = ? WHERE manga_id = ? AND number = ?', book.finished_at, mangaId, volume);
  }
  if (book.owned) await setVolume(db, mangaId, volume, { owned: true });
  if (book.rating && existing) await setVolume(db, mangaId, volume, { rating: book.rating });
  await moveNotes(db, { type: 'book', id: book.id }, { type: 'manga', id: mangaId });
  if (book.review)
    await db.runAsync(
      "INSERT INTO notes (item_type, item_id, kind, text, location, created_at) VALUES ('manga', ?, 'note', ?, ?, ?)",
      mangaId,
      book.review,
      `Vol. ${volume}`,
      new Date().toISOString(),
    );
  await deleteItem(db, 'book', book.id);
  return mangaId;
}

/** Un manga che in realtà è un libro: diventa un libro con gli stessi dati, voto e note. Restituisce l'id del libro. */
export async function moveMangaToBooks(db: SQLiteDatabase, m: Manga): Promise<number> {
  const vols = await getVolumes(db, m.id);
  const lastRead = vols
    .map((v) => v.read_at)
    .filter((d): d is string => !!d)
    .sort()
    .pop();
  const status = toBookStatus[m.status];
  const bookId = await insertBook(db, {
    title: m.title,
    authors: m.authors,
    year: m.year_start,
    original_year: m.year_start,
    description: m.synopsis,
    cover_url: m.cover_url,
    status,
    rating: m.rating,
    owned: vols.some((v) => v.owned) ? 1 : 0,
    finished_at: status === 'read' ? (lastRead ?? null) : null,
    read_count: status === 'read' ? 1 : 0,
    // I dati ci sono già: niente arricchimento che potrebbe cambiare la copertina.
    enriched: 1,
  });
  await moveNotes(db, { type: 'manga', id: m.id }, { type: 'book', id: bookId });
  await deleteItem(db, 'manga', m.id);
  return bookId;
}
