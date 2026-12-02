export class HttpError extends Error {
  constructor(public status: number, url: string) {
    super(`HTTP ${status} ${url}`);
  }
}

export async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { Accept: 'application/json', ...(init?.headers ?? {}) } });
  if (!res.ok) throw new HttpError(res.status, url);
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
            await sleep(1000 * (attempt + 1));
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
