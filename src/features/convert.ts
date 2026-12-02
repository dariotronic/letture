import type { SQLiteDatabase } from 'expo-sqlite';

import { bestComicMatch } from '@/api/comics';
import { bestMangaMatch } from '@/api/manga';
import { splitVolume } from '@/api/match';
import { deleteItem, getComicByGcdId, getManga, getMangaByMalId, getVolumes, insertBook, insertManga, setVolume, updateManga, type NewManga } from '@/db/repo';
import type { Book, BookStatus, Manga, MangaStatus, SeriesKind } from '@/db/types';
import type { Lang } from '@/i18n/strings';

import { isCustomCover } from './customCover';

const toMangaStatus: Record<BookStatus, MangaStatus> = { reading: 'reading', read: 'reading', to_read: 'planned', abandoned: 'dropped' };
const toBookStatus: Record<MangaStatus, BookStatus> = { reading: 'reading', paused: 'reading', completed: 'read', planned: 'to_read', dropped: 'abandoned' };

/** Sposta le note da un elemento all'altro. Le liste no: quelle dei libri e dei manga sono separate. */
async function moveNotes(db: SQLiteDatabase, from: { type: 'book' | 'manga'; id: number }, to: { type: 'book' | 'manga'; id: number }) {
  await db.runAsync('UPDATE notes SET item_type = ?, item_id = ? WHERE item_type = ? AND item_id = ?', to.type, to.id, from.type, from.id);
}

/** La serie già in libreria che corrisponde a quella trovata online, se c'è. */
export async function existingSeries(db: SQLiteDatabase, kind: SeriesKind, match: NewManga | null, title: string): Promise<Manga | null> {
  if (kind === 'manga') return match?.mal_id ? getMangaByMalId(db, match.mal_id) : null;
  if (match?.gcd_id) return getComicByGcdId(db, match.gcd_id);
  const r = await db.getFirstAsync<{ id: number }>("SELECT id FROM manga WHERE kind = 'comic' AND title = ? COLLATE NOCASE", match?.title || title);
  return r ? getManga(db, r.id) : null;
}

/**
 * Un libro che in realtà è un volume di una serie (manga o fumetto): cerca la serie online
 * (AniList per i manga, Apple Books e GCD per i fumetti) o la unisce a quella già in libreria,
 * riporta stato, voto, letto/posseduto sul volume e sposta le note. Restituisce l'id della serie.
 */
export async function moveBookToManga(db: SQLiteDatabase, book: Book, kind: SeriesKind = 'manga', lang: Lang = 'it'): Promise<number> {
  const fromSeries = book.series?.match(/^(.*?),?\s*#\s*(\d+)/);
  const fromTitle = splitVolume(book.title);
  const series = fromSeries?.[1].trim() || fromTitle.series;
  const volume = fromTitle.volume ?? (fromSeries ? parseInt(fromSeries[2], 10) : null) ?? 1;

  // Una graphic novel senza numero è una serie di un volume.
  const match: NewManga | null =
    kind === 'manga'
      ? await bestMangaMatch(series)
          .then((m) => (m ? (({ type: _t, ...rest }) => rest)(m) : null))
          .catch(() => null)
      : await bestComicMatch(series, book.authors, lang).catch(() => null);
  const existing = await existingSeries(db, kind, match, series);
  let mangaId: number;
  if (existing) {
    mangaId = existing.id;
    if (existing.status === 'planned' && book.status !== 'to_read') await updateManga(db, mangaId, { status: toMangaStatus[book.status] });
  } else {
    const data = match ?? {};
    // Una copertina scelta a mano vale più di quella trovata.
    const cover = isCustomCover(book.cover_url) ? book.cover_url : (match?.cover_url ?? book.cover_url);
    mangaId = await insertManga(db, {
      ...data,
      kind,
      publisher: match?.publisher ?? book.publisher,
      total_volumes: match?.total_volumes || (fromTitle.volume || fromSeries ? volume : 1),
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

/** Un manga che è un fumetto, o viceversa: cambia sezione con tutti i volumi e le note. Esce dalle liste dell'altra sezione. */
export async function setSeriesKind(db: SQLiteDatabase, id: number, kind: SeriesKind): Promise<void> {
  await db.runAsync("DELETE FROM list_items WHERE item_type = 'manga' AND item_id = ?", id);
  await updateManga(db, id, { kind });
}
