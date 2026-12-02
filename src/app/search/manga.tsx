import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { isIsbn } from '@/api/books';
import { mangaFromIsbn, searchManga, type MangaResult } from '@/api/manga';
import { getMangaByMalId, insertManga, setVolume } from '@/db/repo';
import { ResultCard, ResultPreview, type ResultView } from '@/features/results';
import { useSearch } from '@/features/useSearch';
import { useApp } from '@/state/app';
import { Body, Field, H1, IconButton, Row, Screen, Small } from '@/ui/kit';

type Found = MangaResult & { localId?: number; isbnSeries?: string; isbnVolume?: number | null };

export default function SearchManga() {
  const { t, theme, db, act } = useApp();
  const { colors } = theme;
  const params = useLocalSearchParams<{ q?: string }>();
  const [q, setQ] = useState(params.q ?? '');
  const [preview, setPreview] = useState<Found | null>(null);
  const [adding, setAdding] = useState<number | null>(null);
  const search = useSearch(q, async (query: string) => {
    // Un ISBN è il codice di un singolo volume: si risale alla serie e al numero.
    const fromIsbn = isIsbn(query) ? await mangaFromIsbn(query) : null;
    if (isIsbn(query) && !fromIsbn) return [];
    const rs = await searchManga(fromIsbn?.series ?? query);
    return Promise.all(
      rs.map(
        async (r): Promise<Found> => ({
          ...r,
          localId: r.mal_id ? (await getMangaByMalId(db, r.mal_id))?.id : undefined,
          isbnSeries: fromIsbn?.series,
          isbnVolume: fromIsbn?.volume,
        }),
      ),
    );
  });
  const { results, loading, error, query: dq } = search;
  const isbnInfo = results?.[0]?.isbnSeries ? { series: results[0].isbnSeries, volume: results[0].isbnVolume ?? null } : null;

  const add = async (r: Found, i: number) => {
    const vol = r.isbnVolume;
    if (r.localId && !vol) {
      router.replace(`/manga/${r.localId}`);
      return;
    }
    setAdding(i);
    try {
      const message = r.localId ? t('toast.volOwned', { n: vol ?? 0 }) : t('toast.added', { title: r.title });
      const id = await act(message, async () => {
        let mid = r.localId;
        if (!mid) {
          const { type: _type, localId: _l, isbnVolume: _v, isbnSeries: _s, ...m } = r;
          mid = await insertManga(db, { ...m, status: 'planned', enriched: 1 });
        }
        // Chi scansiona il codice di un volume ce l'ha in mano: lo segna come posseduto.
        if (vol) await setVolume(db, mid, vol, { owned: true });
        return mid;
      });
      setPreview(null);
      router.replace(`/manga/${id}`);
    } finally {
      setAdding(null);
    }
  };

  const pub = (s: string | null | undefined) => (s ? t(`manga.pub.${s}` as 'manga.pub.ongoing') : null);
  const view = (r: Found): ResultView => ({
    title: r.title,
    cover: r.cover_url,
    authors: r.authors ?? [],
    meta: [
      [
        r.year_start ? `${r.year_start}${r.year_end ? `–${r.year_end}` : ''}` : null,
        r.total_volumes ? `${r.total_volumes} vol.` : null,
        pub(r.pub_status),
        r.type && r.type !== 'Manga' ? r.type : null,
      ]
        .filter(Boolean)
        .join(' · '),
      r.title_en && r.title_en !== r.title ? r.title_en : null,
    ],
    description: r.synopsis,
    // Con l'ISBN di un volume il "+" segna il volume anche se la serie è già in libreria.
    inLibrary: !!r.localId && !r.isbnVolume,
  });

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <IconButton name="back" label="Indietro" onPress={() => router.back()} />
        <IconButton name="scan" label={t('books.scan')} onPress={() => router.replace({ pathname: '/scan', params: { kind: 'manga' } })} />
      </Row>
      <H1>{t('manga.search')}</H1>
      <Field value={q} onChangeText={setQ} placeholder={t('manga.searchPlaceholder')} autoFocus returnKeyType="search" autoCorrect={false} />
      {loading ? <ActivityIndicator color={colors.primary} /> : null}
      {error ? <Body muted>{t('common.error')}</Body> : null}
      {isbnInfo && !loading ? (
        <Small muted={false}>{isbnInfo.volume ? t('manga.isbnFoundVol', { title: isbnInfo.series, n: isbnInfo.volume }) : t('manga.isbnFound', { title: isbnInfo.series })}</Small>
      ) : null}
      {results && !loading && isIsbn(dq) && !isbnInfo ? <Body muted>{t('manga.isbnNotFound')}</Body> : null}
      {results && !loading && !isIsbn(dq) ? <Small>{t('manga.results', { n: results.length, q: dq })}</Small> : null}
      <View style={{ gap: 10 }}>
        {results?.map((r, i) => (
          <ResultCard key={`${r.mal_id ?? 'x'}-${i}`} r={view(r)} busy={adding === i} onPreview={() => setPreview(r)} onAdd={() => add(r, i)} />
        ))}
      </View>
      <ResultPreview
        r={preview ? view(preview) : null}
        onClose={() => setPreview(null)}
        onAdd={() => preview && add(preview, -1)}
        onOpen={() => {
          if (preview?.localId) router.replace(`/manga/${preview.localId}`);
        }}
      />
    </Screen>
  );
}
