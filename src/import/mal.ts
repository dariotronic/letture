import { inflate } from 'pako';

export type MangaStatus = 'reading' | 'completed' | 'paused' | 'planned' | 'dropped';

export type ImportedManga = {
  malId: number;
  title: string;
  /** 0 = sconosciuto (serie in corso). */
  totalVolumes: number;
  totalChapters: number;
  readVolumes: number;
  readChapters: number;
  /** Voto su 10, null se non votato. */
  rating: number | null;
  status: MangaStatus;
  startDate: string | null;
  finishDate: string | null;
  comments: string | null;
  timesRead: number;
};

const STATUS: Record<string, MangaStatus> = {
  reading: 'reading',
  completed: 'completed',
  'on-hold': 'paused',
  dropped: 'dropped',
  'plan to read': 'planned',
};

/** Decomprime un file .xml.gz (bytes) in testo. Accetta anche XML già in chiaro. */
export function malBytesToXml(bytes: Uint8Array): string {
  const gz = bytes[0] === 0x1f && bytes[1] === 0x8b;
  const raw = gz ? inflate(bytes) : bytes;
  return new TextDecoder('utf-8').decode(raw);
}

function decodeEntities(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function tag(block: string, name: string): string {
  const m = block.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  if (!m) return '';
  const v = m[1].trim();
  const cdata = v.match(/^<!\[CDATA\[([\s\S]*)\]\]>$/);
  return cdata ? cdata[1] : decodeEntities(v);
}

const num = (v: string) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : 0;
};

const date = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) && !v.startsWith('0000') ? v : null);

export function parseMalXml(xml: string): ImportedManga[] {
  const blocks = xml.match(/<manga>[\s\S]*?<\/manga>/g) ?? [];
  return blocks
    .map((b) => {
      const score = num(tag(b, 'my_score'));
      const comments = tag(b, 'my_comments').trim();
      return {
        malId: num(tag(b, 'manga_mangadb_id')),
        title: tag(b, 'manga_title'),
        totalVolumes: num(tag(b, 'manga_volumes')),
        totalChapters: num(tag(b, 'manga_chapters')),
        readVolumes: num(tag(b, 'my_read_volumes')),
        readChapters: num(tag(b, 'my_read_chapters')),
        rating: score > 0 ? score : null,
        status: STATUS[tag(b, 'my_status').toLowerCase()] ?? 'planned',
        startDate: date(tag(b, 'my_start_date')),
        finishDate: date(tag(b, 'my_finish_date')),
        comments: comments === '' ? null : comments,
        timesRead: num(tag(b, 'my_times_read')),
      };
    })
    .filter((m) => m.malId > 0 && m.title);
}
