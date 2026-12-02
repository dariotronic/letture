import { compareVersions, parseRelease, releaseBullets, throttle } from '../logic';

describe('throttle', () => {
  const now = 10_000_000;
  it('consente al massimo 5 controlli in un’ora', () => {
    const four = [now - 1000, now - 2000, now - 3000, now - 4000];
    expect(throttle(four, now).allowed).toBe(true);
    expect(throttle([...four, now - 5000], now).allowed).toBe(false);
  });
  it('dimentica i controlli più vecchi di un’ora', () => {
    const old = [1, 2, 3, 4, 5].map((i) => now - 60 * 60 * 1000 - i);
    const r = throttle(old, now);
    expect(r.allowed).toBe(true);
    expect(r.recent).toEqual([]);
  });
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
