import type { NewManga } from '@/db/repo';

import { coverOptions, isIsbn, lookupIsbn, type CoverOption } from './books';
import { getJson, rateLimited } from './http';
import { authorMatches, splitVolume, titleMatches } from './match';

/**
 * Fonte principale: AniList (GraphQL, collega ogni opera al suo id MyAnimeList).
 * Riserva: Jikan (API non ufficiale di MAL), usata solo se AniList non risponde.
 */
const anilist = rateLimited(800);
const jikan = rateLimited(1100);

export type MangaResult = NewManga & { mal_id: number | null; type: string | null };

const FIELDS = `id idMal title{romaji english native} format status volumes chapters startDate{year} endDate{year}
  coverImage{extraLarge large} genres tags{name category rank} description(asHtml:false)
  staff(perPage:6){edges{role node{name{full}}}}`;

type AMedia = {
  id: number;
  idMal: number | null;
  title: { romaji: string | null; english: string | null; native: string | null };
  format: string | null;
  status: string | null;
  volumes: number | null;
  chapters: number | null;
  startDate: { year: number | null };
  endDate: { year: number | null };
  coverImage: { extraLarge: string | null; large: string | null };
  genres: string[];
  tags: { name: string; category: string; rank: number }[];
  description: string | null;
  staff: { edges: { role: string; node: { name: { full: string } } }[] };
};

const FORMAT: Record<string, string> = { MANGA: 'Manga', NOVEL: 'Light Novel', ONE_SHOT: 'One-shot' };

function cleanDescription(d: string | null): string | null {
  if (!d) return null;
  return d
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\(Source:[^)]*\)\s*$/i, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function fromAniList(m: AMedia): MangaResult {
  const authors = [...new Set(m.staff.edges.filter((e) => /story|art|original/i.test(e.role)).map((e) => e.node.name.full))];
  const status = m.status === 'RELEASING' ? 'ongoing' : m.status === 'HIATUS' ? 'hiatus' : m.status === 'FINISHED' || m.status === 'CANCELLED' ? 'finished' : null;
  return {
    mal_id: m.idMal,
    type: m.format ? (FORMAT[m.format] ?? m.format) : null,
    title: m.title.romaji ?? m.title.english ?? m.title.native ?? '',
    title_en: m.title.english,
    title_ja: m.title.native,
    authors,
    year_start: m.startDate.year,
    year_end: m.endDate.year,
    pub_status: status,
    magazine: null,
    demographic: m.tags.find((t) => t.category === 'Demographic')?.name ?? null,
    genres: m.genres.slice(0, 6),
    synopsis: cleanDescription(m.description),
    cover_url: m.coverImage.extraLarge ?? m.coverImage.large,
    total_volumes: m.volumes ?? 0,
    total_chapters: m.chapters ?? 0,
  };
}

async function gql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
  const r = await anilist(() =>
    getJson<{ data: T; errors?: { message: string }[] }>('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables }),
    }),
  );
  if (r.errors?.length) throw new Error(r.errors[0].message);
  return r.data;
}

/* ------------------------------ riserva Jikan ------------------------------ */

type JManga = {
  mal_id: number;
  title: string;
  title_english?: string | null;
  title_japanese?: string | null;
  type?: string | null;
  images?: { jpg?: { large_image_url?: string | null } };
  volumes?: number | null;
  chapters?: number | null;
  status?: string | null;
  published?: { prop?: { from?: { year?: number | null }; to?: { year?: number | null } } };
  authors?: { name: string }[];
  serializations?: { name: string }[];
  demographics?: { name: string }[];
  genres?: { name: string }[];
  synopsis?: string | null;
};

/** "Inoue, Takehiko" → "Takehiko Inoue". */
export function flipName(n: string): string {
  const parts = n.split(',').map((s) => s.trim());
  return parts.length === 2 && parts[1] ? `${parts[1]} ${parts[0]}` : n;
}

function fromJikan(m: JManga): MangaResult {
  const s = m.status ?? '';
  return {
    mal_id: m.mal_id,
    type: m.type ?? null,
    title: m.title,
    title_en: m.title_english ?? null,
    title_ja: m.title_japanese ?? null,
    authors: (m.authors ?? []).map((a) => flipName(a.name)),
    year_start: m.published?.prop?.from?.year ?? null,
    year_end: m.published?.prop?.to?.year ?? null,
    pub_status: /publishing/i.test(s) ? 'ongoing' : /hiatus/i.test(s) ? 'hiatus' : /finished|discontinued/i.test(s) ? 'finished' : null,
    magazine: m.serializations?.[0]?.name ?? null,
    demographic: m.demographics?.[0]?.name ?? null,
    genres: (m.genres ?? []).map((g) => g.name).slice(0, 6),
    synopsis: m.synopsis ? m.synopsis.replace(/\s*\[Written by MAL Rewrite\]\s*$/, '') : null,
    cover_url: m.images?.jpg?.large_image_url ?? null,
    total_volumes: m.volumes ?? 0,
    total_chapters: m.chapters ?? 0,
  };
}

