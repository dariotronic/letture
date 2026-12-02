import type { SQLiteDatabase } from 'expo-sqlite';

/**
 * Annulla l'ultima azione dell'utente, per qualsiasi modifica ai dati.
 * Ogni scrittura sulle tabelle seguite lascia in un registro temporaneo l'istruzione che la
 * disfa (tecnica dei trigger di undo di SQLite). Un'azione è l'intervallo di registro scritto
 * mentre girava; annullarla esegue quelle istruzioni al contrario.
 * Le impostazioni restano fuori: tema, lingua e nome hanno già un effetto visibile e immediato.
 */
const TRACKED = ['books', 'manga', 'manga_volumes', 'notes', 'lists', 'list_items'] as const;

const q = (name: string) => `"${name.replace(/"/g, '""')}"`;
/** Una stringa SQL letterale dentro un'altra stringa SQL. */
const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;

export function undoTriggersSql(table: string, columns: string[]): string {
  const t = q(table);
  const set = columns.map((c) => `${lit(`${q(c)}=`)}||quote(old.${q(c)})`).join(`||','||`);
  const cols = ['rowid', ...columns.map(q)].join(',');
  const vals = columns.map((c) => `quote(old.${q(c)})`).join(`||','||`);
  return `
    DROP TRIGGER IF EXISTS temp.undo_${table}_i;
    DROP TRIGGER IF EXISTS temp.undo_${table}_u;
    DROP TRIGGER IF EXISTS temp.undo_${table}_d;
    CREATE TEMP TRIGGER undo_${table}_i AFTER INSERT ON main.${t} BEGIN
      INSERT INTO undolog(sql) VALUES (${lit(`DELETE FROM ${t} WHERE rowid=`)}||new.rowid);
    END;
    CREATE TEMP TRIGGER undo_${table}_u AFTER UPDATE ON main.${t} BEGIN
      INSERT INTO undolog(sql) VALUES (${lit(`UPDATE ${t} SET `)}||${set}||${lit(' WHERE rowid=')}||old.rowid);
    END;
    CREATE TEMP TRIGGER undo_${table}_d BEFORE DELETE ON main.${t} BEGIN
      INSERT INTO undolog(sql) VALUES (${lit(`INSERT INTO ${t} (${cols}) VALUES (`)}||old.rowid||','||${vals}||')');
    END;`;
}

/** Da chiamare a ogni apertura del database: i trigger temporanei vivono quanto la connessione. */
export async function installUndo(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('CREATE TEMP TABLE IF NOT EXISTS undolog (seq INTEGER PRIMARY KEY AUTOINCREMENT, sql TEXT NOT NULL);');
  for (const table of TRACKED) {
    const info = await db.getAllAsync<{ name: string }>(`PRAGMA main.table_info(${q(table)})`);
    await db.execAsync(
      undoTriggersSql(
        table,
        info.map((c) => c.name),
      ),
    );
  }
}

/** Inizio di un'azione: si può annullare solo l'ultima, quindi il registro precedente non serve più. */
export async function undoBegin(db: SQLiteDatabase): Promise<number> {
  const r = await db.getFirstAsync<{ m: number | null }>('SELECT MAX(seq) m FROM undolog');
  await db.runAsync('DELETE FROM undolog');
  return r?.m ?? 0;
}

export async function undoMark(db: SQLiteDatabase): Promise<number> {
  const r = await db.getFirstAsync<{ m: number | null }>('SELECT MAX(seq) m FROM undolog');
  return r?.m ?? 0;
}

/** Disfa le scritture registrate nell'intervallo (start, end], dalla più recente. */
export async function undoRange(db: SQLiteDatabase, start: number, end: number): Promise<void> {
  const rows = await db.getAllAsync<{ sql: string }>('SELECT sql FROM undolog WHERE seq > ? AND seq <= ? ORDER BY seq DESC', start, end);
  await db.withTransactionAsync(async () => {
    for (const r of rows) await db.execAsync(r.sql);
  });
  await db.runAsync('DELETE FROM undolog');
}
