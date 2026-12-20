import type { BookResult } from './books';
import { getJson } from './http';

/**
 * Catalogo del Servizio Bibliotecario Nazionale: i libri stampati in Italia, anche quelli senza
 * ebook che Apple non conosce e che Open Library spesso non ha. Nessuna chiave; è l'interfaccia
 * usata dall'app OPAC SBN, non documentata, quindi ogni errore vale come "nessun risultato".
 * Non dà copertine né trame: le aggiungono le altre fonti o l'arricchimento in background.
 */

type SbnRecord = {
  codiceIdentificativo?: string;
  isbn?: string;
  autorePrincipale?: string;
  titolo?: string;
  pubblicazione?: string;
  tipo?: string;
  livello?: string;
};

const BASE = 'https://opac.sbn.it/opacmobilegw/search.json';

/** ISBN-10 → ISBN-13, per riconoscere i libri già in libreria (che si confrontano col 13). */
export function toIsbn13(isbn10: string): string | null {
  if (!/^\d{9}[\dX]$/.test(isbn10)) return null;
  const core = `978${isbn10.slice(0, 9)}`;
  const sum = [...core].reduce((acc, d, i) => acc + Number(d) * (i % 2 ? 3 : 1), 0);
  return core + ((10 - (sum % 10)) % 10);
}

/** "Cognetti, Paolo <1978-    >" → "Paolo Cognetti". */
export function sbnAuthor(s: string): string {
  const clean = s.replace(/<[^>]*>/g, '').trim();
  const [last, first] = clean.split(/,\s*/);
  return first ? `${first} ${last}`.trim() : clean;
}

/** "Torino : Einaudi, 2016" → editore e anno. */
export function sbnPublication(s: string | undefined): { publisher: string | null; year: number | null } {
  if (!s) return { publisher: null, year: null };
  const years = s.match(/(?<!\d)(1[5-9]\d\d|20\d\d)(?!\d)/g);
  const year = years ? Number(years[years.length - 1]) : null;
  // Il luogo precede i due punti; nelle schede scritte male, la prima virgola.
  const sep = s.includes(':') ? s.indexOf(':') : s.indexOf(',');
  // Con più editori ("Milano : Bompiani ; Firenze : Giunti") si tiene il primo.
  const afterPlace = (sep >= 0 ? s.slice(sep + 1) : s).split(' ; ')[0];
  const publisher =
    afterPlace
      .split(/[,;.]\s*(?:c|©|stampa\s*)?\[?\d{4}/)[0]
      .replace(/\[[^\]]*\]/g, '')
      .replace(/[,;]\s*$/, '')
      .trim() || null;
  return { publisher, year };
}

export function fromSbn(r: SbnRecord): BookResult | null {
  if (!r.titolo || r.tipo !== 'Testo a stampa') return null;
  const [titlePart, ...resp] = r.titolo.split(' / ');
  // SBN separa l'articolo iniziale con un asterisco ("La*tregua") e il sottotitolo con " : ".
  const title = titlePart.split(' : ')[0].replace(/\*/g, ' ').replace(/\s+/g, ' ').trim();
  const authors = r.autorePrincipale
    ? [sbnAuthor(r.autorePrincipale)]
    : (resp.join(' / ').split(/\s*;\s*/)[0] ?? '')
        .split(/\s*,\s*|\s+e\s+/)
        .map((a) => a.replace(/^\[|\]$/g, '').trim())
        .filter(Boolean);
  const isbn = (r.isbn ?? '').replace(/[-\s]/g, '').toUpperCase();
  const { publisher, year } = sbnPublication(r.pubblicazione);
  return {
    key: `sbn:${r.codiceIdentificativo ?? title}`,
    title: title.charAt(0).toUpperCase() + title.slice(1),
    series: null,
    authors,
    publisher,
    year,
    isbn: isbn.length === 10 ? isbn : null,
    isbn13: isbn.length === 13 ? isbn : isbn.length === 10 ? toIsbn13(isbn) : null,
    language: 'ita',
    cover_url: null,
    source: 'sbn',
    source_id: r.codiceIdentificativo ?? null,
  };
}

/** Le edizioni con ISBN (quelle recenti, in commercio) prima, poi dalla più nuova. */
const byEdition = (a: BookResult, b: BookResult) => Number(!!b.isbn13) - Number(!!a.isbn13) || (b.year ?? 0) - (a.year ?? 0);

async function sbn(params: string): Promise<BookResult[]> {
  const r = await getJson<{ briefRecords?: SbnRecord[] }>(`${BASE}?${params}&type=0&start=0&rows=25`);
  return (r.briefRecords ?? []).map(fromSbn).filter((b): b is BookResult => !!b);
}

export const searchSbn = async (q: string) => (await sbn(`any=${encodeURIComponent(q)}`)).sort(byEdition);

/** Per un ISBN, la scheda più vecchia: l'edizione originale, non una ristampa o quella in braille. */
export const searchSbnIsbn = async (isbn: string) => (await sbn(`isbn=${encodeURIComponent(isbn)}`)).sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999));
