import { csvToObjects } from './csv';

export type BookStatus = 'reading' | 'to_read' | 'read' | 'abandoned';

export type ImportedBook = {
  goodreadsId: string;
  title: string;
  series: string | null;
  authors: string[];
  contributors: string[];
  isbn: string | null;
  isbn13: string | null;
  /** Voto su 10 (Goodreads usa 1–5, moltiplicato per 2), null se non votato. */
  rating: number | null;
  publisher: string | null;
  binding: string | null;
  pages: number | null;
  year: number | null;
  originalYear: number | null;
  status: BookStatus;
  dateRead: string | null;
  dateAdded: string | null;
  shelves: string[];
  review: string | null;
  privateNotes: string | null;
  readCount: number;
  owned: boolean;
};

/** Goodreads esporta gli ISBN come ="9788834707364": toglie il wrapper. */
export function cleanIsbn(v: string | undefined): string | null {
  if (!v) return null;
  const s = v.replace(/^="?/, '').replace(/"?$/, '').replace(/[^0-9Xx]/g, '');
  return s.length >= 10 ? s.toUpperCase() : null;
}

/** "2026/02/27" → "2026-02-27". */
export function goodreadsDate(v: string | undefined): string | null {
  if (!v) return null;
  const m = v.trim().match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (!m) return null;
  return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
}

const int = (v: string | undefined) => {
  const n = parseInt((v ?? '').trim(), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
};

const text = (v: string | undefined) => {
  const s = (v ?? '').trim();
  return s === '' ? null : s;
};

/** "Bay City (Takeshi Kovacs, #1)" → titolo "Bay City", serie "Takeshi Kovacs, #1". */
export function splitSeries(raw: string): { title: string; series: string | null } {
  const title = raw.replace(/\s*\((Italian|English) Edition\)\s*$/i, '');
  const m = title.match(/^(.*?)\s*\(([^()]*#\s*[\d.\-–]+[^()]*)\)\s*$/);
  if (!m) return { title: title.trim(), series: null };
  return { title: m[1].trim(), series: m[2].trim() };
}

const STATUS: Record<string, BookStatus> = {
  read: 'read',
  'currently-reading': 'reading',
  'to-read': 'to_read',
  abandoned: 'abandoned',
  'did-not-finish': 'abandoned',
  dnf: 'abandoned',
};

const SYSTEM_SHELVES = new Set(['read', 'currently-reading', 'to-read']);

export function parseGoodreadsCsv(csv: string): ImportedBook[] {
  return csvToObjects(csv)
    .filter((r) => text(r['Title']))
    .map((r) => {
      const { title, series } = splitSeries(r['Title']);
      const exclusive = (r['Exclusive Shelf'] ?? '').trim();
      const rating = parseFloat(r['My Rating'] ?? '0');
      const shelves = (r['Bookshelves'] ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s && !SYSTEM_SHELVES.has(s) && s !== exclusive);
      const author = text(r['Author']);
      return {
        goodreadsId: (r['Book Id'] ?? '').trim(),
        title,
        series,
        authors: author ? [author] : [],
        contributors: (r['Additional Authors'] ?? '').split(',').map((s) => s.trim()).filter(Boolean),
        isbn: cleanIsbn(r['ISBN']),
        isbn13: cleanIsbn(r['ISBN13']),
        rating: rating > 0 ? Math.min(10, rating * 2) : null,
        publisher: text(r['Publisher']),
        binding: text(r['Binding']),
        pages: int(r['Number of Pages']),
        year: int(r['Year Published']),
        originalYear: int(r['Original Publication Year']),
        status: STATUS[exclusive] ?? 'to_read',
        dateRead: goodreadsDate(r['Date Read']),
        dateAdded: goodreadsDate(r['Date Added']),
        shelves,
        review: text(r['My Review']),
        privateNotes: text(r['Private Notes']),
        readCount: int(r['Read Count']) ?? 0,
        owned: (int(r['Owned Copies']) ?? 0) > 0,
      };
    });
}
