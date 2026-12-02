import { getLocales } from 'expo-localization';
import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, useColorScheme } from 'react-native';

import { enrichBook, findCover, setGoogleBooksKey } from '@/api/books';
import { fetchMangaByMalId } from '@/api/manga';
import { getSetting, setSetting, updateBook, updateManga, getManga } from '@/db/repo';
import { STRINGS, format, type Lang, type StringKey } from '@/i18n/strings';
import { buildTheme, DEFAULT_SEED, type Seed, type Theme } from '@/theme/buildTheme';
import { throttle } from '@/updates/logic';
import type { Release } from '@/updates/logic';
import { fetchNewerRelease } from '@/updates/updater';

export type ThemeMode = 'system' | 'light' | 'dark';
export type Favorite = { type: 'book' | 'manga'; title: string; author: string | null; cover: string | null };
export type StoredPalette = Seed & { swatches: string[] };

type Settings = {
  ready: boolean;
  onboarded: boolean;
  name: string;
  lang: Lang;
  themeMode: ThemeMode;
  palette: StoredPalette | null;
  favorite: Favorite | null;
  updateChecks: number[];
  /** Chiave Google Books inserita dall'utente (facoltativa). */
  googleBooksKey: string | null;
};

type Ctx = Settings & {
  db: SQLiteDatabase;
  theme: Theme;
  t: (key: StringKey, params?: Record<string, string | number>) => string;
  update: (patch: Partial<Omit<Settings, 'ready'>>) => Promise<void>;
  /** Contatore che cambia a ogni modifica dei dati: le schermate lo usano per ricaricare. */
  dataVersion: number;
  bump: () => void;
  release: Release | null;
  checkForUpdate: (manual?: boolean) => Promise<'newer' | 'none' | 'throttled' | 'error'>;
  enrichment: { done: number; total: number } | null;
  runEnrichment: () => void;
  /** Cerca la copertina solo per i libri che non ce l'hanno; restituisce quante ne ha trovate. */
  runCoverSearch: () => Promise<{ found: number; total: number } | null>;
};

const AppCtx = createContext<Ctx | null>(null);

const KEYS: (keyof Omit<Settings, 'ready'>)[] = ['onboarded', 'name', 'lang', 'themeMode', 'palette', 'favorite', 'updateChecks', 'googleBooksKey'];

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
    updateChecks: [],
    googleBooksKey: null,
  });
  const [dataVersion, setDataVersion] = useState(0);
  const [release, setRelease] = useState<Release | null>(null);
  const [enrichment, setEnrichment] = useState<{ done: number; total: number } | null>(null);
  const enriching = useRef(false);
  const checksRef = useRef<number[]>([]);

  useEffect(() => {
    (async () => {
      const loaded: Partial<Settings> = {};
      for (const k of KEYS) {
        const v = await getSetting<unknown>(db, k, undefined);
        if (v !== undefined) (loaded as Record<string, unknown>)[k] = v;
      }
      checksRef.current = (loaded.updateChecks as number[]) ?? [];
      setGoogleBooksKey((loaded.googleBooksKey as string | null) ?? null);
      setS((prev) => ({ ...prev, ...loaded, ready: true }));
    })();
  }, [db]);

  const update = useCallback(
    async (patch: Partial<Omit<Settings, 'ready'>>) => {
      if ('googleBooksKey' in patch) setGoogleBooksKey(patch.googleBooksKey ?? null);
      setS((prev) => ({ ...prev, ...patch }));
      for (const [k, v] of Object.entries(patch)) await setSetting(db, k, v);
    },
    [db],
  );

  const bump = useCallback(() => setDataVersion((v) => v + 1), []);

  const dark = s.themeMode === 'system' ? system === 'dark' : s.themeMode === 'dark';
  const theme = useMemo(() => buildTheme(s.palette ?? DEFAULT_SEED, dark), [s.palette, dark]);

  const t = useCallback(
    (key: StringKey, params?: Record<string, string | number>) => format(STRINGS[s.lang][key] ?? key, params),
    [s.lang],
  );

  const checkForUpdate = useCallback(
    async (manual = false): Promise<'newer' | 'none' | 'throttled' | 'error'> => {
      if (__DEV__ && !manual) return 'none';
      const nowMs = Date.now();
      const { allowed, recent } = throttle(checksRef.current, nowMs);
      if (!allowed) return 'throttled';
      checksRef.current = [...recent, nowMs];
      await update({ updateChecks: checksRef.current });
      try {
        const rel = await fetchNewerRelease();
        setRelease(rel);
        return rel ? 'newer' : 'none';
      } catch {
        return 'error';
      }
    },
    [update],
  );

  // Controllo all'apertura e al ritorno in primo piano (il limite di 5/ora vale per entrambi).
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
      const books = await db.getAllAsync<{ id: number; title: string; authors: string; isbn: string | null; isbn13: string | null }>(
        'SELECT id, title, authors, isbn, isbn13 FROM books WHERE enriched = 0',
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
        const patch = await enrichBook({ title: b.title, authors, isbn: b.isbn, isbn13: b.isbn13 }).catch(() => ({}));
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
    () => ({ ...s, db, theme, t, update, dataVersion, bump, release, checkForUpdate, enrichment, runEnrichment, runCoverSearch }),
    [s, db, theme, t, update, dataVersion, bump, release, checkForUpdate, enrichment, runEnrichment, runCoverSearch],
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
