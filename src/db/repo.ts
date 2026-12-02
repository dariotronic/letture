import type { SQLiteDatabase } from 'expo-sqlite';

import type { ImportedBook } from '@/import/goodreads';
import type { ImportedManga } from '@/import/mal';

import { TABLES } from './schema';
import { type Book, type BookStatus, type ItemType, type List, type Manga, type MangaStatus, type MangaVolume, type Note, type SeriesKind, now, today } from './types';

const json = (v: unknown) => JSON.stringify(v ?? []);
const parseArr = (v: unknown): string[] => {
  try {
    const a = JSON.parse(String(v ?? '[]'));
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
};

type Row = Record<string, unknown>;
const toBook = (r: Row): Book => ({ ...(r as Book), authors: parseArr(r.authors), contributors: parseArr(r.contributors) });
const toManga = (r: Row): Manga => ({ ...(r as Manga), authors: parseArr(r.authors), genres: parseArr(r.genres) });

/* ------------------------------ impostazioni ------------------------------ */

export async function getSetting<T>(db: SQLiteDatabase, key: string, fallback: T): Promise<T> {
  const r = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', key);
  if (!r) return fallback;
  try {
    return JSON.parse(r.value) as T;
  } catch {
    return fallback;
  }
}

export async function setSetting(db: SQLiteDatabase, key: string, value: unknown): Promise<void> {
  await db.runAsync('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', key, JSON.stringify(value));
}

/* ---------------------------------- libri --------------------------------- */

export type NewBook = Partial<Omit<Book, 'id' | 'added_at'>> & { title: string };

export async function insertBook(db: SQLiteDatabase, b: NewBook): Promise<number> {
  const r = await db.runAsync(
    `INSERT INTO books (title, series, authors, contributors, year, original_year, publisher, pages, isbn, isbn13,
      language, description, cover_url, source, source_id, goodreads_id, status, current_page, rating, review, owned,
      started_at, finished_at, read_count, added_at, enriched)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    b.title,
    b.series ?? null,
    json(b.authors),
    json(b.contributors),
    b.year ?? null,
    b.original_year ?? null,
    b.publisher ?? null,
    b.pages ?? null,
    b.isbn ?? null,
    b.isbn13 ?? null,
    b.language ?? null,
    b.description ?? null,
    b.cover_url ?? null,
    b.source ?? null,
    b.source_id ?? null,
    b.goodreads_id ?? null,
    b.status ?? 'to_read',
    b.current_page ?? null,
    b.rating ?? null,
    b.review ?? null,
    b.owned ?? 0,
    b.started_at ?? null,
    b.finished_at ?? null,
    b.read_count ?? 0,
    now(),
    b.enriched ?? 0,
  );
  return r.lastInsertRowId;
}

export async function getBook(db: SQLiteDatabase, id: number): Promise<Book | null> {
  const r = await db.getFirstAsync<Row>('SELECT * FROM books WHERE id = ?', id);
  return r ? toBook(r) : null;
}

export async function listBooks(db: SQLiteDatabase, status?: BookStatus): Promise<Book[]> {
  const order = status === 'read' ? 'COALESCE(finished_at, added_at) DESC' : status === 'to_read' ? 'added_at DESC' : 'added_at DESC';
  const rows = status
    ? await db.getAllAsync<Row>(`SELECT * FROM books WHERE status = ? ORDER BY ${order}`, status)
    : await db.getAllAsync<Row>(`SELECT * FROM books ORDER BY added_at DESC`);
  return rows.map(toBook);
}

export async function countBooksByStatus(db: SQLiteDatabase): Promise<Record<BookStatus, number>> {
  const rows = await db.getAllAsync<{ status: BookStatus; n: number }>('SELECT status, COUNT(*) n FROM books GROUP BY status');
  const out: Record<BookStatus, number> = { reading: 0, to_read: 0, read: 0, abandoned: 0 };
  for (const r of rows) out[r.status] = r.n;
  return out;
}

const BOOK_FIELDS = new Set([
  'title',
  'series',
  'year',
  'original_year',
  'publisher',
  'pages',
  'isbn',
  'isbn13',
  'language',
  'description',
  'cover_url',
  'source',
  'source_id',
  'status',
  'current_page',
  'rating',
  'review',
  'owned',
  'started_at',
  'finished_at',
  'read_count',
  'enriched',
  'authors',
  'contributors',
]);

export async function updateBook(db: SQLiteDatabase, id: number, patch: Partial<Book>): Promise<void> {
  const keys = Object.keys(patch).filter((k) => BOOK_FIELDS.has(k));
  if (keys.length === 0) return;
  const vals = keys.map((k) => {
    const v = (patch as Row)[k];
    return k === 'authors' || k === 'contributors' ? json(v) : (v as string | number | null);
  });
  await db.runAsync(`UPDATE books SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, ...vals, id);
}

/** Cambia stato aggiornando le date in modo coerente. */
export async function setBookStatus(db: SQLiteDatabase, book: Book, status: BookStatus): Promise<void> {
  const patch: Partial<Book> = { status };
  if (status === 'reading' && !book.started_at) patch.started_at = today();
  if (status === 'read') {
    patch.finished_at = book.finished_at ?? today();
    patch.read_count = Math.max(1, book.read_count);
    if (book.pages) patch.current_page = book.pages;
  }
  await updateBook(db, book.id, patch);
}

export async function deleteItem(db: SQLiteDatabase, type: ItemType, id: number): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM notes WHERE item_type = ? AND item_id = ?', type, id);
    await db.runAsync('DELETE FROM list_items WHERE item_type = ? AND item_id = ?', type, id);
    if (type === 'book') await db.runAsync('DELETE FROM books WHERE id = ?', id);
    else {
      await db.runAsync('DELETE FROM manga_volumes WHERE manga_id = ?', id);
      await db.runAsync('DELETE FROM manga WHERE id = ?', id);
    }
  });
}

