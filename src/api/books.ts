import type { NewBook } from '@/db/repo';

import { getJson } from './http';

export type BookResult = NewBook & { key: string };

type GVolume = {
  id: string;
  volumeInfo: {
    title?: string;
    subtitle?: string;
    authors?: string[];
    publisher?: string;
    publishedDate?: string;
    description?: string;
    pageCount?: number;
    language?: string;
    industryIdentifiers?: { type: string; identifier: string }[];
    imageLinks?: { thumbnail?: string; smallThumbnail?: string };
  };
};

const https = (u?: string) => (u ? u.replace(/^http:/, 'https:').replace('&edge=curl', '') : null);

function fromGoogle(v: GVolume): BookResult {
  const i = v.volumeInfo;
  const ids = i.industryIdentifiers ?? [];
  const year = parseInt((i.publishedDate ?? '').slice(0, 4), 10);
  return {
    key: `g:${v.id}`,
    title: i.title ?? '',
    series: null,
    authors: i.authors ?? [],
    publisher: i.publisher ?? null,
    year: Number.isFinite(year) ? year : null,
    description: i.description ?? null,
    pages: i.pageCount ?? null,
    language: i.language ?? null,
    isbn: ids.find((x) => x.type === 'ISBN_10')?.identifier ?? null,
    isbn13: ids.find((x) => x.type === 'ISBN_13')?.identifier ?? null,
    cover_url: https(i.imageLinks?.thumbnail ?? i.imageLinks?.smallThumbnail),
    source: 'google',
    source_id: v.id,
  };
}

type OLDoc = {
  key: string;
  title: string;
  author_name?: string[];
  first_publish_year?: number;
  isbn?: string[];
  cover_i?: number;
  number_of_pages_median?: number;
  publisher?: string[];
  language?: string[];
};

function fromOpenLibrary(d: OLDoc): BookResult {
  const isbn13 = d.isbn?.find((x) => x.length === 13) ?? null;
  return {
    key: `ol:${d.key}`,
    title: d.title,
    series: null,
    authors: d.author_name ?? [],
    year: d.first_publish_year ?? null,
    pages: d.number_of_pages_median ?? null,
    publisher: d.publisher?.[0] ?? null,
    isbn13,
    isbn: d.isbn?.find((x) => x.length === 10) ?? null,
    language: d.language?.[0] ?? null,
    cover_url: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-L.jpg` : null,
    source: 'openlibrary',
    source_id: d.key,
  };
}

export async function searchGoogleBooks(q: string, lang?: string): Promise<BookResult[]> {
  const isbn = q.replace(/[-\s]/g, '');
  const query = /^\d{9}[\dXx]$|^\d{13}$/.test(isbn) ? `isbn:${isbn}` : q;
  const key = process.env.EXPO_PUBLIC_GOOGLE_BOOKS_KEY;
  const url =
    `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&maxResults=20&printType=books` +
    (lang ? `&langRestrict=${lang}` : '') +
    (key ? `&key=${key}` : '');
  const r = await getJson<{ items?: GVolume[] }>(url);
  return (r.items ?? []).map(fromGoogle).filter((b) => b.title);
}

export async function searchOpenLibrary(q: string): Promise<BookResult[]> {
  const fields = 'key,title,author_name,first_publish_year,isbn,cover_i,number_of_pages_median,publisher,language';
  const r = await getJson<{ docs: OLDoc[] }>(
    `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&fields=${fields}&limit=20`,
  );
  return r.docs.map(fromOpenLibrary);
}

/** Cerca su Google Books e, se trova poco, completa con Open Library. */
export async function searchBooks(q: string): Promise<BookResult[]> {
  const g = await searchGoogleBooks(q).catch(() => [] as BookResult[]);
  if (g.length >= 8) return g;
  const ol = await searchOpenLibrary(q).catch(() => [] as BookResult[]);
  const seen = new Set(g.map((b) => b.isbn13).filter(Boolean));
  return [...g, ...ol.filter((b) => !b.isbn13 || !seen.has(b.isbn13))];
}

async function exists(url: string): Promise<boolean> {
  try {
    const r = await fetch(url, { method: 'HEAD' });
    return r.ok;
  } catch {
    return false;
  }
}

/** Dati mancanti (copertina, trama, lingua) per un libro importato. */
export async function enrichBook(b: {
  title: string;
  authors: string[];
  isbn: string | null;
  isbn13: string | null;
}): Promise<Partial<NewBook>> {
  const isbn = b.isbn13 ?? b.isbn;
  let match: BookResult | undefined;
  if (isbn) match = (await searchGoogleBooks(isbn).catch(() => []))[0];
  if (!match) match = (await searchGoogleBooks(`intitle:${b.title} ${b.authors[0] ? `inauthor:${b.authors[0]}` : ''}`).catch(() => []))[0];
  const out: Partial<NewBook> = {};
  const olCover = isbn ? `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false` : null;
  if (olCover && (await exists(olCover))) out.cover_url = olCover.replace('?default=false', '');
  else if (match?.cover_url) out.cover_url = match.cover_url;
  else if (!isbn) {
    const ol = (await searchOpenLibrary(`${b.title} ${b.authors[0] ?? ''}`).catch(() => []))[0];
    if (ol?.cover_url) out.cover_url = ol.cover_url;
  } else out.cover_url = null;
  if (match?.description) out.description = match.description;
  if (match?.language) out.language = match.language;
  if (match?.pages) out.pages = match.pages;
  return out;
}
