export class HttpError extends Error {
  constructor(
    public status: number,
    url: string,
    /** Secondi da aspettare, se il server lo ha detto (Retry-After). */
    public retryAfter: number | null = null,
  ) {
    super(`HTTP ${status} ${url}`);
  }
}

export async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { Accept: 'application/json', ...(init?.headers ?? {}) } });
  if (!res.ok) {
    const ra = parseInt(res.headers.get('retry-after') ?? '', 10);
    throw new HttpError(res.status, url, Number.isFinite(ra) ? ra : null);
  }
  return (await res.json()) as T;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Coda seriale con intervallo minimo tra le richieste e ritentativi su 429/5xx. */
export function rateLimited(minIntervalMs: number) {
  let chain: Promise<unknown> = Promise.resolve();
  let last = 0;
  return function run<T>(fn: () => Promise<T>): Promise<T> {
    const next = chain.then(async () => {
      for (let attempt = 0; ; attempt++) {
        const wait = last + minIntervalMs - Date.now();
        if (wait > 0) await sleep(wait);
        last = Date.now();
        try {
          return await fn();
        } catch (e) {
          const status = e instanceof HttpError ? e.status : 0;
          if (attempt < 3 && (status === 429 || status >= 500)) {
            // Il server dice quanto aspettare (AniList lo fa sempre col 429): si rispetta, fino a un minuto.
            const ra = e instanceof HttpError && e.retryAfter ? Math.min(60, e.retryAfter) * 1000 : 0;
            await sleep(Math.max(ra, 1000 * (attempt + 1)));
            continue;
          }
          throw e;
        }
      }
    });
    chain = next.catch(() => undefined);
    return next;
  };
}