/* ---------------------------------- manga --------------------------------- */

export type NewManga = Partial<Omit<Manga, 'id' | 'added_at'>> & { title: string };

export async function insertManga(db: SQLiteDatabase, m: NewManga): Promise<number> {
  const r = await db.runAsync(
    `INSERT INTO manga (kind, mal_id, gcd_id, publisher, title, title_en, title_ja, authors, year_start, year_end, pub_status, magazine,
      demographic, genres, synopsis, cover_url, total_volumes, total_chapters, status, rating,
      added_at, enriched)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    m.kind ?? 'manga',
    m.mal_id ?? null,
    m.gcd_id ?? null,
    m.publisher ?? null,
    m.title,
    m.title_en ?? null,
    m.title_ja ?? null,
    json(m.authors),
    m.year_start ?? null,
    m.year_end ?? null,
    m.pub_status ?? null,
    m.magazine ?? null,
    m.demographic ?? null,
    json(m.genres),
    m.synopsis ?? null,
    m.cover_url ?? null,
    m.total_volumes ?? 0,
    m.total_chapters ?? 0,
    m.status ?? 'planned',
    m.rating ?? null,
    now(),
    m.enriched ?? 0,
  );
  return r.lastInsertRowId;
}

export async function getManga(db: SQLiteDatabase, id: number): Promise<Manga | null> {
  const r = await db.getFirstAsync<Row>('SELECT * FROM manga WHERE id = ?', id);
  return r ? toManga(r) : null;
}

export async function getComicByGcdId(db: SQLiteDatabase, gcdId: number): Promise<Manga | null> {
  const r = await db.getFirstAsync<Row>('SELECT * FROM manga WHERE gcd_id = ?', gcdId);
  return r ? toManga(r) : null;
}

export async function getMangaByMalId(db: SQLiteDatabase, malId: number): Promise<Manga | null> {
  const r = await db.getFirstAsync<Row>('SELECT * FROM manga WHERE mal_id = ?', malId);
  return r ? toManga(r) : null;
}

export type MangaWithProgress = Manga & { read_count: number; owned_count: number; last_read: number };

const MANGA_PROGRESS = `SELECT m.*,
  (SELECT COUNT(*) FROM manga_volumes v WHERE v.manga_id = m.id AND v.read = 1) read_count,
  (SELECT COUNT(*) FROM manga_volumes v WHERE v.manga_id = m.id AND v.owned = 1) owned_count,
  (SELECT COALESCE(MAX(number), 0) FROM manga_volumes v WHERE v.manga_id = m.id AND v.read = 1) last_read
  FROM manga m`;

export async function listManga(db: SQLiteDatabase, status?: MangaStatus, kind: SeriesKind = 'manga'): Promise<MangaWithProgress[]> {
  const rows = status
    ? await db.getAllAsync<Row>(`${MANGA_PROGRESS} WHERE m.kind = ? AND m.status = ? ORDER BY m.added_at DESC`, kind, status)
    : await db.getAllAsync<Row>(`${MANGA_PROGRESS} WHERE m.kind = ? ORDER BY m.added_at DESC`, kind);
  return rows.map((r) => ({ ...toManga(r), read_count: Number(r.read_count), owned_count: Number(r.owned_count), last_read: Number(r.last_read) }));
}

export async function countMangaByStatus(db: SQLiteDatabase, kind: SeriesKind = 'manga'): Promise<Record<MangaStatus, number>> {
  const rows = await db.getAllAsync<{ status: MangaStatus; n: number }>('SELECT status, COUNT(*) n FROM manga WHERE kind = ? GROUP BY status', kind);
  const out: Record<MangaStatus, number> = { reading: 0, paused: 0, completed: 0, planned: 0, dropped: 0 };
  for (const r of rows) out[r.status] = r.n;
  return out;
}

const MANGA_FIELDS = new Set([
  'title',
  'title_en',
  'title_ja',
  'year_start',
  'year_end',
  'pub_status',
  'magazine',
  'demographic',
  'synopsis',
  'cover_url',
  'total_volumes',
  'total_chapters',
  'status',
  'rating',
  'enriched',
  'authors',
  'genres',
  'mal_id',
  'gcd_id',
  'publisher',
  'kind',
]);

export async function updateManga(db: SQLiteDatabase, id: number, patch: Partial<Manga>): Promise<void> {
  const keys = Object.keys(patch).filter((k) => MANGA_FIELDS.has(k));
  if (keys.length === 0) return;
  const vals = keys.map((k) => {
    const v = (patch as Row)[k];
    return k === 'authors' || k === 'genres' ? json(v) : (v as string | number | null);
  });
  await db.runAsync(`UPDATE manga SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, ...vals, id);
}

