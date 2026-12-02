import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import type { ImportedBook } from '@/import/goodreads';
import { useApp } from '@/state/app';
import { Icon } from '@/ui/Icon';
import { Body, Button, Label, Row, Small } from '@/ui/kit';

import { Sheet } from './shelf';

export type GoodreadsSplit = { books: ImportedBook[]; manga: ImportedBook[] };

/**
 * Anteprima dell'import da Goodreads: mostra i titoli che sembrano manga, già spuntati se
 * l'editore è di manga, e lascia correggere la scelta prima di importare.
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
  const { t, theme } = useApp();
  const { colors } = theme;
  const candidates = rows.filter((r) => r.manga !== 'no');
  const [checked, setChecked] = useState(() => new Set(candidates.filter((r) => r.manga === 'yes').map((r) => r.goodreadsId)));
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const manga = rows.filter((r) => checked.has(r.goodreadsId));
  const books = rows.filter((r) => !checked.has(r.goodreadsId));

  const toggle = (id: string) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <Sheet visible onClose={progress ? () => undefined : onClose} title={t('import.grTitle')}>
      <Body>{t('import.grSummary', { books: books.length, manga: manga.length })}</Body>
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
                    <Small numberOfLines={1}>{[r.authors[0], r.publisher].filter(Boolean).join(' · ')}</Small>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}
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
              await onImport({ books, manga }, (done, total) => setProgress({ done, total }));
            } finally {
              setProgress(null);
            }
          }}
        />
      )}
    </Sheet>
  );
}
