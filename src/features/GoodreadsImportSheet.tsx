import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { checkMangaTitles, type MangaCheck } from '@/api/manga';
import type { ImportedBook } from '@/import/goodreads';
import { useApp } from '@/state/app';
import { Icon } from '@/ui/Icon';
import { Body, Button, Label, Row, Small } from '@/ui/kit';

import { Sheet } from './shelf';

export type GoodreadsSplit = { books: ImportedBook[]; manga: ImportedBook[]; comics: ImportedBook[] };

const BATCH = 10;

/**
 * Anteprima dell'import da Goodreads: mostra i titoli che sembrano manga, già spuntati se
 * l'editore è di manga, e lascia correggere la scelta prima di importare.
 * Gli altri titoli vengono cercati su AniList mentre l'anteprima è aperta: quelli trovati
 * compaiono senza spunta, perché anche un romanzo può avere un adattamento manga.
 */
export function GoodreadsImportSheet({
  rows,
  onClose,
  onImport,
}: {
  rows: ImportedBook[];
  onClose: () => void;
  onImport: (split: GoodreadsSplit, onProgress: (done: number, total: number) => void) => Promise<void>;
}) {
  const { t, theme, sections } = useApp();
  const { colors } = theme;
  // Titoli da controllare su AniList, una volta per serie.
  const toCheck = useMemo(() => {
    const bySeries = new Map<string, { title: string; authors: string[]; ids: string[] }>();
    for (const r of rows) {
      if (r.manga !== 'no') continue;
      const key = `${r.mangaSeries.toLowerCase()}|${r.authors[0] ?? ''}`;
      const e = bySeries.get(key) ?? { title: r.mangaSeries, authors: r.authors, ids: [] };
      e.ids.push(r.goodreadsId);
      bySeries.set(key, e);
    }
    return [...bySeries.values()];
  }, [rows]);
  const [ani, setAni] = useState<{ done: number; found: Map<string, MangaCheck>; failed: boolean }>({ done: 0, found: new Map(), failed: false });

  useEffect(() => {
    let alive = true;
    (async () => {
      for (let i = 0; i < toCheck.length && alive; i += BATCH) {
        const batch = toCheck.slice(i, i + BATCH);
        const res = await checkMangaTitles(batch).catch(() => null);
        if (!alive) return;
        if (!res) {
          setAni((prev) => ({ ...prev, failed: true }));
          return;
        }
        setAni((prev) => {
          const found = new Map(prev.found);
          batch.forEach((b, j) => {
            if (res[j] !== 'no') for (const id of b.ids) found.set(id, res[j]);
          });
          return { done: Math.min(toCheck.length, i + BATCH), found, failed: false };
        });
      }
    })();
    return () => {
      alive = false;
    };
  }, [toCheck]);

  const candidates = rows.filter((r) => r.manga !== 'no' || ani.found.has(r.goodreadsId));
  const checking = !ani.failed && ani.done < toCheck.length;
  const [checked, setChecked] = useState(() => new Set(candidates.filter((r) => r.manga === 'yes').map((r) => r.goodreadsId)));
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  // Fumetti riconosciuti dall'editore o dagli scaffali: già spuntati, se la sezione è accesa.
  const comicCandidates = rows.filter((r) => r.comic && r.manga === 'no' && !ani.found.has(r.goodreadsId));
  const [comicChecked, setComicChecked] = useState(() => new Set(sections.comics ? rows.filter((r) => r.comic && r.manga === 'no').map((r) => r.goodreadsId) : []));

  const manga = rows.filter((r) => checked.has(r.goodreadsId));
  const comics = rows.filter((r) => !checked.has(r.goodreadsId) && comicChecked.has(r.goodreadsId));
  const books = rows.filter((r) => !checked.has(r.goodreadsId) && !comicChecked.has(r.goodreadsId));

  const flip = (prev: Set<string>, id: string) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  };
  const toggle = (id: string) => setChecked((prev) => flip(prev, id));
  const toggleComic = (id: string) => setComicChecked((prev) => flip(prev, id));

  return (
    <Sheet visible onClose={progress ? () => undefined : onClose} title={t('import.grTitle')}>
      <Body>
        {t('import.grSummary', { books: books.length, manga: manga.length })}
        {comics.length ? ` ${t('import.grComicsCount', { n: comics.length })}` : ''}
      </Body>
      {candidates.length ? (
        <>
          <Label>{t('import.grMangaFound')}</Label>
          <Small>{t('import.grMangaHint')}</Small>
          <View style={{ backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.border }}>
            {candidates.map((r, i) => {
              const on = checked.has(r.goodreadsId);
              return (
                <Pressable
                  key={r.goodreadsId}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  disabled={!!progress}
                  onPress={() => toggle(r.goodreadsId)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    minHeight: 52,
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                    borderTopWidth: i ? 1 : 0,
                    borderTopColor: colors.border,
                  }}>
                  <View
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 6,
                      borderWidth: 1.5,
                      borderColor: on ? colors.primary : colors.border,
                      backgroundColor: on ? colors.primary : 'transparent',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}>
                    {on ? <Icon name="check" color={colors.onPrimary} size={16} strokeWidth={2.4} /> : null}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Body numberOfLines={2}>{r.title}</Body>
                    <Small numberOfLines={1}>
                      {[
                        r.authors[0],
                        r.publisher,
                        ani.found.get(r.goodreadsId) === 'manga' ? t('import.grOnAnilist') : ani.found.get(r.goodreadsId) === 'title' ? t('import.grOnAnilistTitle') : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Small>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}
      {comicCandidates.length ? (
        <>
          <Label>{t('import.grComicsFound')}</Label>
          <View style={{ backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.border }}>
            {comicCandidates.map((r, i) => (
              <CheckRow
                key={r.goodreadsId}
                on={comicChecked.has(r.goodreadsId) && !checked.has(r.goodreadsId)}
                first={i === 0}
                disabled={!!progress}
                onPress={() => toggleComic(r.goodreadsId)}
                title={r.title}
                subtitle={[r.authors[0], r.publisher].filter(Boolean).join(' · ')}
              />
            ))}
          </View>
        </>
      ) : null}
      {checking && !progress ? (
        <Row gap={10}>
          <ActivityIndicator color={colors.primary} size="small" />
          <Small>{t('import.grChecking', { done: ani.done, total: toCheck.length })}</Small>
        </Row>
      ) : null}
      {ani.failed ? <Small>{t('import.grCheckFailed')}</Small> : null}
      {progress ? (
        <Row gap={10}>
          <ActivityIndicator color={colors.primary} />
          <Small>{t('import.grProgress', progress)}</Small>
        </Row>
      ) : (
        <Button
          title={t('import.confirm')}
          onPress={async () => {
            setProgress({ done: 0, total: 0 });
            try {
              await onImport({ books, manga, comics }, (done, total) => setProgress({ done, total }));
            } finally {
              setProgress(null);
            }
          }}
        />
      )}
    </Sheet>
  );
}

function CheckRow({ on, first, disabled, onPress, title, subtitle }: { on: boolean; first: boolean; disabled: boolean; onPress: () => void; title: string; subtitle: string }) {
  const { theme } = useApp();
  const { colors } = theme;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      disabled={disabled}
      onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 14, paddingVertical: 8, borderTopWidth: first ? 0 : 1, borderTopColor: colors.border }}>
      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: 6,
          borderWidth: 1.5,
          borderColor: on ? colors.primary : colors.border,
          backgroundColor: on ? colors.primary : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
        {on ? <Icon name="check" color={colors.onPrimary} size={16} strokeWidth={2.4} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Body numberOfLines={2}>{title}</Body>
        {subtitle ? <Small numberOfLines={1}>{subtitle}</Small> : null}
      </View>
    </Pressable>
  );
}
