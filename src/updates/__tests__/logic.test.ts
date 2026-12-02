import { blockedUntil, canCheck, compareVersions, EMPTY_UPDATE_STATE, parseRelease, releaseBullets } from '../logic';

describe('canCheck', () => {
  const now = 10_000_000;
  const s = { ...EMPTY_UPDATE_STATE };
  it('non ha un tetto orario', () => {
    expect(canCheck({ ...s, lastCheck: now - 61_000 }, now, false).ok).toBe(true);
    expect(canCheck({ ...s, lastCheck: now - 1000 }, now, true).ok).toBe(true);
  });
  it('evita raffiche di controlli automatici', () => {
    expect(canCheck({ ...s, lastCheck: now - 1000 }, now, false).ok).toBe(false);
  });
  it('aspetta quando GitHub lo chiede, anche per i controlli manuali', () => {
    expect(canCheck({ ...s, blockedUntil: now + 5000 }, now, true)).toEqual({ ok: false, waitMs: 5000 });
  });
});

describe('blockedUntil', () => {
  const now = 1_000_000;
  const h = (m: Record<string, string>) => (k: string) => m[k] ?? null;
  it('rispetta Retry-After', () => expect(blockedUntil(429, h({ 'retry-after': '30' }), now)).toBe(now + 30_000));
  it('aspetta il reset quando le richieste sono finite', () => expect(blockedUntil(403, h({ 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '2000' }), now)).toBe(2_000_000));
  it('un minuto per un limite senza indicazioni', () => expect(blockedUntil(403, h({}), now)).toBe(now + 60_000));
  it('nessun blocco se va tutto bene', () => expect(blockedUntil(200, h({ 'x-ratelimit-remaining': '42' }), now)).toBeNull());
});

describe('compareVersions', () => {
  it('ordina le versioni semantiche', () => {
    expect(compareVersions('v1.10.0', '1.9.3')).toBeGreaterThan(0);
    expect(compareVersions('0.1.0', '0.1.0')).toBe(0);
    expect(compareVersions('0.1.0', '0.2.0')).toBeLessThan(0);
  });
});

describe('parseRelease', () => {
  it('trova l’APK e ignora bozze e pre-release', () => {
    const base = { tag_name: 'v1.4.0', body: '- feat: archivio', draft: false, prerelease: false, assets: [{ name: 'letture-v1.4.0.apk', browser_download_url: 'https://x/a.apk', size: 33 }] };
    expect(parseRelease(base)).toEqual({ version: '1.4.0', notes: '- feat: archivio', apkUrl: 'https://x/a.apk', apkSize: 33 });
    expect(parseRelease({ ...base, draft: true })).toBeNull();
    expect(parseRelease({ ...base, assets: [] })).toBeNull();
  });
  it('estrae le voci delle note', () => {
    expect(releaseBullets('## Novità\n- Statistiche per autore (abc1234)\n* **Fix** ordine volumi\ntesto')).toEqual([
      'Statistiche per autore',
      'Fix ordine volumi',
    ]);
  });
});