const withTimeout = (ms: number) => {
  const c = new AbortController();
  setTimeout(() => c.abort(), ms);
  return c.signal;
};

/* --------------------------------- pubblico -------------------------------- */

export async function searchManga(q: string): Promise<MangaResult[]> {
  try {
    const d = await gql<{ Page: { media: AMedia[] } }>(`query($q:String){Page(perPage:20){media(search:$q,type:MANGA,sort:SEARCH_MATCH){${FIELDS}}}}`, { q });
    return d.Page.media.map(fromAniList);
  } catch {
    const r = await jikan(() =>
      getJson<{ data: JManga[] }>(`https://api.jikan.moe/v4/manga?q=${encodeURIComponent(q)}&limit=20&order_by=members&sort=desc`, {
        signal: withTimeout(10000),
      }),
    );
    return r.data.map(fromJikan);
  }
}

/** Scheda completa a partire dall'id MyAnimeList. */
export async function fetchMangaByMalId(malId: number): Promise<MangaResult | null> {
  try {
    const d = await gql<{ Media: AMedia | null }>(`query($id:Int){Media(idMal:$id,type:MANGA){${FIELDS}}}`, { id: malId });
    if (d.Media) return fromAniList(d.Media);
  } catch {
    // passa alla riserva
  }
  try {
    const r = await jikan(() => getJson<{ data: JManga }>(`https://api.jikan.moe/v4/manga/${malId}/full`, { signal: withTimeout(10000) }));
    return fromJikan(r.data);
  } catch {
    return null;
  }
}

/** Il risultato più probabile per il titolo di una serie, preferendo i manga veri e propri. */
export async function bestMangaMatch(title: string): Promise<MangaResult | null> {
  const rs = await searchManga(title).catch(() => []);
  return rs.find((r) => r.type === 'Manga') ?? rs[0] ?? null;
}

/** Da un ISBN (codice a barre di un volume) alla serie e al numero del volume. */
export async function mangaFromIsbn(isbn: string): Promise<{ series: string; volume: number | null; cover: string | null } | null> {
  if (!isIsbn(isbn)) return null;
  const ed = await lookupIsbn(isbn);
  if (!ed) return null;
  const { series, volume } = splitVolume(ed.title);
  return { series, volume, cover: ed.cover };
}

/** Copertine alternative per un manga: quelle di AniList e quelle delle edizioni in libreria (anche italiane). */
export async function mangaCoverOptions(m: { title: string; title_en: string | null; authors: string[] }): Promise<CoverOption[]> {
  const [ani, editions] = await Promise.all([
    searchManga(m.title).catch(() => [] as MangaResult[]),
    coverOptions({ title: m.title_en ?? m.title, authors: m.authors, isbn: null, isbn13: null }).catch(() => [] as CoverOption[]),
  ]);
  const out: CoverOption[] = [];
  for (const r of ani.slice(0, 6)) if (r.cover_url && !out.some((o) => o.url === r.cover_url)) out.push({ url: r.cover_url, label: `AniList · ${r.title}` });
  for (const o of editions) if (!out.some((x) => x.url === o.url)) out.push(o);
  return out.slice(0, 24);
}

type ACheck = {
  format: string | null;
  title: { romaji: string | null; english: string | null; native: string | null };
  synonyms: string[];
  staff: { edges: { node: { name: { full: string | null } } }[] };
};

export type MangaCheck = 'manga' | 'title' | 'no';

/**
 * Controlla su AniList se dei titoli sono manga, dieci per richiesta (AniList permette di chiedere
 * più ricerche insieme). 'manga': titolo e autore coincidono; 'title': coincide solo il titolo; 'no'.
 */
export async function checkMangaTitles(items: { title: string; authors: string[] }[]): Promise<MangaCheck[]> {
  if (items.length === 0) return [];
  const decl = items.map((_, i) => `$q${i}:String`).join(',');
  const body = items
    .map((_, i) => `m${i}:Page(perPage:5){media(search:$q${i},type:MANGA){format title{romaji english native} synonyms staff(perPage:8){edges{node{name{full}}}}}}`)
    .join(' ');
  const vars = Object.fromEntries(items.map((it, i) => [`q${i}`, it.title]));
  const d = await gql<Record<string, { media: ACheck[] }>>(`query(${decl}){${body}}`, vars);
  return items.map((it, i) => {
    let best: MangaCheck = 'no';
    for (const m of d[`m${i}`]?.media ?? []) {
      // I romanzi (anche light novel) restano libri.
      if (m.format !== 'MANGA' && m.format !== 'ONE_SHOT') continue;
      const titles = [m.title.romaji, m.title.english, m.title.native, ...m.synonyms].filter((x): x is string => !!x);
      if (!titles.some((x) => titleMatches(it.title, x))) continue;
      const staff = m.staff.edges.map((e) => e.node.name.full ?? '').join(' ');
      if (it.authors.length && authorMatches(it.authors, staff)) return 'manga';
      best = 'title';
    }
    return best;
  });
}
