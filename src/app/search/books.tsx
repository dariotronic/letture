import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { searchBooks, type BookResult } from '@/api/books';
import { insertBook } from '@/db/repo';
import { useSearch } from '@/features/useSearch';
import { useApp } from '@/state/app';
import { Icon } from '@/ui/Icon';
import { Body, Cover, Field, H1, IconButton, Row, Screen, Serif, Small } from '@/ui/kit';

export default function SearchBooks() {
  const params = useLocalSearchParams<{ q?: string }>();
  const { t, theme, db, act } = useApp();
  const [q, setQ] = useState(params.q ?? '');
  const search = useSearch(q, async (query: string) => {
    const rs = await searchBooks(query);
    // Segna i risultati già in libreria.
    return Promise.all(
      rs.map(async (r): Promise<BookResult & { localId?: number }> => {
        const ex = r.isbn13
          ? await db.getFirstAsync<{ id: number }>('SELECT id FROM books WHERE isbn13 = ? OR source_id = ?', r.isbn13, r.source_id ?? '')
          : await db.getFirstAsync<{ id: number }>('SELECT id FROM books WHERE source_id = ?', r.source_id ?? '');
        return { ...r, localId: ex?.id };
      }),
    );
  });
  const { results, loading, error } = search;

  const add = async (r: BookResult) => {
    const { key: _key, ...book } = r;
    const id = await act(t('toast.added', { title: book.title }), () => insertBook(db, { ...book, enriched: 1, status: 'to_read' }));
    router.replace(`/book/${id}`);
  };

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <IconButton name="back" label="Indietro" onPress={() => router.back()} />
        <IconButton name="scan" label={t('books.scan')} onPress={() => router.replace('/scan')} />
      </Row>
      <H1>{t('books.search')}</H1>
      <Field value={q} onChangeText={setQ} placeholder={t('books.searchPlaceholder')} autoFocus returnKeyType="search" autoCorrect={false} />
      {loading ? <ActivityIndicator color={theme.colors.primary} /> : null}
      {error ? <Body muted>{t('common.error')}</Body> : null}
      {results && results.length === 0 && !loading ? <Body muted>{t('search.noResults')}</Body> : null}
      <View style={{ gap: 10 }}>
        {results?.map((r) => (
          <Pressable
            key={r.key}
            accessibilityRole="button"
            accessibilityLabel={r.title}
            onPress={() => (r.localId ? router.replace(`/book/${r.localId}`) : add(r))}
            style={{
              flexDirection: 'row',
              gap: 14,
              alignItems: 'center',
              backgroundColor: theme.colors.surface,
              borderRadius: 16,
              padding: 12,
              borderWidth: 1,
              borderColor: theme.colors.border,
            }}>
            <Cover uri={r.cover_url} title={r.title} width={52} />
            <View style={{ flex: 1, gap: 3 }}>
              <Serif numberOfLines={2}>{r.title}</Serif>
              <Small numberOfLines={1}>{(r.authors ?? []).join(', ')}</Small>
              <Small numberOfLines={1}>{[r.year, r.publisher, r.pages ? `${r.pages} p.` : null].filter(Boolean).join(' · ')}</Small>
            </View>
            {r.localId ? (
              <Small style={{ color: theme.colors.primary, width: 64, textAlign: 'right' }}>{t('common.inLibrary')}</Small>
            ) : (
              <View style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="plus" color={theme.colors.primary} size={20} strokeWidth={2.2} />
              </View>
            )}
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}
