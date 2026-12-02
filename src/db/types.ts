import type { BookStatus } from '@/import/goodreads';
import type { MangaStatus } from '@/import/mal';

export type { BookStatus, MangaStatus };

export type Book = {
  id: number;
  title: string;
  series: string | null;
  authors: string[];
  contributors: string[];
  year: number | null;
  original_year: number | null;
  publisher: string | null;
  pages: number | null;
  isbn: string | null;
  isbn13: string | null;
  language: string | null;
  description: string | null;
  cover_url: string | null;
  source: string | null;
  source_id: string | null;
  goodreads_id: string | null;
  status: BookStatus;
  current_page: number | null;
  rating: number | null;
  review: string | null;
  owned: number;
  started_at: string | null;
  finished_at: string | null;
  read_count: number;
  added_at: string;
  enriched: number;
};

export type Manga = {
  id: number;
  mal_id: number | null;
  title: string;
  title_en: string | null;
  title_ja: string | null;
  authors: string[];
  year_start: number | null;
  year_end: number | null;
  pub_status: 'ongoing' | 'finished' | 'hiatus' | string | null;
  magazine: string | null;
  demographic: string | null;
  genres: string[];
  synopsis: string | null;
  cover_url: string | null;
  total_volumes: number;
  total_chapters: number;
  status: MangaStatus;
  rating: number | null;
  it_publisher: string | null;
  it_volumes: number | null;
  added_at: string;
  enriched: number;
};

export type MangaVolume = {
  manga_id: number;
  number: number;
  owned: number;
  read: number;
  read_at: string | null;
  rating: number | null;
};

export type ItemType = 'book' | 'manga';

export type Note = {
  id: number;
  item_type: ItemType;
  item_id: number;
  kind: 'note' | 'quote';
  text: string;
  location: string | null;
  created_at: string;
};

export type List = { id: number; name: string; kind: 'books' | 'manga'; created_at: string; count?: number };

export const today = () => new Date().toISOString().slice(0, 10);
export const now = () => new Date().toISOString();
