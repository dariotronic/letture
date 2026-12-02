/**
 * Controllo aggiornamenti su GitHub senza un tetto fisso, ma rispettando le regole di GitHub:
 * richieste condizionali con ETag (una risposta 304 non pesa sul limite di 60 richieste/ora per IP),
 * nessuna richiesta finché GitHub chiede di aspettare (Retry-After o X-RateLimit-Remaining a 0),
 * e al più un controllo automatico al minuto, così aprire e chiudere l'app non fa raffiche di richieste.
 */
export const MIN_AUTO_INTERVAL = 60 * 1000;

export type UpdateState = {
  etag: string | null;
  /** Ultima release letta, riusata quando GitHub risponde 304. */
  cached: Release | null;
  lastCheck: number | null;
  /** Fino a quando GitHub ha chiesto di non fare richieste. */
  blockedUntil: number | null;
};

export const EMPTY_UPDATE_STATE: UpdateState = { etag: null, cached: null, lastCheck: null, blockedUntil: null };

export function canCheck(s: UpdateState, nowMs: number, manual: boolean): { ok: true } | { ok: false; waitMs: number } {
  if (s.blockedUntil && nowMs < s.blockedUntil) return { ok: false, waitMs: s.blockedUntil - nowMs };
  if (!manual && s.lastCheck && nowMs - s.lastCheck < MIN_AUTO_INTERVAL && nowMs >= s.lastCheck) return { ok: false, waitMs: s.lastCheck + MIN_AUTO_INTERVAL - nowMs };
  return { ok: true };
}

/** Da quando si può tornare a chiedere, secondo gli header di risposta di GitHub (null = subito). */
export function blockedUntil(status: number, header: (name: string) => string | null, nowMs: number): number | null {
  const retryAfter = parseInt(header('retry-after') ?? '', 10);
  if (Number.isFinite(retryAfter) && retryAfter > 0) return nowMs + retryAfter * 1000;
  if (header('x-ratelimit-remaining') === '0') {
    const reset = parseInt(header('x-ratelimit-reset') ?? '', 10);
    if (Number.isFinite(reset)) return Math.max(nowMs, reset * 1000);
  }
  // Limite secondario senza indicazioni: GitHub consiglia di aspettare almeno un minuto.
  if (status === 403 || status === 429) return nowMs + 60 * 1000;
  return null;
}

/** Confronto semver semplice ("v1.10.0" > "1.9.3"). Ritorna >0 se a è più recente di b. */
export function compareVersions(a: string, b: string): number {
  const pa = a
    .replace(/^v/, '')
    .split(/[.-]/)
    .map((x) => parseInt(x, 10) || 0);
  const pb = b
    .replace(/^v/, '')
    .split(/[.-]/)
    .map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

export type Release = { version: string; notes: string; apkUrl: string; apkSize: number };

type GhRelease = {
  tag_name: string;
  body: string | null;
  draft: boolean;
  prerelease: boolean;
  assets: { name: string; browser_download_url: string; size: number }[];
};

export function parseRelease(r: GhRelease): Release | null {
  if (r.draft || r.prerelease) return null;
  const apk = r.assets.find((a) => a.name.endsWith('.apk'));
  if (!apk) return null;
  return { version: r.tag_name.replace(/^v/, ''), notes: (r.body ?? '').trim(), apkUrl: apk.browser_download_url, apkSize: apk.size };
}

/** Le note di rilascio arrivano in markdown: tiene solo le voci di elenco, al massimo `max`. */
export function releaseBullets(notes: string, max = 4): string[] {
  return notes
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^[-*]\s+/.test(l))
    .map((l) =>
      l
        .replace(/^[-*]\s+/, '')
        .replace(/\s*\(\[?[0-9a-f]{7,}\]?.*\)\s*$/, '')
        .replace(/\*\*/g, ''),
    )
    .slice(0, max);
}
