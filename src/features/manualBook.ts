import { isIsbn } from '@/api/books';
import type { NewBook } from '@/db/repo';

/** Cosa si è cercato, per riempire in anticipo il campo giusto: ISBN o titolo. */
export function manualDraft(query: string): { title: string; isbn: string } {
  const q = query.trim();
  return isIsbn(q) ? { title: '', isbn: q.replace(/[-\s]/g, '') } : { title: q, isbn: '' };
}

/** Il libro scritto nel modulo, o un errore se l'ISBN non è valido. */
export function manualBook(f: { title: string; authors: string; pages: string; year: string; publisher: string; isbn: string }): NewBook | 'bad-isbn' {
  const num = (v: string) => {
    const n = parseInt(v.replace(/\D/g, ''), 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const isbn = f.isbn.replace(/[-\s]/g, '').toUpperCase();
  if (isbn && !isIsbn(isbn)) return 'bad-isbn';
  return {
    title: f.title.trim(),
    authors: f.authors
      .split(',')
      .map((a) => a.trim())
      .filter(Boolean),
    pages: num(f.pages),
    year: num(f.year),
    publisher: f.publisher.trim() || null,
    isbn: isbn.length === 10 ? isbn : null,
    isbn13: isbn.length === 13 ? isbn : null,
    source: 'manual',
  };
}
