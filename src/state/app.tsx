import { getLocales } from 'expo-localization';
import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, useColorScheme } from 'react-native';

import { enrichBook, findCover } from '@/api/books';
import { fetchMangaByMalId } from '@/api/manga';
import { getSetting, setSetting, updateBook, updateManga, getManga } from '@/db/repo';
import type { Book } from '@/db/types';
import { undoBegin, undoMark, undoRange } from '@/db/undo';
import { cleanupCustomCovers } from '@/features/customCover';
import { STRINGS, format, type Lang, type StringKey } from '@/i18n/strings';
import { buildTheme, DEFAULT_SEED, type Seed, type Theme } from '@/theme/buildTheme';
import { showToast } from '@/ui/toast';
import { canCheck, EMPTY_UPDATE_STATE, type Release, type UpdateState } from '@/updates/logic';
import { checkLatestRelease } from '@/updates/updater';

export type ThemeMode = 'system' | 'light' | 'dark';
export type Favorite = { type: 'book' | 'comic' | 'manga'; title: string; author: string | null; cover: string | null };
export type StoredPalette = Seed & { swatches: string[] };
/** Sezioni visibili: spegnerne una la toglie dalla barra in basso, i dati restano. */
export type Sections = { books: boolean; comics: boolean; manga: boolean };
export const ALL_SECTIONS: Sections = { books: true, comics: true, manga: true };

type Settings = {
  ready: boolean;
  onboarded: boolean;
  name: string;
  lang: Lang;
  themeMode: ThemeMode;
  palette: StoredPalette | null;
  favorite: Favorite | null;
  /** Foto profilo (file locale) o null per l'iniziale del nome. */
  avatar: string | null;
  sections: Sections;
  updateState: UpdateState;
};

export type UpdateCheck = { result: 'newer' | 'none' | 'error' } | { result: 'wait'; waitMs: number };

type Ctx = Settings & {
  db: SQLiteDatabase;
  theme: Theme;
  t: (key: StringKey, params?: Record<string, string | number>) => string;
  update: (patch: Partial<Omit<Settings, 'ready'>>) => Promise<void>;
  /** Contatore che cambia a ogni modifica dei dati: le schermate lo usano per ricaricare. */
  dataVersion: number;
  bump: () => void;
  /**
   * Esegue un'azione dell'utente che modifica i dati e mostra un toast con "Annulla".
   * Il messaggio può dipendere dal risultato. Se l'azione fallisce, l'errore passa al chiamante.
   */
  act: <T>(message: string | ((result: T) => string), fn: () => Promise<T>) => Promise<T>;
  release: Release | null;
  checkForUpdate: (manual?: boolean) => Promise<UpdateCheck>;
  enrichment: { done: number; total: number } | null;
  runEnrichment: () => void;
  /** Cerca la copertina solo per i libri che non ce l'hanno; restituisce quante ne ha trovate. */
  runCoverSearch: () => Promise<{ found: number; total: number } | null>;
};

const AppCtx = createContext<Ctx | null>(null);

const KEYS: (keyof Omit<Settings, 'ready'>)[] = ['onboarded', 'name', 'lang', 'themeMode', 'palette', 'favorite', 'avatar', 'sections', 'updateState'];

function deviceLang(): Lang {
  return getLocales()[0]?.languageCode === 'it' ? 'it' : 'en';
}

