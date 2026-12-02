/**
 * @jest-environment node
 */
import { getBook, getManga, getVolumes, insertBook, insertManga, listNotes, addNote } from '@/db/repo';
import { migrate } from '@/db/schema';
import { nodeDb } from '@/db/testing/nodeDb';
import { installUndo, undoBegin, undoMark, undoRange } from '@/db/undo';

import { moveBookToManga, moveMangaToBooks } from '../convert';

jest.mock('@/api/manga', () => ({
  bestMangaMatch: jest.fn(async (title: string) =>
    title === 'Monster'
      ? { mal_id: 1, type: 'Manga', title: 'Monster', authors: ['Naoki Urasawa'], cover_url: 'https://x/monster.jpg', total_volumes: 18, synopsis: 'Trama' }
      : null,
  ),
}));

async function setup() {
  const db = nodeDb();
  await migrate(db);
  await installUndo(db);
  return db;
}

describe('sposta tra libri e manga', () => {
  it('un volume letto diventa la serie con quel volume segnato, note comprese', async () => {
    const db = await setup();
    const bookId = await insertBook(db, { title: 'Monster, Vol. 3', authors: ['Naoki Urasawa'], status: 'read', finished_at: '2026-01-05', owned: 1, rating: 8 });
    await addNote(db, { item_type: 'book', item_id: bookId, kind: 'quote', text: 'frase', location: null });

    const mangaId = await moveBookToManga(db, (await getBook(db, bookId))!);

    expect(await getBook(db, bookId)).toBeNull();
    const m = await getManga(db, mangaId);
    expect([m?.title, m?.mal_id, m?.total_volumes, m?.rating]).toEqual(['Monster', 1, 18, 8]);
    const v = (await getVolumes(db, mangaId)).map((x) => [x.number, x.read, x.owned, x.read_at]);
    expect(v).toEqual([[3, 1, 1, '2026-01-05']]);
    expect((await listNotes(db, 'manga', mangaId)).map((n) => n.text)).toEqual(['frase']);
  });

  it('si unisce alla serie già in libreria', async () => {
    const db = await setup();
    const existing = await insertManga(db, { title: 'Monster', mal_id: 1, status: 'reading' });
    const bookId = await insertBook(db, { title: 'Monster, Vol. 2', status: 'read' });
    expect(await moveBookToManga(db, (await getBook(db, bookId))!)).toBe(existing);
    expect((await getVolumes(db, existing)).map((x) => x.number)).toEqual([2]);
  });

  it('senza risultati su AniList usa i dati del libro', async () => {
    const db = await setup();
    const bookId = await insertBook(db, { title: 'Fumetto sconosciuto', authors: ['Qualcuno'], status: 'to_read', cover_url: 'https://x/c.jpg' });
    const m = await getManga(db, await moveBookToManga(db, (await getBook(db, bookId))!));
    expect([m?.title, m?.authors, m?.status, m?.cover_url]).toEqual(['Fumetto sconosciuto', ['Qualcuno'], 'planned', 'https://x/c.jpg']);
  });

  it('un manga diventa un libro e lo spostamento si può annullare', async () => {
    const db = await setup();
    const mangaId = await insertManga(db, { title: 'Dune', authors: ['Frank Herbert'], status: 'completed', rating: 9 });
    await db.runAsync('INSERT INTO manga_volumes (manga_id, number, read, read_at) VALUES (?, 1, 1, ?)', mangaId, '2026-02-01');

    const start = await undoBegin(db);
    const bookId = await moveMangaToBooks(db, (await getManga(db, mangaId))!);
    const b = await getBook(db, bookId);
    expect([b?.title, b?.status, b?.rating, b?.finished_at]).toEqual(['Dune', 'read', 9, '2026-02-01']);
    expect(await getManga(db, mangaId)).toBeNull();

    await undoRange(db, start, await undoMark(db));
    expect(await getBook(db, bookId)).toBeNull();
    expect((await getManga(db, mangaId))?.title).toBe('Dune');
    expect((await getVolumes(db, mangaId)).length).toBe(1);
  });
});