export async function getVolumes(db: SQLiteDatabase, mangaId: number): Promise<MangaVolume[]> {
  return db.getAllAsync<MangaVolume>('SELECT * FROM manga_volumes WHERE manga_id = ? ORDER BY number', mangaId);
}

export async function setVolume(db: SQLiteDatabase, mangaId: number, number: number, patch: { read?: boolean; owned?: boolean; rating?: number | null }): Promise<void> {
  await db.runAsync('INSERT OR IGNORE INTO manga_volumes (manga_id, number) VALUES (?, ?)', mangaId, number);
  if (patch.read !== undefined)
    await db.runAsync(
      'UPDATE manga_volumes SET read = ?, read_at = CASE WHEN ? = 1 THEN COALESCE(read_at, ?) ELSE NULL END WHERE manga_id = ? AND number = ?',
      patch.read ? 1 : 0,
      patch.read ? 1 : 0,
      today(),
      mangaId,
      number,
    );
  if (patch.owned !== undefined) await db.runAsync('UPDATE manga_volumes SET owned = ? WHERE manga_id = ? AND number = ?', patch.owned ? 1 : 0, mangaId, number);
  if (patch.rating !== undefined) await db.runAsync('UPDATE manga_volumes SET rating = ? WHERE manga_id = ? AND number = ?', patch.rating, mangaId, number);
}

