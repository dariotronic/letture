import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { useApp } from '@/state/app';
import { Icon } from '@/ui/Icon';
import { Body, Button, Cover, Row, Serif, Small } from '@/ui/kit';

import { Sheet } from './shelf';

export type ResultView = {
  title: string;
  cover: string | null | undefined;
  authors: string[];
  /** Righe brevi sotto l'autore (anno, editore, volumi…). */
  meta: (string | null | undefined | false)[];
  description?: string | null;
  /** Elemento già in libreria: niente "+", dal modale si apre la sua scheda. */
  inLibrary: boolean;
};

/**
 * Risultato di una ricerca: il "+" aggiunge il titolo, il resto della scheda apre l'anteprima.
 * Così un tocco per sbaglio non aggiunge niente alla libreria.
 */
export function ResultCard({ r, onPreview, onAdd, busy }: { r: ResultView; onPreview: () => void; onAdd: () => void; busy?: boolean }) {
  const { t, theme } = useApp();
  const { colors } = theme;
  const meta = r.meta.filter(Boolean).join(' · ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={r.title}
      accessibilityHint={t('search.previewHint')}
      onPress={onPreview}
      style={({ pressed }) => ({
        flexDirection: 'row',
        gap: 14,
        alignItems: 'center',
        backgroundColor: colors.surface,
        borderRadius: 16,
        padding: 12,
        borderWidth: 1,
        borderColor: colors.border,
        opacity: pressed ? 0.85 : 1,
      })}>
      <Cover uri={r.cover} title={r.title} width={54} />
      <View style={{ flex: 1, gap: 3 }}>
        <Serif numberOfLines={2}>{r.title}</Serif>
        {r.authors.length ? <Small numberOfLines={1}>{r.authors.join(', ')}</Small> : null}
        {meta ? <Small numberOfLines={1}>{meta}</Small> : null}
      </View>
      {r.inLibrary ? (
        <Small style={{ color: colors.primary, width: 64, textAlign: 'right' }}>{t('common.inLibrary')}</Small>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('search.add', { title: r.title })}
          onPress={onAdd}
          disabled={busy}
          hitSlop={8}
          style={({ pressed }) => ({
            width: 44,
            height: 44,
            borderRadius: 22,
            borderWidth: 1.5,
            borderColor: colors.primary,
            backgroundColor: pressed ? colors.tint : 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
          })}>
          {busy ? <ActivityIndicator size="small" color={colors.primary} /> : <Icon name="plus" color={colors.primary} size={20} strokeWidth={2.2} />}
        </Pressable>
      )}
    </Pressable>
  );
}

/** Anteprima di un risultato: copertina grande e qualche informazione, per farsi un'idea prima di aggiungerlo. */
export function ResultPreview({
  r,
  onClose,
  onAdd,
  onOpen,
  loading,
  extra,
}: {
  r: ResultView | null;
  onClose: () => void;
  onAdd: () => void;
  onOpen: () => void;
  /** Dettagli ancora in arrivo (per esempio copertina e autori da GCD). */
  loading?: boolean;
  extra?: ReactNode;
}) {
  const { t, theme } = useApp();
  if (!r) return null;
  const meta = r.meta.filter(Boolean) as string[];
  return (
    <Sheet visible onClose={onClose} title={t('search.preview')}>
      <Row gap={16} style={{ alignItems: 'flex-start' }}>
        <Cover uri={r.cover} title={r.title} width={132} radius={6} />
        <View style={{ flex: 1, gap: 6 }}>
          <Serif style={{ fontSize: 21, lineHeight: 26 }}>{r.title}</Serif>
          {r.authors.length ? (
            <Serif italic style={{ fontSize: 15, color: theme.colors.muted }}>
              {r.authors.join(', ')}
            </Serif>
          ) : null}
          {meta.map((m) => (
            <Small key={m}>{m}</Small>
          ))}
          {loading ? <ActivityIndicator size="small" color={theme.colors.primary} style={{ alignSelf: 'flex-start' }} /> : null}
        </View>
      </Row>
      {extra}
      {r.description ? <Body numberOfLines={14}>{r.description}</Body> : !loading ? <Small>{t('search.noDescription')}</Small> : null}
      {r.inLibrary ? (
        <Button title={t('search.openInLibrary')} onPress={onOpen} />
      ) : (
        <Button icon="plus" title={t('search.addToLibrary')} onPress={onAdd} />
      )}
    </Sheet>
  );
}
