import { searchGoogleBooks } from './books';

/** Editori italiani di manga riconosciuti (con le varianti con cui compaiono nei cataloghi). */
const PUBLISHERS: [RegExp, string][] = [
  [/star\s*comics/i, 'Star Comics'],
  [/planet\s*manga|panini/i, 'Planet Manga'],
  [/j[\s-]?pop/i, 'J-POP'],
  [/dynit/i, 'Dynit'],
  [/goen|rw\s*edizioni/i, 'GOEN'],
  [/flashbook/i, 'Flashbook'],
  [/hikari/i, 'Hikari'],
  [/coconino/i, 'Coconino Press'],
  [/edizioni\s*bd|^bd$/i, 'Edizioni BD'],
  [/saldapress/i, 'Saldapress'],
  [/magic\s*press/i, 'Magic Press'],
  [/mangasenpai|manga\s*senpai/i, 'Mangasenpai'],
  [/toshokan/i, 'Toshokan'],
  [/oblomov/i, 'Oblomov'],
];

export type ItalianEdition = { publisher: string; volumes: number; cover: string | null };

export function normalizePublisher(p: string | null | undefined): string | null {
  if (!p) return null;
  return PUBLISHERS.find(([re]) => re.test(p))?.[1] ?? null;
}

/** Numero di volume dal titolo: "Vagabond. Vol. 12", "Monster 3", "Pluto (Vol. 8)". */
export function volumeNumber(title: string): number | null {
  const m = title.match(/(?:vol(?:ume)?\.?\s*|n\.?\s*|#\s*)(\d{1,3})\b/i) ?? title.match(/\b(\d{1,3})\s*\)?\s*$/);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return n > 0 && n < 500 ? n : null;
}

/** Cerca su Google Books le edizioni italiane di una serie, raggruppate per editore. */
export async function findItalianEditions(title: string): Promise<ItalianEdition[]> {
  const results = [
    ...(await searchGoogleBooks(`intitle:"${title}"`, 'it').catch(() => [])),
    ...(await searchGoogleBooks(`${title} manga`, 'it').catch(() => [])),
  ];
  const key = title.toLowerCase().slice(0, 12);
  const byPublisher = new Map<string, { vols: Set<number>; cover: string | null }>();
  for (const r of results) {
    const pub = normalizePublisher(r.publisher);
    if (!pub || !r.title.toLowerCase().includes(key)) continue;
    const entry = byPublisher.get(pub) ?? { vols: new Set<number>(), cover: r.cover_url ?? null };
    const n = volumeNumber(`${r.title} ${r.series ?? ''}`.trim());
    if (n) entry.vols.add(n);
    byPublisher.set(pub, entry);
  }
  return [...byPublisher.entries()]
    .map(([publisher, e]) => ({ publisher, volumes: e.vols.size ? Math.max(...e.vols) : 0, cover: e.cover }))
    .sort((a, b) => b.volumes - a.volumes);
}
