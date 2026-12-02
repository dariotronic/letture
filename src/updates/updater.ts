import * as Application from 'expo-application';
import { File, Paths } from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';

import { getJson } from '@/api/http';

import { compareVersions, parseRelease, type Release } from './logic';

export const REPO = 'dariotronic/letture';

export function installedVersion(): string {
  return Application.nativeApplicationVersion ?? '0.0.0';
}

/** Chiede a GitHub l'ultima release e la restituisce solo se è più recente di quella installata. */
export async function fetchNewerRelease(): Promise<Release | null> {
  const r = await getJson<Parameters<typeof parseRelease>[0]>(`https://api.github.com/repos/${REPO}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json' },
  });
  const rel = parseRelease(r);
  if (!rel) return null;
  return compareVersions(rel.version, installedVersion()) > 0 ? rel : null;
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
