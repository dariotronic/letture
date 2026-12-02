import type { NewManga } from '@/db/repo';
import type { Lang } from '@/i18n/strings';

import { appleEbooks, bigArtwork, isAppleComic, plainText, splitAuthors, titleScore, type AppleBook } from './books';
import { getJson, HttpError } from './http';
import { mainTitle, norm, splitVolume, volumeTotal } from './match';

/**
 * Fumetti e graphic novel.
 * Fonte principale: Apple Books, categoria "Fumetti e graphic novel" (senza chiave, risultati
 * ordinati, edizioni italiane e copertine). I volumi trovati si raggruppano per serie
 * ("Corto Maltese - 4. Tango" → serie "Corto Maltese", volume 4); un titolo senza numero
 * è una graphic novel, cioè una serie di un solo volume.
 * Riserva: il Grand Comics Database (comics.org), archivio aperto che copre anche Bonelli e
 * le serie storiche. Senza account concede 30 richieste all'ora: si usa solo quando Apple
 * trova poco, una richiesta per ricerca, e i dettagli (copertina, autori) solo a richiesta.
 */

export type ComicVolume = { n: number | null; title: string; cover: string | null };

export type ComicResult = NewManga & {
  kind: 'comic';
  key: string;
  source: 'apple' | 'gcd';
  /** Volumi trovati (Apple). */
  volumes: ComicVolume[];
  /** GCD: lingua, formato dell'edizione e indirizzo del primo numero, da cui copertina e autori. */
  language?: string | null;
  format?: string | null;
  firstIssue?: string | null;
};

/* --------------------------------- Apple --------------------------------- */

const yearOf = (d: string | undefined) => {
  const n = parseInt((d ?? '').slice(0, 4), 10);
  return Number.isFinite(n) ? n : null;
};

/** Raggruppa i volumi per serie, nell'ordine in cui Apple li ha trovati. */
export function groupComics(rs: AppleBook[]): ComicResult[] {
  const groups = new Map<string, ComicResult>();
  for (const r of rs) {
    if (!r.trackName) continue;
    const { series, volume } = splitVolume(r.trackName);
    const authors = splitAuthors(r.artistName);
    const key = mainTitle(volume ? series : r.trackName);
    const cover = r.artworkUrl100 ? bigArtwork(r.artworkUrl100) : null;
    const g = groups.get(key);
    const vol = { n: volume, title: r.trackName, cover };
    if (!g) {
      groups.set(key, {
        kind: 'comic',
        key: `ap:${key}`,
        source: 'apple',
        title: volume ? series : r.trackName,
        authors,
        cover_url: cover,
        synopsis: plainText(r.description),
        year_start: yearOf(r.releaseDate),
        total_volumes: volumeTotal(r.trackName) ?? volume ?? 1,
        volumes: [vol],
      });
      continue;
    }
    // Lo stesso volume in più edizioni (ebook, deluxe…) conta una volta.
    if (volume === null || !g.volumes.some((v) => v.n === volume)) g.volumes.push(vol);
    for (const a of authors) if (g.authors && g.authors.length < 3 && !g.authors.some((x) => norm(x) === norm(a))) g.authors.push(a);
    g.total_volumes = Math.max(g.total_volumes ?? 0, volumeTotal(r.trackName) ?? 0, volume ?? 0);
    g.year_start = Math.min(g.year_start ?? 9999, yearOf(r.releaseDate) ?? 9999);
    // Copertina e trama del primo volume, se c'è.
    const first = g.volumes.reduce((a, b) => ((b.n ?? 999) < (a.n ?? 999) ? b : a));
    if (first === vol) {
      g.cover_url = cover ?? g.cover_url;
      g.synopsis = plainText(r.description) ?? g.synopsis;
    }
  }
  for (const g of groups.values()) g.volumes.sort((a, b) => (a.n ?? 0) - (b.n ?? 0));
  return [...groups.values()];
}

/* ---------------------------------- GCD ---------------------------------- */

const GCD = 'https://www.comics.org/api';
let gcdBlockedUntil = 0;

/** Una richiesta a GCD, se non ci ha chiesto di aspettare. */
async function gcdGet<T>(url: string): Promise<T> {
  if (Date.now() < gcdBlockedUntil) throw new Error('gcd-wait');
  try {
    return await getJson<T>(url);
  } catch (e) {
    if (e instanceof HttpError && e.status === 429) gcdBlockedUntil = Date.now() + (e.retryAfter ?? 600) * 1000;
    throw e;
  }
}

type GSeries = {
  api_url: string;
  name: string;
  language: string | null;
  active_issues?: string[];
  publishing_format?: string | null;
  notes?: string | null;
  year_began: number | string | null;
  year_ended: number | string | null;
};

