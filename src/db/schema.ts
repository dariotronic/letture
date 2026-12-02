import type { SQLiteDatabase } from 'expo-sqlite';

export const DB_NAME = 'letture.db';

/** Migrazioni in ordine: non modificare quelle già rilasciate, aggiungerne di nuove in coda. */
const MIGRATIONS: string[] = [
  `
  CREATE TABLE settings (key TEXT PRIMARY KEY NOT NULL, value TEXT);

  CREATE TABLE books (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    series TEXT,
    authors TEXT NOT NULL DEFAULT '[]',
    contributors TEXT NOT NULL DEFAULT '[]',
    year INTEGER,
    original_year INTEGER,
    publisher TEXT,
    pages INTEGER,
    isbn TEXT,
    isbn13 TEXT,
    language TEXT,
    description TEXT,
    cover_url TEXT,
    source TEXT,
    source_id TEXT,
    goodreads_id TEXT,
    status TEXT NOT NULL DEFAULT 'to_read',
    current_page INTEGER,
    rating REAL,
    review TEXT,
    owned INTEGER NOT NULL DEFAULT 0,
    started_at TEXT,
    finished_at TEXT,
    read_count INTEGER NOT NULL DEFAULT 0,
    added_at TEXT NOT NULL,
    enriched INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX books_status ON books(status);
  CREATE UNIQUE INDEX books_goodreads ON books(goodreads_id) WHERE goodreads_id IS NOT NULL;

  CREATE TABLE manga (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    mal_id INTEGER UNIQUE,
    title TEXT NOT NULL,
    title_en TEXT,
    title_ja TEXT,
    authors TEXT NOT NULL DEFAULT '[]',
    year_start INTEGER,
    year_end INTEGER,
    pub_status TEXT,
    magazine TEXT,
    demographic TEXT,
    genres TEXT NOT NULL DEFAULT '[]',
    synopsis TEXT,
    cover_url TEXT,
    total_volumes INTEGER NOT NULL DEFAULT 0,
    total_chapters INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'planned',
    rating REAL,
    it_publisher TEXT,
    it_volumes INTEGER,
    added_at TEXT NOT NULL,
    enriched INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX manga_status ON manga(status);

  CREATE TABLE manga_volumes (
    manga_id INTEGER NOT NULL REFERENCES manga(id) ON DELETE CASCADE,
    number INTEGER NOT NULL,
    owned INTEGER NOT NULL DEFAULT 0,
    read INTEGER NOT NULL DEFAULT 0,
    read_at TEXT,
    rating REAL,
    PRIMARY KEY (manga_id, number)
  );

  CREATE TABLE notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    item_type TEXT NOT NULL,
    item_id INTEGER NOT NULL,
    kind TEXT NOT NULL DEFAULT 'note',
    text TEXT NOT NULL,
    location TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX notes_item ON notes(item_type, item_id);

  CREATE TABLE lists (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    kind TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE list_items (
    list_id INTEGER NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
    item_type TEXT NOT NULL,
    item_id INTEGER NOT NULL,
    position INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (list_id, item_type, item_id)
  );
  `,
  // 2: nuove fonti di copertine (Apple Books, ricerca per titolo): riprova i libri rimasti senza.
  `UPDATE books SET enriched = 0 WHERE cover_url IS NULL OR cover_url LIKE '%default=false%';`,
  // 3: fumetti e graphic novel, serie a volumi come i manga nella stessa tabella (dati dal Grand Comics Database).
  `
  ALTER TABLE manga ADD COLUMN kind TEXT NOT NULL DEFAULT 'manga';
  ALTER TABLE manga ADD COLUMN gcd_id INTEGER;
  ALTER TABLE manga ADD COLUMN publisher TEXT;
  CREATE INDEX manga_kind ON manga(kind, status);
  `,
];

export const TABLES = ['settings', 'books', 'manga', 'manga_volumes', 'notes', 'lists', 'list_items'] as const;

export async function migrate(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  while (version < MIGRATIONS.length) {
    const sql = MIGRATIONS[version];
    await db.withTransactionAsync(async () => {
      await db.execAsync(sql);
    });
    version++;
    await db.execAsync(`PRAGMA user_version = ${version}`);
  }
}
