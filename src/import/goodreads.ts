import { splitVolume } from '@/api/match';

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
  /**
   * Goodreads mescola libri e manga. 'yes': editore di manga riconosciuto;
   * 'maybe': titolo da volume di una serie ("…, Vol. 3") con un editore qualsiasi; 'no': libro.
   */
  manga: 'yes' | 'maybe' | 'no';
  /** Fumetto o graphic novel (editore, formato o scaffale di Goodreads), se non è un manga. */
  comic: boolean;
  /** Serie e numero di volume, per i manga. */
  mangaSeries: string;
  volume: number | null;
};

/** Editori (ed etichette) che pubblicano soprattutto manga, in Italia e all'estero. */
const MANGA_PUBLISHERS =
  /j[\s-]?pop|star\s*comics|planet\s*manga|panini\s*manga|dynit|\bgoen\b|rw\s*edizioni|flashbook|hikari|mangasenpai|toshokan|edizioni\s*star|viz\s*media|\bviz\b|kodansha|yen\s*press|seven\s*seas|dark\s*horse\s*manga|tokyopop|vertical\s*(comics|inc)|square\s*enix|shueisha|shogakukan|kadokawa|hakusensha|akita\s*shoten|futabasha|\bkana\b|ki-?oon|pika\s*[ée]dition|kurokawa|gl[ée]nat\s*manga|tonkam|carlsen\s*manga|egmont\s*manga|ivrea|denpa|ghost\s*ship|one\s*peace\s*books|udon\s*entertainment/i;

/** Editori (ed etichette) di fumetti e graphic novel, in Italia e all'estero. */
const COMIC_PUBLISHERS =
  /bonelli|\bbao\b|coconino|panini\s*comics|tunu[ée]|oblomov|eris\s*edizioni|saldapress|edizioni\s*bd|\blion\b|rizzoli\s*lizard|lizard|feltrinelli\s*comics|mondadori\s*comics|editoriale\s*cosmo|comicon|hazard\s*edizioni|001\s*edizioni|nicola\s*pesce|\bnpe\b|image\s*comics|\bdc\s*comics|\bdc\b|marvel|vertigo|dark\s*horse(?!\s*manga)|dynamite|\bidw\b|boom!?\s*studios|fantagraphics|drawn\s*(&|and)\s*quarterly|top\s*shelf|first\s*second|abrams\s*comicarts|self\s*made\s*hero|dargaud|casterman|dupuis|delcourt|le\s*lombard|futuropolis|humano[iï]des|carlsen(?!\s*manga)|reprodukt/i;

/** Riconosce un fumetto da editore, formato e scaffali. */
export function isComic(publisher: string | null, binding: string | null, shelves: string[]): boolean {
  if (publisher && COMIC_PUBLISHERS.test(publisher)) return true;
  if (binding && /comic|graphic\s*novel|fumett/i.test(binding)) return true;
  return shelves.some((s) => /comic|graphic[-\s]*novel|fumett|bande[-\s]*dessin/i.test(s));
}

/** Riconosce un manga da editore, formato e titolo. */
export function mangaKind(publisher: string | null, binding: string | null, title: string): 'yes' | 'maybe' | 'no' {
  if ((publisher && MANGA_PUBLISHERS.test(publisher)) || (binding && /tank[oō]bon/i.test(binding))) return 'yes';
  return splitVolume(title).volume && /\b(vol(ume)?|n)\.?\s*\d/i.test(title) ? 'maybe' : 'no';
}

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
      const publisher = text(r['Publisher']);
      const binding = text(r['Binding']);
      // La serie di Goodreads ("Serie, #3") è più affidabile del titolo, se c'è.
      const fromSeries = series?.match(/^(.*?),?\s*#\s*(\d+)/);
      const fromTitle = splitVolume(title);
      return {
        goodreadsId: (r['Book Id'] ?? '').trim(),
        title,
        series,
        authors: author ? [author] : [],
        contributors: (r['Additional Authors'] ?? '').split(',').map((s) => s.trim()).filter(Boolean),
        isbn: cleanIsbn(r['ISBN']),
        isbn13: cleanIsbn(r['ISBN13']),
        rating: rating > 0 ? Math.min(10, rating * 2) : null,
        publisher,
        binding,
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
        manga: mangaKind(publisher, binding, title),
        comic: mangaKind(publisher, binding, title) !== 'yes' && isComic(publisher, binding, r['Bookshelves'] ? r['Bookshelves'].split(',').map((x) => x.trim()) : []),
        mangaSeries: fromSeries?.[1].trim() || fromTitle.series,
        volume: fromTitle.volume ?? (fromSeries ? parseInt(fromSeries[2], 10) : null),
      };
    });
}
