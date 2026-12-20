import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { searchBooks, type BookResult } from '@/api/books';
import { insertBook, type NewBook } from '@/db/repo';
import { ManualBookSheet } from '@/features/ManualBookSheet';
import { ResultCard, ResultPreview, type ResultView } from '@/features/results';
import { useSearch } from '@/features/useSearch';
import { useApp } from '@/state/app';
import { Body, Button, Field, H1, IconButton, Row, Screen } from '@/ui/kit';

type Found = BookResult & { localId?: number };

export default function SearchBooks() {
  const params = useLocalSearchParams<{ q?: string }>();
  const { t, theme, db, act, lang, runEnrichment } = useApp();
  const [q, setQ] = useState(params.q ?? '');
  const [preview, setPreview] = useState<Found | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [manual, setManual] = useState(false);
  const search = useSearch(q, async (query: string) => {
    const rs = await searchBooks(query, lang);
    // Segna i risultati già in libreria.
    return Promise.all(
      rs.map(async (r): Promise<Found> => {
        const ex = r.isbn13
          ? await db.getFirstAsync<{ id: number }>('SELECT id FROM books WHERE isbn13 = ? OR source_id = ?', r.isbn13, r.source_id ?? '')
          : await db.getFirstAsync<{ id: number }>('SELECT id FROM books WHERE source_id = ?', r.source_id ?? '');
        return { ...r, localId: ex?.id };
      }),
    );
  });
  const { results, loading, error } = search;

  const add = async (r: Found) => {
    setAdding(r.key);
    try {
      const { key: _key, localId: _l, ...book } = r;
      // Senza copertina (succede coi risultati del catalogo SBN) la cerca l'arricchimento in background.
      const id = await act(t('toast.added', { title: book.title }), () => insertBook(db, { ...book, enriched: book.cover_url ? 1 : 0, status: 'to_read' }));
      if (!book.cover_url) runEnrichment();
      setPreview(null);
      router.replace(`/book/${id}`);
    } finally {
      setAdding(null);
    }
  };

  // Libri che nessuna fonte conosce: copertina e trama le cerca poi l'arricchimento in background.
  const addManual = async (b: NewBook) => {
    const id = await act(t('toast.added', { title: b.title }), () => insertBook(db, { ...b, enriched: 0, status: 'to_read' }));
    setManual(false);
    runEnrichment();
    router.replace(`/book/${id}`);
  };

  const view = (r: Found): ResultView => ({
    title: r.title,
    cover: r.cover_url,
    authors: r.authors ?? [],
    meta: [[r.year, r.publisher].filter(Boolean).join(' · '), r.pages ? t('search.pages', { n: r.pages }) : null],
    description: r.description,
    inLibrary: !!r.localId,
  });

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
          <ResultCard key={r.key} r={view(r)} busy={adding === r.key} onPreview={() => setPreview(r)} onAdd={() => add(r)} />
        ))}
      </View>
      {results && !loading ? <Button kind="secondary" icon="edit" title={t('manual.cta')} onPress={() => setManual(true)} /> : null}
      {manual ? <ManualBookSheet query={q} onClose={() => setManual(false)} onSubmit={addManual} /> : null}
      <ResultPreview
        r={preview ? view(preview) : null}
        onClose={() => setPreview(null)}
        onAdd={() => preview && add(preview)}
        onOpen={() => {
          if (preview?.localId) router.replace(`/book/${preview.localId}`);
        }}
      />
    </Screen>
  );
}
