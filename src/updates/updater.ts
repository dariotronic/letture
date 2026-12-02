import * as Application from 'expo-application';
import { File, Paths } from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';

import { blockedUntil, compareVersions, parseRelease, type Release, type UpdateState } from './logic';

export const REPO = 'dariotronic/letture';

export function installedVersion(): string {
  return Application.nativeApplicationVersion ?? '0.0.0';
}

/**
 * Chiede a GitHub l'ultima release (con ETag) e restituisce il nuovo stato del controllo
 * e la release, solo se è più recente di quella installata.
 */
export async function checkLatestRelease(prev: UpdateState, nowMs: number): Promise<{ state: UpdateState; release: Release | null; ok: boolean }> {
  const headers: Record<string, string> = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  if (prev.etag) headers['If-None-Match'] = prev.etag;
  const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers });
  const state: UpdateState = { ...prev, lastCheck: nowMs, blockedUntil: blockedUntil(res.status, (k) => res.headers.get(k), nowMs) };
  if (res.status === 304) {
    // Niente di nuovo: vale la release già letta.
  } else if (res.ok) {
    state.cached = parseRelease(await res.json());
    state.etag = res.headers.get('etag');
  } else {
    return { state, release: null, ok: false };
  }
  const rel = state.cached;
  return { state, release: rel && compareVersions(rel.version, installedVersion()) > 0 ? rel : null, ok: true };
}

/** Scarica l'APK nella cache con avanzamento. */
export async function downloadApk(rel: Release, onProgress: (written: number, total: number) => void, signal?: AbortSignal): Promise<File> {
  const dest = new File(Paths.cache, `letture-${rel.version}.apk`);
  if (dest.exists) dest.delete();
  return File.downloadFileAsync(rel.apkUrl, dest, {
    idempotent: true,
    signal,
    onProgress: ({ bytesWritten, totalBytes }) => onProgress(bytesWritten, totalBytes > 0 ? totalBytes : rel.apkSize),
  });
}

const FLAG_GRANT_READ_URI_PERMISSION = 0x00000001;
const FLAG_ACTIVITY_NEW_TASK = 0x10000000;

/** Apre l'installer di sistema. Android chiede il permesso "installa app sconosciute" la prima volta. */
export async function installApk(file: File): Promise<void> {
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: file.contentUri,
    type: 'application/vnd.android.package-archive',
    flags: FLAG_GRANT_READ_URI_PERMISSION | FLAG_ACTIVITY_NEW_TASK,
  });
}
