/**
 * @jest-environment node
 */
import type { SQLiteDatabase } from 'expo-sqlite';

import { addNote, deleteItem, getBook, getVolumes, insertBook, insertManga, setVolume, updateBook } from '../repo';
import { migrate } from '../schema';
import { nodeDb } from '../testing/nodeDb';
import { installUndo, undoBegin, undoMark, undoRange } from '../undo';

async function setup() {
  const db = nodeDb();
  await migrate(db);
  await installUndo(db);
  return db;
}

async function action(db: SQLiteDatabase, fn: () => Promise<unknown>) {
  const start = await undoBegin(db);
  await fn();
  return { undo: async () => undoRange(db, start, await undoMark(db)) };
}

describe('annulla', () => {
  it('disfa un inserimento', async () => {
    const db = await setup();
    let id = 0;
    const a = await action(db, async () => (id = await insertBook(db, { title: 'Dune', authors: ['Frank Herbert'] })));
    expect(await getBook(db, id)).not.toBeNull();
    await a.undo();
    expect(await getBook(db, id)).toBeNull();
  });

  it('disfa una modifica, con apici e valori nulli', async () => {
    const db = await setup();
    const id = await insertBook(db, { title: "L'isola", publisher: null, rating: 7 });
    const a = await action(db, () => updateBook(db, id, { title: 'Altro', publisher: "D'Anna", rating: null }));
    await a.undo();
    const b = await getBook(db, id);
    expect([b?.title, b?.publisher, b?.rating]).toEqual(["L'isola", null, 7]);
  });

  it('disfa un’eliminazione con note e volumi, rimettendo gli stessi id', async () => {
    const db = await setup();
    const id = await insertManga(db, { title: 'Monster', authors: ['Naoki Urasawa'] });
    await setVolume(db, id, 1, { read: true, owned: true });
    await addNote(db, { item_type: 'manga', item_id: id, kind: 'note', text: 'bello', location: null });
    const a = await action(db, () => deleteItem(db, 'manga', id));
    expect(await getVolumes(db, id)).toEqual([]);
    await a.undo();
    const vols = await getVolumes(db, id);
    expect(vols.map((v) => [v.number, v.read, v.owned])).toEqual([[1, 1, 1]]);
    const notes = await db.getAllAsync<{ text: string }>('SELECT text FROM notes WHERE item_id = ?', id);
    expect(notes.map((n) => n.text)).toEqual(['bello']);
  });

  it('annulla solo l’ultima azione', async () => {
    const db = await setup();
    const id = await insertBook(db, { title: 'A' });
    await action(db, () => updateBook(db, id, { title: 'B' }));
    const second = await action(db, () => updateBook(db, id, { title: 'C' }));
    await second.undo();
    expect((await getBook(db, id))?.title).toBe('B');
  });
});
