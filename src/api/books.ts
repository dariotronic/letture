import type { NewBook } from '@/db/repo';
import type { Lang } from '@/i18n/strings';

import { getJson, rateLimited } from './http';
import { authorMatches, mainTitle, norm, titleMatches } from './match';
import { searchSbn, searchSbnIsbn, toIsbn13 } from './sbn';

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

export async function searchOpenLibrary(q: string, lang?: Lang): Promise<BookResult[]> {
  const fields = 'key,title,author_name,first_publish_year,isbn,cover_i,number_of_pages_median,publisher,language';
  const r = await getJson<{ docs: OLDoc[] }>(
    `https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&fields=${fields}&limit=20${lang === 'it' ? '&lang=it' : ''}`,
  );
  return r.docs.map(fromOpenLibrary);
}

async function exists(url: string): Promise<boolean> {
  try {
    const r = await fetch(url, { method: 'HEAD' });
    return r.ok;
  } catch {
    return false;
  }
}

export type AppleBook = {
  trackName?: string;
  artistName?: string;
  artworkUrl100?: string;
  trackId?: number;
  description?: string;
  releaseDate?: string;
  genreIds?: string[];
};

const apple = rateLimited(3100); // Apple tollera circa 20 richieste al minuto: questa coda è per i lavori lunghi
const appleNow = rateLimited(1000); // e questa per le ricerche dell'utente, che non devono aspettare quei lavori

/** Copertina in alta risoluzione: l'URL di Apple accetta qualsiasi dimensione. */
export const bigArtwork = (u: string) => u.replace(/\/\d+x\d+bb\./, '/600x600bb.');

async function appleSearch(url: string, interactive = false): Promise<AppleBook[]> {
  const r = await (interactive ? appleNow : apple)(() => getJson<{ results?: AppleBook[] }>(url));
  return r.results ?? [];
}

/** Genere Apple Books "Fumetti e graphic novel" (manga compresi). */
export const APPLE_COMICS = '9026';
export const isAppleComic = (r: AppleBook) => !!r.genreIds?.includes(APPLE_COMICS);

/** Ricerca libera su Apple Books, nel negozio della lingua dell'app. */
export function appleEbooks(q: string, lang: Lang, limit = 25): Promise<AppleBook[]> {
  return appleSearch(`https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=ebook&limit=${limit}&country=${lang === 'it' ? 'it' : 'us'}`, true);
}

export const plainText = (html: string | undefined | null) =>
  html
    ? html
        .replace(/<br\s*\/?>|<\/p>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&rsquo;/g, "'")
        .replace(/\n{3,}/g, '\n\n')
        .trim() || null
    : null;

/** "Garth Ennis & Darick Robertson" → ["Garth Ennis", "Darick Robertson"]. */
export const splitAuthors = (s: string | undefined) =>
  (s ?? '')
    .split(/\s*&\s*|,\s*/)
    .map((x) => x.trim())
    .filter(Boolean);

function fromApple(r: AppleBook): BookResult {
  const year = parseInt((r.releaseDate ?? '').slice(0, 4), 10);
  return {
    key: `ap:${r.trackId}`,
    title: r.trackName ?? '',
    series: null,
    authors: splitAuthors(r.artistName),
    year: Number.isFinite(year) ? year : null,
    description: plainText(r.description),
    cover_url: r.artworkUrl100 ? bigArtwork(r.artworkUrl100) : null,
    source: 'apple',
    source_id: String(r.trackId ?? ''),
  };
}

/** Quanto un titolo corrisponde alla ricerca: uguale, inizia così, contiene tutte le parole. */
export function titleScore(q: string, title: string): number {
  const a = mainTitle(q);
  const b = mainTitle(title);
  if (!a || !b) return 0;
  if (a === b) return 100;
  if (b.startsWith(`${a} `)) return 70 - Math.min(25, (b.length - a.length) / 2);
  const words = a.split(' ');
  if (words.every((w) => ` ${b} `.includes(` ${w} `))) return 45 - Math.min(20, (b.length - a.length) / 3);
  return 0;
}

const dedupKey = (b: BookResult) => `${mainTitle(b.title)}|${norm(b.authors?.[0] ?? '').split(' ').pop() ?? ''}`;

/** Dati che una fonte può completare quando lo stesso libro arriva da un'altra. */
const FILLABLE = ['cover_url', 'description', 'publisher', 'year', 'pages', 'isbn', 'isbn13', 'language'] as const;

/**
 * Unisce i risultati di Open Library, del catalogo SBN e di Apple Books e li ordina con lo stesso
 * criterio, così l'ordine non dipende da quale fonte risponde: corrispondenza del titolo, autore
 * nominato nella ricerca, posizione nella fonte, presenza in più fonti, lingua e copertina.
 */