type GIssue = {
  cover?: string | null;
  indicia_publisher?: string | null;
  story_set?: { type: string; script?: string | null; pencils?: string | null; synopsis?: string | null }[];
};

const num = (v: number | string | null) => {
  const n = typeof v === 'number' ? v : parseInt(v ?? '', 10);
  return Number.isFinite(n) && n > 0 ? n : null;
};

export function fromGcd(s: GSeries): ComicResult {
  const id = Number(s.api_url.match(/\/series\/(\d+)\//)?.[1] ?? 0);
  const issues = s.active_issues?.length ?? 0;
  const ended = num(s.year_ended);
  const fmt = s.publishing_format?.trim() || null;
  return {
    kind: 'comic',
    key: `gcd:${id}`,
    source: 'gcd',
    gcd_id: id || null,
    title: s.name.trim(),
    authors: [],
    year_start: num(s.year_began),
    year_end: ended,
    pub_status: ended || /\bwas\b|termin|conclus|one-?shot|limited|limitat/i.test(fmt ?? '') ? 'finished' : /ongoing|in corso|continue/i.test(fmt ?? '') ? 'ongoing' : null,
    total_volumes: issues,
    synopsis: s.notes?.trim() || null,
    volumes: [],
    language: s.language,
    format: fmt,
    firstIssue: s.active_issues?.[0] ?? null,
  };
}

/** GCD restituisce le serie in ordine alfabetico: le riordina per pertinenza e lingua. */
export function rankGcd(rs: ComicResult[], q: string, lang: Lang): ComicResult[] {
  const score = (r: ComicResult) =>
    titleScore(q, r.title) +
    (r.language === lang ? 25 : r.language === 'en' ? 15 : 0) +
    Math.min(10, Math.log2((r.total_volumes ?? 0) + 1) * 2);
  return rs
    .map((r) => ({ r, s: score(r) }))
    .filter((x) => x.s >= 30)
    .sort((a, b) => b.s - a.s)
    .map((x) => x.r);
}

/** Minuti da aspettare prima di poter interrogare di nuovo GCD (0 se si può). */
export const gcdWaitMinutes = () => Math.max(0, Math.ceil((gcdBlockedUntil - Date.now()) / 60000));

const ARTICLES = /^(the|a|an|il|lo|la|i|gli|le|un|uno|una|der|die|das|el|los|las|les|une) /;

/** Chiave di ordinamento simile a quella di GCD: minuscole, senza accenti né articolo iniziale. */
export function sortKey(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/^l'/, '')
    .replace(ARTICLES, '')
    .trim();
}

const PAGE = 50;
const gcdCache = new Map<string, ComicResult[]>();

/**
 * Serie GCD per un titolo. GCD le dà in ordine alfabetico, 50 per pagina: se le pagine sono
 * tante ("Tex" compare in centinaia di titoli) cerca con una ricerca binaria la pagina dove
 * l'ordine alfabetico mette il titolo cercato, e prende quella e la prima. Pochi passaggi
 * (al massimo 7 richieste), solo quando l'utente lo chiede; i risultati restano in memoria.
 */
export async function searchGcd(q: string, lang: Lang = 'it'): Promise<ComicResult[]> {
  const query = q.trim();
  const cached = gcdCache.get(query.toLowerCase());
  if (cached) return rankGcd(cached, query, lang).slice(0, 15);
  const pages = new Map<number, GSeries[]>();
  const get = async (n: number) => {
    let r = pages.get(n);
    if (!r) {
      const url = `${GCD}/series/name/${encodeURIComponent(query)}/?format=json${n > 1 ? `&page=${n}` : ''}`;
      const res = await gcdGet<{ count: number; results: GSeries[] }>(url);
      r = res.results;
      pages.set(n, r);
      if (n === 1) total = Math.ceil(res.count / PAGE);
    }
    return r;
  };
  let total = 1;
  await get(1);
  if (total === 2) await get(2);
  else if (total > 2) {
    const key = sortKey(query);
    let lo = 1;
    let hi = total;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      const r = await get(mid);
      const last = r[r.length - 1];
      if (last && sortKey(last.name) < key) lo = mid + 1;
      else hi = mid;
    }
    await get(lo);
    if (lo < total) await get(lo + 1).catch(() => []);
  }
  const seen = new Set<number>();
  const all = [...pages.values()]
    .flat()
    .map(fromGcd)
    .filter((r) => r.gcd_id && !seen.has(r.gcd_id) && seen.add(r.gcd_id));
  gcdCache.set(query.toLowerCase(), all);
  return rankGcd(all, query, lang).slice(0, 15);
}

export type ComicDetails = { cover: string | null; publisher: string | null; authors: string[]; synopsis: string | null };
const details = new Map<string, Promise<ComicDetails>>();
const EMPTY: ComicDetails = { cover: null, publisher: null, authors: [], synopsis: null };

function names(v: string | null | undefined): string[] {
  if (!v || v === 'None' || v === '?') return [];
  return v
    .split(';')
    .map((s) => s.replace(/\s*\[.*?\]|\s*\(.*?\)|\?/g, '').trim())
    .filter(Boolean);
}

/** Copertina, editore e autori di una serie GCD, dal suo primo numero (una richiesta, poi in memoria). */
export function comicDetails(firstIssue: string | null | undefined): Promise<ComicDetails> {
  if (!firstIssue) return Promise.resolve(EMPTY);
  let p = details.get(firstIssue);
  if (!p) {
    p = gcdGet<GIssue>(firstIssue).then(
      (i) => {
        const stories = (i.story_set ?? []).filter((s) => s.type !== 'cover');
        return {
          cover: i.cover ?? null,
          publisher: i.indicia_publisher?.trim() || null,
          authors: [...new Set(stories.flatMap((s) => [...names(s.script), ...names(s.pencils)]))].slice(0, 4),
          synopsis: stories.find((s) => s.synopsis)?.synopsis?.trim() || null,
        };
      },
      () => {
        details.delete(firstIssue);
        return EMPTY;
      },
    );
    details.set(firstIssue, p);
  }
  return p;
}

/* -------------------------------- pubblico -------------------------------- */

/** Punteggio dei gruppi Apple: titolo della serie, autore nominato nella ricerca, posizione, numero di volumi. */
function rankApple(groups: ComicResult[], q: string): ComicResult[] {
  const nq = ` ${norm(q)} `;
  return groups
    .map((g, i) => {
      const named = g.authors?.some((a) => {
        const last = norm(a).split(' ').pop() ?? '';
        return last.length > 2 && nq.includes(` ${last} `);
      });
      return { g, s: titleScore(q, g.title) + (named ? 40 : 0) + Math.max(0, 25 - i * 2) + Math.min(8, g.volumes.length * 2) };
    })
    .sort((a, b) => b.s - a.s)
    .map((x) => x.g);
}

/** Ricerca su Apple Books. GCD si interroga a parte (searchGcd), solo quando l'utente lo chiede. */
export async function searchComics(q: string, lang: Lang = 'it'): Promise<ComicResult[]> {
  const ap = await appleEbooks(q, lang, 60);
  return rankApple(groupComics(ap.filter(isAppleComic)), q);
}

/** La serie completa, pronta da salvare (per GCD chiede copertina e autori del primo numero). */
export async function completeComic(r: ComicResult): Promise<NewManga> {
  const d = r.source === 'gcd' ? await comicDetails(r.firstIssue) : EMPTY;
  const { key: _k, source: _s, volumes: _v, language: _l, format, firstIssue: _f, ...m } = r;
  return {
    ...m,
    kind: 'comic',
    cover_url: m.cover_url ?? d.cover,
    publisher: m.publisher ?? d.publisher,
    authors: m.authors?.length ? m.authors : d.authors,
    synopsis: m.synopsis ?? d.synopsis,
    genres: format ? [format] : [],
    enriched: 1,
  };
}

/** Il risultato più probabile per il titolo di una serie (import da Goodreads, "Sposta nei fumetti"). */
export async function bestComicMatch(title: string, authors: string[], lang: Lang = 'it'): Promise<NewManga | null> {
  const rs = await searchComics(`${title} ${authors[0] ?? ''}`.trim(), lang).catch(() => [] as ComicResult[]);
  const hit = rs.find((r) => mainTitle(r.title) === mainTitle(title));
  return hit ? completeComic(hit) : null;
}

/** Copertine alternative per un fumetto: i volumi trovati su Apple Books con lo stesso titolo. */
export async function comicCoverOptions(m: { title: string; authors: string[] }): Promise<{ url: string; label: string }[]> {
  const rs = await searchComics(`${m.title} ${m.authors[0] ?? ''}`.trim()).catch(() => [] as ComicResult[]);
  const out: { url: string; label: string }[] = [];
  for (const r of rs)
    for (const v of r.volumes.length ? r.volumes : [{ cover: r.cover_url ?? null, title: r.title }])
      if (v.cover && !out.some((o) => o.url === v.cover)) out.push({ url: v.cover, label: `Apple Books · ${v.title}` });
  return out.slice(0, 24);
}