/** Cambia il numero di volumi della serie: quelli oltre il nuovo totale spariscono, con i loro segni. */
export async function setVolumeTotal(db: SQLiteDatabase, mangaId: number, total: number): Promise<void> {
  const n = Math.max(0, total);
  await db.runAsync('DELETE FROM manga_volumes WHERE manga_id = ? AND number > ?', mangaId, n);
  await db.runAsync('UPDATE manga SET total_volumes = ? WHERE id = ?', n, mangaId);
}

/** Segna come letti i volumi da 1 a `upTo` (senza data se `date` è null) e come non letti i successivi. */
export async function setReadUpTo(db: SQLiteDatabase, mangaId: number, upTo: number, date: string | null = today()): Promise<void> {
  await db.withTransactionAsync(async () => {
    for (let n = 1; n <= upTo; n++) {
      await db.runAsync('INSERT OR IGNORE INTO manga_volumes (manga_id, number) VALUES (?, ?)', mangaId, n);
      await db.runAsync('UPDATE manga_volumes SET read = 1, read_at = COALESCE(read_at, ?) WHERE manga_id = ? AND number = ? AND read = 0', date, mangaId, n);
    }
    await db.runAsync('UPDATE manga_volumes SET read = 0, read_at = NULL WHERE manga_id = ? AND number > ?', mangaId, upTo);
  });
}

/* ------------------------------- note e liste ------------------------------ */

export async function listNotes(db: SQLiteDatabase, type: ItemType, id: number): Promise<Note[]> {
  return db.getAllAsync<Note>('SELECT * FROM notes WHERE item_type = ? AND item_id = ? ORDER BY created_at DESC', type, id);
}

export async function addNote(db: SQLiteDatabase, n: Omit<Note, 'id' | 'created_at'>): Promise<void> {
  await db.runAsync('INSERT INTO notes (item_type, item_id, kind, text, location, created_at) VALUES (?,?,?,?,?,?)', n.item_type, n.item_id, n.kind, n.text, n.location, now());
}

export async function deleteNote(db: SQLiteDatabase, id: number): Promise<void> {
  await db.runAsync('DELETE FROM notes WHERE id = ?', id);
}

export async function listLists(db: SQLiteDatabase, kind: List['kind']): Promise<List[]> {
  return db.getAllAsync<List>(`SELECT l.*, (SELECT COUNT(*) FROM list_items i WHERE i.list_id = l.id) count FROM lists l WHERE kind = ? ORDER BY created_at`, kind);
}

export async function getList(db: SQLiteDatabase, id: number): Promise<List | null> {
  return db.getFirstAsync<List>('SELECT * FROM lists WHERE id = ?', id);
}

export async function createList(db: SQLiteDatabase, name: string, kind: List['kind']): Promise<number> {
  const r = await db.runAsync('INSERT INTO lists (name, kind, created_at) VALUES (?, ?, ?)', name, kind, now());
  return r.lastInsertRowId;
}

export async function deleteList(db: SQLiteDatabase, id: number): Promise<void> {
  await db.runAsync('DELETE FROM list_items WHERE list_id = ?', id);
  await db.runAsync('DELETE FROM lists WHERE id = ?', id);
}

export async function listIdsContaining(db: SQLiteDatabase, type: ItemType, id: number): Promise<number[]> {
  const rows = await db.getAllAsync<{ list_id: number }>('SELECT list_id FROM list_items WHERE item_type = ? AND item_id = ?', type, id);
  return rows.map((r) => r.list_id);
}

export async function toggleListItem(db: SQLiteDatabase, listId: number, type: ItemType, id: number): Promise<void> {
  const r = await db.runAsync('DELETE FROM list_items WHERE list_id = ? AND item_type = ? AND item_id = ?', listId, type, id);
  if (r.changes === 0) {
    const pos = await db.getFirstAsync<{ p: number }>('SELECT COALESCE(MAX(position), 0) + 1 p FROM list_items WHERE list_id = ?', listId);
    await db.runAsync('INSERT INTO list_items (list_id, item_type, item_id, position) VALUES (?,?,?,?)', listId, type, id, pos?.p ?? 1);
  }
}