export function mergeBookResults(q: string, ol: BookResult[], ap: BookResult[], lang: Lang, sbn: BookResult[] = []): BookResult[] {
  const nq = ` ${norm(q)} `;
  const merged = new Map<string, { b: BookResult; rank: number; both: boolean }>();
  const add = (list: BookResult[]) =>
    list.forEach((b, i) => {
      if (!b.title) return;
      const k = dedupKey(b);
      const prev = merged.get(k);
      if (!prev) {
        merged.set(k, { b, rank: i, both: false });
        return;
      }
      // Open Library ha ISBN, pagine ed editore; SBN l'edizione italiana; Apple la copertina e la trama.
      const filled: BookResult = { ...prev.b };
      for (const f of FILLABLE) if (filled[f] == null && b[f] != null) (filled as Record<string, unknown>)[f] = b[f];
      // Apple cerca nel negozio della lingua dell'app: la sua copertina è quella dell'edizione giusta,
      // mentre quella dell'opera su Open Library è spesso di un'edizione straniera.
      if (b.source === 'apple' && b.cover_url) filled.cover_url = b.cover_url;
      prev.b = filled;
      prev.rank = Math.min(prev.rank, i);
      prev.both = true;
    });
  // SBN per primo: è l'edizione italiana, quindi editore, anno e ISBN giusti; le altre fonti
  // aggiungono copertina, pagine e trama.
  add(sbn);
  add(ol);
  add(ap);
  const score = ({ b, rank, both }: { b: BookResult; rank: number; both: boolean }) => {
    // "eco nome della rosa": il cognome dell'autore conta a parte, il resto si confronta col titolo.
    const surnames = (b.authors ?? []).map((a) => norm(a).split(' ').pop() ?? '').filter((s) => s.length > 2);
    const named = surnames.filter((s) => nq.includes(` ${s} `));
    const titlePart = named.reduce((acc, s) => acc.replace(` ${s} `, ' '), nq).trim();
    // Su Apple si cerca nel negozio italiano e SBN è il catalogo italiano: sono edizioni italiane.
    const italian = lang === 'it' && (b.language === 'ita' || b.source === 'apple' || b.source === 'sbn');
    return (
      Math.max(titleScore(q, b.title), named.length && titlePart ? titleScore(titlePart, b.title) : 0) +
      (named.length ? 30 : 0) +
      Math.max(0, 20 - rank * 1.5) +
      (both ? 10 : 0) +
      (italian ? 6 : 0) +
      (b.cover_url ? 10 : 0) -
      (b.authors?.length ? 0 : 15) -
      // Riassunti e guide allo studio non sono il libro cercato.
      (/analisi del libro|riassunto|summary|study guide|guida alla lettura/i.test(b.title) ? 30 : 0)
    );
  };
  return [...merged.values()]
    .map((e) => ({ b: e.b, s: score(e) }))
    .sort((x, y) => y.s - x.s)
    .map((x) => x.b);
}

/**
 * Ricerca dei libri: Open Library, Apple Books e, in italiano, il catalogo SBN delle biblioteche
 * (tutti senza chiave). Hanno limiti per singolo telefono e non una quota giornaliera condivisa,
 * quindi i risultati restano costanti. Apple conosce solo i libri che esistono anche come ebook:
 * SBN copre i libri italiani solo su carta. I fumetti restano fuori: hanno la loro sezione.
 * Per un ISBN si prova anche Google Books, per i codici che le altre fonti non conoscono.
 */
export async function searchBooks(q: string, lang: Lang = 'it'): Promise<BookResult[]> {
  if (isIsbn(q)) {
    const isbn = q.replace(/[-\s]/g, '');
    const [ol, ap, sbn] = await Promise.all([
      searchOpenLibrary(`isbn:${isbn}`).catch(() => [] as BookResult[]),
      appleSearch(`https://itunes.apple.com/lookup?isbn=${isbn}&country=${lang === 'it' ? 'it' : 'us'}`, true).catch(() => [] as AppleBook[]),
      // Il catalogo SBN ha solo edizioni italiane: per un ISBN si interroga comunque, costa poco.
      searchSbnIsbn(isbn).catch(() => [] as BookResult[]),
    ]);
    // Un ISBN è un'edizione sola: le schede delle varie fonti diventano un unico risultato, con i dati
    // dell'edizione (SBN prima, poi Open Library e Apple) e il codice scansionato, non quello di un'altra
    // edizione della stessa opera che Open Library mette per primo.
    const all = [...sbn.slice(0, 1), ...ol.slice(0, 1), ...ap.slice(0, 1).map(fromApple)].filter((b) => b.title);
    if (all.length) {
      // La copertina di Open Library per l'opera può essere di un'edizione straniera: si usa quella
      // di questo ISBN, o quella di Apple; se non c'è, la cerca l'arricchimento dopo l'aggiunta.
      const olIsbnCover = `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg`;
      const appleCover = ap[0]?.artworkUrl100 ? bigArtwork(ap[0].artworkUrl100) : null;
      const cover = appleCover ?? ((await exists(`${olIsbnCover}?default=false`)) ? olIsbnCover : null);
      const one: BookResult = { ...all[0], cover_url: cover };
      for (const b of all.slice(1)) {
        for (const f of FILLABLE) if (f !== 'cover_url' && one[f] == null && b[f] != null) (one as Record<string, unknown>)[f] = b[f];
        if (!one.authors?.length) one.authors = b.authors;
      }
      return [{ ...one, isbn: isbn.length === 10 ? isbn : null, isbn13: isbn.length === 13 ? isbn : toIsbn13(isbn) }];
    }
    return searchGoogleBooks(isbn).catch(() => []);
  }
  const [ol, ap, sbn] = await Promise.all([
    searchOpenLibrary(q, lang).catch(() => null),
    appleEbooks(q, lang).catch(() => null),
    lang === 'it' ? searchSbn(q).catch(() => null) : Promise.resolve([] as BookResult[]),
  ]);
  if (!ol && !ap && !sbn) throw new Error('offline');
  return mergeBookResults(q, ol ?? [], (ap ?? []).filter((r) => !isAppleComic(r)).map(fromApple), lang, sbn ?? []);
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
  // Ultima risorsa: il catalogo SBN ha le edizioni italiane, ma non le copertine.
  const s = (await searchSbnIsbn(isbn).catch(() => []))[0];
  if (s) return { title: s.title, authors: s.authors ?? [], cover: null };
  return null;
}