export function AppProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const system = useColorScheme();
  const [s, setS] = useState<Settings>({
    ready: false,
    onboarded: false,
    name: '',
    lang: deviceLang(),
    themeMode: 'system',
    palette: null,
    favorite: null,
    avatar: null,
    sections: ALL_SECTIONS,
    updateState: EMPTY_UPDATE_STATE,
  });
  const [dataVersion, setDataVersion] = useState(0);
  const [release, setRelease] = useState<Release | null>(null);
  const [enrichment, setEnrichment] = useState<{ done: number; total: number } | null>(null);
  const enriching = useRef(false);
  const updateRef = useRef<UpdateState>(EMPTY_UPDATE_STATE);
  const checking = useRef(false);
  const langRef = useRef<Lang>(deviceLang());

  useEffect(() => {
    (async () => {
      const loaded: Partial<Settings> = {};
      for (const k of KEYS) {
        const v = await getSetting<unknown>(db, k, undefined);
        if (v !== undefined) (loaded as Record<string, unknown>)[k] = v;
      }
      updateRef.current = { ...EMPTY_UPDATE_STATE, ...((loaded.updateState as UpdateState | undefined) ?? {}) };
      loaded.updateState = updateRef.current;
      if (loaded.lang) langRef.current = loaded.lang as Lang;
      loaded.sections = { ...ALL_SECTIONS, ...((loaded.sections as Partial<Sections> | undefined) ?? {}) };
      setS((prev) => ({ ...prev, ...loaded, ready: true }));
      // Copertine e foto non più usate (anche quelle tenute per poter annullare un'eliminazione).
      cleanupCustomCovers(db).catch(() => undefined);
    })();
  }, [db]);

  const update = useCallback(
    async (patch: Partial<Omit<Settings, 'ready'>>) => {
      if (patch.lang) langRef.current = patch.lang;
      setS((prev) => ({ ...prev, ...patch }));
      for (const [k, v] of Object.entries(patch)) await setSetting(db, k, v);
    },
    [db],
  );

  const bump = useCallback(() => setDataVersion((v) => v + 1), []);

  const act = useCallback(
    async <T,>(message: string | ((result: T) => string), fn: () => Promise<T>): Promise<T> => {
      const start = await undoBegin(db);
      const result = await fn();
      const end = await undoMark(db);
      bump();
      const text = typeof message === 'function' ? message(result) : message;
      showToast(text, {
        undo:
          end > start
            ? async () => {
                await undoRange(db, start, end);
                bump();
                showToast(STRINGS[langRef.current]['toast.undone']);
              }
            : undefined,
      });
      return result;
    },
    [db, bump],
  );

  const dark = s.themeMode === 'system' ? system === 'dark' : s.themeMode === 'dark';
  const theme = useMemo(() => buildTheme(s.palette ?? DEFAULT_SEED, dark), [s.palette, dark]);

  const t = useCallback((key: StringKey, params?: Record<string, string | number>) => format(STRINGS[s.lang][key] ?? key, params), [s.lang]);

  const checkForUpdate = useCallback(
    async (manual = false): Promise<UpdateCheck> => {
      if (__DEV__ && !manual) return { result: 'none' };
      if (checking.current) return { result: 'wait', waitMs: 0 };
      const nowMs = Date.now();
      const can = canCheck(updateRef.current, nowMs, manual);
      if (!can.ok) return manual ? { result: 'wait', waitMs: can.waitMs } : { result: 'none' };
      checking.current = true;
      try {
        const r = await checkLatestRelease(updateRef.current, nowMs);
        updateRef.current = r.state;
        await update({ updateState: r.state });
        if (!r.ok) return r.state.blockedUntil ? { result: 'wait', waitMs: r.state.blockedUntil - nowMs } : { result: 'error' };
        setRelease(r.release);
        return { result: r.release ? 'newer' : 'none' };
      } catch {
        return { result: 'error' };
      } finally {
        checking.current = false;
      }
    },
    [update],
  );

  // Controllo all'apertura e al ritorno in primo piano, nei limiti chiesti da GitHub.
  useEffect(() => {
    if (!s.ready) return;
    checkForUpdate();
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') checkForUpdate();
    });
    return () => sub.remove();
  }, [s.ready, checkForUpdate]);

  const runEnrichment = useCallback(async () => {
    if (enriching.current) return;
    enriching.current = true;
    try {
      type Pending = { id: number; title: string; authors: string; isbn: string | null; isbn13: string | null; pages: number | null; language: string | null; description: string | null };
      const books = await db.getAllAsync<Pending>(
        'SELECT id, title, authors, isbn, isbn13, pages, language, description FROM books WHERE enriched = 0',
      );
      const manga = await db.getAllAsync<{ id: number; mal_id: number }>('SELECT id, mal_id FROM manga WHERE enriched = 0 AND mal_id IS NOT NULL');
      const total = books.length + manga.length;
      if (total === 0) return;
      let done = 0;
      setEnrichment({ done, total });
      for (const m of manga) {
        const r = await fetchMangaByMalId(m.mal_id).catch(() => null);
        const cur = await getManga(db, m.id);
        if (r && cur) {
          await updateManga(db, m.id, {
            ...r,
            title: cur.title || r.title,
            // MAL conosce il numero di volumi anche per serie in pausa: tiene il più alto.
            total_volumes: Math.max(cur.total_volumes, r.total_volumes ?? 0),
            total_chapters: Math.max(cur.total_chapters, r.total_chapters ?? 0),
            status: cur.status,
            rating: cur.rating,
            enriched: 1,
          });
        } else if (cur) await updateManga(db, m.id, { enriched: 1 });
        setEnrichment({ done: ++done, total });
        if (done % 3 === 0) bump();
      }
      for (const b of books) {
        const authors = JSON.parse(b.authors || '[]') as string[];
        const patch: Partial<Book> = await enrichBook({ title: b.title, authors, isbn: b.isbn, isbn13: b.isbn13 }).catch(() => ({}));
        // Completa soltanto: pagine, lingua e trama già note (importate o scritte a mano) restano.
        if (b.pages) delete patch.pages;
        if (b.language) delete patch.language;
        if (b.description) delete patch.description;
        await updateBook(db, b.id, { ...patch, enriched: 1 });
        setEnrichment({ done: ++done, total });
        if (done % 3 === 0) bump();
      }
    } finally {
      enriching.current = false;
      setEnrichment(null);
      bump();
    }
  }, [db, bump]);

  const runCoverSearch = useCallback(async () => {
    if (enriching.current) return null;
    enriching.current = true;
    let found = 0;
    try {
      // Esclude le copertine scelte a mano (file locali) e quelle che esistono già.
      const books = await db.getAllAsync<{ id: number; title: string; authors: string; isbn: string | null; isbn13: string | null }>(
        `SELECT id, title, authors, isbn, isbn13 FROM books WHERE cover_url IS NULL OR cover_url = '' OR cover_url LIKE '%default=false%'`,
      );
      const total = books.length;
      if (total === 0) return { found: 0, total: 0 };
      let done = 0;
      setEnrichment({ done, total });
      for (const b of books) {
        const authors = JSON.parse(b.authors || '[]') as string[];
        const url = await findCover({ title: b.title, authors, isbn: b.isbn, isbn13: b.isbn13 }).catch(() => null);
        if (url) {
          found++;
          await updateBook(db, b.id, { cover_url: url });
        }
        setEnrichment({ done: ++done, total });
        if (done % 3 === 0) bump();
      }
      return { found, total };
    } finally {
      enriching.current = false;
      setEnrichment(null);
      bump();
    }
  }, [db, bump]);

  useEffect(() => {
    if (s.ready && s.onboarded) runEnrichment();
  }, [s.ready, s.onboarded, runEnrichment]);

  const value = useMemo<Ctx>(
    () => ({ ...s, db, theme, t, update, dataVersion, bump, act, release, checkForUpdate, enrichment, runEnrichment, runCoverSearch }),
    [s, db, theme, t, update, dataVersion, bump, act, release, checkForUpdate, enrichment, runEnrichment, runCoverSearch],
  );
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp(): Ctx {
  const c = useContext(AppCtx);
  if (!c) throw new Error('useApp fuori da AppProvider');
  return c;
}

export const useTheme = () => useApp().theme;
export const useT = () => useApp().t;

/** Esegue una query asincrona e la ripete quando i dati cambiano o la schermata torna in primo piano. */
export function useData<T>(fn: (db: SQLiteDatabase) => Promise<T>, deps: unknown[] = []): { data: T | undefined; reload: () => void } {
  const { db, dataVersion } = useApp();
  const [data, setData] = useState<T>();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    fn(db).then((d) => alive && setData(d));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, dataVersion, tick, ...deps]);
  return { data, reload: () => setTick((x) => x + 1) };
}
