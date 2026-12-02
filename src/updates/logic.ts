export const MAX_CHECKS_PER_HOUR = 5;
const HOUR = 60 * 60 * 1000;

/** Tiene solo i controlli dell'ultima ora e dice se se ne può fare un altro. */
export function throttle(checks: number[], nowMs: number): { allowed: boolean; recent: number[] } {
  const recent = checks.filter((t) => nowMs - t < HOUR && t <= nowMs);
  return { allowed: recent.length < MAX_CHECKS_PER_HOUR, recent };
}

/** Confronto semver semplice ("v1.10.0" > "1.9.3"). Ritorna >0 se a è più recente di b. */
export function compareVersions(a: string, b: string): number {
  const pa = a.replace(/^v/, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
  const pb = b.replace(/^v/, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0);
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
    .map((l) => l.replace(/^[-*]\s+/, '').replace(/\s*\(\[?[0-9a-f]{7,}\]?.*\)\s*$/, '').replace(/\*\*/g, ''))
    .slice(0, max);
}