export async function listItems(db: SQLiteDatabase, list: List): Promise<(Book | MangaWithProgress)[]> {
  if (list.kind === 'books') {
    const rows = await db.getAllAsync<Row>(
      'SELECT b.* FROM list_items i JOIN books b ON b.id = i.item_id WHERE i.list_id = ? AND i.item_type = ? ORDER BY i.position',
      list.id,
      'book',
    );
    return rows.map(toBook);
  }
  const rows = await db.getAllAsync<Row>(
    `SELECT m.* FROM (${MANGA_PROGRESS}) m JOIN list_items i ON m.id = i.item_id WHERE i.list_id = ? AND i.item_type = 'manga' ORDER BY i.position`,
    list.id,
  );
  return rows.map((r) => ({ ...toManga(r), read_count: Number(r.read_count), owned_count: Number(r.owned_count), last_read: Number(r.last_read) }));
}

/* -------------------------------- archivio -------------------------------- */

export type ArchiveEntry = {
  type: ItemType;
  id: number;
  title: string;
  cover_url: string | null;
  date: string;
  rating: number | null;
  volume?: number;
  pages?: number | null;
  /** Per le serie: manga o fumetto. */
  kind?: SeriesKind;
};

export async function archive(db: SQLiteDatabase, year: number | null): Promise<ArchiveEntry[]> {
  const like = year ? `${year}-%` : '%';
  const books = await db.getAllAsync<Row>(`SELECT id, title, cover_url, finished_at date, rating, pages FROM books WHERE status = 'read' AND finished_at LIKE ?`, like);
  const vols = await db.getAllAsync<Row>(
    `SELECT m.id, m.kind, m.title, m.cover_url, v.read_at date, COALESCE(v.rating, m.rating) rating, v.number volume
     FROM manga_volumes v JOIN manga m ON m.id = v.manga_id WHERE v.read = 1 AND v.read_at LIKE ?`,
    like,
  );
  return [
    ...books.map((r) => ({
      type: 'book' as const,
      id: Number(r.id),
      title: String(r.title),
      cover_url: (r.cover_url as string) ?? null,
      date: String(r.date),
      rating: (r.rating as number) ?? null,
      pages: (r.pages as number) ?? null,
    })),
    ...vols.map((r) => ({
      type: 'manga' as const,
      id: Number(r.id),
      title: String(r.title),
      cover_url: (r.cover_url as string) ?? null,
      date: String(r.date),
      rating: (r.rating as number) ?? null,
      volume: Number(r.volume),
      kind: (r.kind as SeriesKind) ?? 'manga',
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));
}

export async function archiveYears(db: SQLiteDatabase): Promise<number[]> {
  const rows = await db.getAllAsync<{ y: string }>(
    `SELECT DISTINCT substr(finished_at, 1, 4) y FROM books WHERE status = 'read' AND finished_at IS NOT NULL
     UNION SELECT DISTINCT substr(read_at, 1, 4) y FROM manga_volumes WHERE read = 1 AND read_at IS NOT NULL ORDER BY y DESC`,
  );
  return rows.map((r) => Number(r.y)).filter(Boolean);
}

/* ---------------------------------- import --------------------------------- */

export async function importBooks(db: SQLiteDatabase, books: ImportedBook[]): Promise<{ added: number; skipped: number; ids: number[] }> {
  let added = 0,
    skipped = 0;
  const ids: number[] = [];
  const listCache = new Map<string, number>();
  await db.withTransactionAsync(async () => {
    for (const b of books) {
      const exists = await db.getFirstAsync<{ id: number }>('SELECT id FROM books WHERE goodreads_id = ? OR (isbn13 IS NOT NULL AND isbn13 = ?)', b.goodreadsId, b.isbn13);
      if (exists) {
        skipped++;
        continue;
      }
      const id = await insertBook(db, {
        title: b.title,
        series: b.series,
        authors: b.authors,
        contributors: b.contributors,
        year: b.year,
        original_year: b.originalYear,
        publisher: b.publisher,
        pages: b.pages,
        isbn: b.isbn,
        isbn13: b.isbn13,
        goodreads_id: b.goodreadsId,
        status: b.status,
        rating: b.rating,
        review: b.review,
        owned: b.owned ? 1 : 0,
        finished_at: b.status === 'read' ? b.dateRead : null,
        read_count: b.readCount,
        current_page: b.status === 'read' ? b.pages : null,
        cover_url: b.isbn13 || b.isbn ? `https://covers.openlibrary.org/b/isbn/${b.isbn13 ?? b.isbn}-L.jpg?default=false` : null,
      });
      if (b.dateAdded) await db.runAsync('UPDATE books SET added_at = ? WHERE id = ?', `${b.dateAdded}T12:00:00.000Z`, id);
      if (b.privateNotes) await addNote(db, { item_type: 'book', item_id: id, kind: 'note', text: b.privateNotes, location: null });
      for (const shelf of b.shelves) {
        let listId = listCache.get(shelf);
        if (!listId) {
          const ex = await db.getFirstAsync<{ id: number }>("SELECT id FROM lists WHERE name = ? AND kind = 'books'", shelf);
          listId = ex?.id ?? (await createList(db, shelf, 'books'));
          listCache.set(shelf, listId);
        }
        await toggleListItem(db, listId, 'book', id);
      }
      ids.push(id);
      added++;
    }
  });
  return { added, skipped, ids };
}

export async function importManga(db: SQLiteDatabase, list: ImportedManga[]): Promise<{ added: number; skipped: number; ids: number[] }> {
  let added = 0,
    skipped = 0;
  const ids: number[] = [];
  await db.withTransactionAsync(async () => {
    for (const m of list) {
      if (await getMangaByMalId(db, m.malId)) {
        skipped++;
        continue;
      }
      const id = await insertManga(db, {
        mal_id: m.malId,
        title: m.title,
        total_volumes: m.totalVolumes,
        total_chapters: m.totalChapters,
        status: m.status,
        rating: m.rating,
      });
      // MAL conosce solo "volumi letti": li segna come letti, con la data di fine se la serie è completata.
      const date = m.status === 'completed' ? m.finishDate : null;
      for (let n = 1; n <= m.readVolumes; n++) {
        await db.runAsync('INSERT INTO manga_volumes (manga_id, number, read, read_at) VALUES (?, ?, 1, ?)', id, n, n === m.readVolumes ? date : null);
      }
      if (m.comments) await addNote(db, { item_type: 'manga', item_id: id, kind: 'note', text: m.comments, location: null });
      ids.push(id);
      added++;
    }
  });
  return { added, skipped, ids };
}

/* ---------------------------------- backup --------------------------------- */

export type Backup = {
  app: 'letture';
  version: 1;
  exported_at: string;
  tables: Record<string, Row[]>;
  /** Copertine scelte a mano: nome file → JPEG in base64. */
  covers?: Record<string, string>;
};

export async function exportBackup(db: SQLiteDatabase): Promise<Backup> {
  const tables: Record<string, Row[]> = {};
  for (const t of TABLES) tables[t] = await db.getAllAsync<Row>(`SELECT * FROM ${t}`);
  return { app: 'letture', version: 1, exported_at: now(), tables };
}

export function isBackup(v: unknown): v is Backup {
  return !!v && typeof v === 'object' && (v as Backup).app === 'letture' && typeof (v as Backup).tables === 'object';
}

export async function restoreBackup(db: SQLiteDatabase, backup: Backup): Promise<void> {
  await db.withTransactionAsync(async () => {
    for (const t of [...TABLES].reverse()) await db.runAsync(`DELETE FROM ${t}`);
    for (const t of TABLES) {
      const info = await db.getAllAsync<{ name: string }>(`PRAGMA table_info(${t})`);
      const allowed = new Set(info.map((c) => c.name));
      for (const row of backup.tables[t] ?? []) {
        const cols = Object.keys(row).filter((c) => allowed.has(c));
        if (cols.length === 0) continue;
        await db.runAsync(`INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, ...cols.map((c) => row[c] as string | number | null));
      }
    }
  });
}
