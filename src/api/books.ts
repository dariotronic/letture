import type { NewBook } from '@/db/repo';

import { getJson, rateLimited } from './http';
import { authorMatches, titleMatches } from './match';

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

// Chiave Google Books facoltativa, messa nel build dal segreto GOOGLE_BOOKS_KEY.
const googleBooksKey = () => process.env.EXPO_PUBLIC_GOOGLE_BOOKS_KEY || null;

export const isIsbn = (q: string) => /^(97[89])?\d{9}[\dXx]$/.test(q.replace(/[-\s]/g, ''));

export async function searchGoogleBooks(q: string, lang?: string): Promise<BookResult[]> {
  const query = isIsbn(q) ? `isbn:${q.replace(/[-\s]/g, '')}` : q;
  const key = googleBooksKey();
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

type AppleBook = { trackName?: string; artistName?: string; artworkUrl100?: string; trackId?: number };

const apple = rateLimited(3100); // Apple tollera circa 20 richieste al minuto

/** Copertina in alta risoluzione: l'URL di Apple accetta qualsiasi dimensione. */
const bigArtwork = (u: string) => u.replace(/\/\d+x\d+bb\./, '/600x600bb.');

async function appleSearch(url: string): Promise<AppleBook[]> {
  const r = await apple(() => getJson<{ results?: AppleBook[] }>(url));
  return r.results ?? [];
}

/** Copertina da Apple Books: prima per ISBN, poi per titolo e autore. Nessuna chiave richiesta. */
export async function appleCover(b: { title: string; authors: string[]; isbn: string | null }): Promise<string | null> {
  if (b.isbn) {
    const byIsbn = await appleSearch(`https://itunes.apple.com/lookup?isbn=${b.isbn}&country=it`).catch(() => []);
    const hit = byIsbn.find((r) => r.artworkUrl100);
    if (hit?.artworkUrl100) return bigArtwork(hit.artworkUrl100);
  }
  const term = encodeURIComponent(`${mainTitleForQuery(b.title)} ${b.authors[0] ?? ''}`.trim());
  for (const country of ['it', 'us']) {
    const rs = await appleSearch(`https://itunes.apple.com/search?term=${term}&entity=ebook&country=${country}&limit=10`).catch(() => []);
    const hit = rs.find((r) => r.artworkUrl100 && r.trackName && titleMatches(b.title, r.trackName) && authorMatches(b.authors, r.artistName ?? ''));
    if (hit?.artworkUrl100) return bigArtwork(hit.artworkUrl100);
  }
  return null;
}

const mainTitleForQuery = (t: string) => (t.split(/[:(\[]/)[0] ?? t).trim();

type BookRef = { title: string; authors: string[]; isbn: string | null; isbn13: string | null };

async function googleMatch(b: BookRef): Promise<BookResult | undefined> {
  const isbn = b.isbn13 ?? b.isbn;
  let match: BookResult | undefined;
  if (isbn) match = (await searchGoogleBooks(isbn).catch(() => []))[0];
  if (!match) {
    const rs = await searchGoogleBooks(`intitle:${mainTitleForQuery(b.title)}${b.authors[0] ? ` inauthor:${b.authors[0]}` : ''}`).catch(() => []);
    match = rs.find((r) => titleMatches(b.title, r.title));
  }
  return match;
}

async function coverChain(b: BookRef, match: BookResult | undefined): Promise<string | null> {
  const isbn = b.isbn13 ?? b.isbn;
  const olIsbn = isbn ? `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false` : null;
  if (olIsbn && (await exists(olIsbn))) return olIsbn.replace('?default=false', '');
  if (match?.cover_url) return match.cover_url;
  const fromApple = await appleCover({ title: b.title, authors: b.authors, isbn });
  if (fromApple) return fromApple;
  const ol = await searchOpenLibrary(`${mainTitleForQuery(b.title)} ${b.authors[0] ?? ''}`).catch(() => []);
  return ol.find((r) => r.cover_url && titleMatches(b.title, r.title))?.cover_url ?? null;
}

/** Solo la copertina, dalla prima fonte che ce l'ha. */
export async function findCover(b: BookRef): Promise<string | null> {
  return coverChain(b, await googleMatch(b));
}

/** Dati mancanti (copertina, trama, lingua) per un libro importato. */
export async function enrichBook(b: BookRef): Promise<Partial<NewBook>> {
  const match = await googleMatch(b);
  const out: Partial<NewBook> = {};
  if (match?.description) out.description = match.description;
  if (match?.language) out.language = match.language;
  if (match?.pages) out.pages = match.pages;
  out.cover_url = await coverChain(b, match);
  return out;
}

export type CoverOption = { url: string; label: string };

/** Copertine alternative da tutte le fonti, per farne scegliere una a mano (edizioni diverse incluse). */
export async function coverOptions(b: BookRef): Promise<CoverOption[]> {
  const isbn = b.isbn13 ?? b.isbn;
  const q = `${mainTitleForQuery(b.title)} ${b.authors[0] ?? ''}`.trim();
  const out: CoverOption[] = [];
  const add = (url: string | null | undefined, label: string) => {
    if (url && !out.some((o) => o.url === url)) out.push({ url, label });
  };
  const [olIsbnOk, google, appleRs, ol] = await Promise.all([
    isbn ? exists(`https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`) : Promise.resolve(false),
    searchGoogleBooks(q).catch(() => [] as BookResult[]),
    appleSearch(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=ebook&country=it&limit=12`).catch(() => [] as AppleBook[]),
    searchOpenLibrary(q).catch(() => [] as BookResult[]),
  ]);
  if (olIsbnOk) add(`https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg`, 'Open Library · ISBN');
  for (const r of appleRs) if (r.artworkUrl100 && authorMatches(b.authors, r.artistName ?? '')) add(bigArtwork(r.artworkUrl100), `Apple Books · ${r.trackName ?? ''}`);
  for (const r of google) if (authorMatches(b.authors, (r.authors ?? []).join(' '))) add(r.cover_url, `Google · ${[r.publisher, r.year].filter(Boolean).join(' ')}`);
  for (const r of ol) if (authorMatches(b.authors, (r.authors ?? []).join(' '))) add(r.cover_url, `Open Library · ${[r.publisher, r.year].filter(Boolean).join(' ')}`);
  return out.slice(0, 24);
}

/** Titolo (e copertina) di un'edizione a partire dall'ISBN, da qualunque fonte lo conosca. */
export async function lookupIsbn(raw: string): Promise<{ title: string; authors: string[]; cover: string | null } | null> {
  const isbn = raw.replace(/[-\s]/g, '');
  type OLEdition = { title?: string; subtitle?: string; notes?: string | { value: string } };
  const ed = await getJson<OLEdition>(`https://openlibrary.org/isbn/${isbn}.json`).catch(() => null);
  const olCover = `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg`;
  if (ed?.title) {
    const hasCover = await exists(`${olCover}?default=false`);
    return { title: ed.title, authors: [], cover: hasCover ? olCover : null };
  }
  const g = (await searchGoogleBooks(isbn).catch(() => []))[0];
  if (g) return { title: g.title, authors: g.authors ?? [], cover: g.cover_url ?? null };
  const ol = (await searchOpenLibrary(`isbn:${isbn}`).catch(() => []))[0];
  if (ol) return { title: ol.title, authors: ol.authors ?? [], cover: ol.cover_url ?? null };
  const ap = (await appleSearch(`https://itunes.apple.com/lookup?isbn=${isbn}&country=it`).catch(() => []))[0];
  if (ap?.trackName) return { title: ap.trackName, authors: ap.artistName ? [ap.artistName] : [], cover: ap.artworkUrl100 ? bigArtwork(ap.artworkUrl100) : null };
  return null;
}
