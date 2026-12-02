import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';

import { isIsbn } from '@/api/books';
import { comicDetails, completeComic, gcdWaitMinutes, searchComics, searchGcd, type ComicDetails, type ComicResult } from '@/api/comics';
import { mangaFromIsbn } from '@/api/manga';
import { getComicByGcdId, insertManga, setVolume } from '@/db/repo';
import { ResultCard, ResultPreview, type ResultView } from '@/features/results';
import { useSearch } from '@/features/useSearch';
import { useApp } from '@/state/app';
import { Body, Button, Cover, Field, H1, IconButton, Label, Row, Screen, Small } from '@/ui/kit';

type Found = ComicResult & { localId?: number; isbnSeries?: string; isbnVolume?: number | null };

export default function SearchComics() {
  const { t, theme, db, act, lang } = useApp();
  const { colors } = theme;
  const params = useLocalSearchParams<{ q?: string }>();
  const [q, setQ] = useState(params.q ?? '');
  const [preview, setPreview] = useState<Found | null>(null);
  const [details, setDetails] = useState<{ key: string; d: ComicDetails } | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  // Ricerca su GCD, solo a richiesta: { query cercata, risultati, stato }.
  const [gcd, setGcd] = useState<{ q: string; results: Found[] | null; note: string | null } | null>(null);
  const markLocal = async (r: ComicResult): Promise<Found> => {
    const local = r.gcd_id
      ? await getComicByGcdId(db, r.gcd_id)
      : await db.getFirstAsync<{ id: number }>("SELECT id FROM manga WHERE kind = 'comic' AND gcd_id IS NULL AND title = ? COLLATE NOCASE", r.title);
    return { ...r, localId: local?.id };
  };
  const search = useSearch(q, async (query: string) => {
    // Un ISBN è il codice di un singolo volume: si risale alla serie e al numero.
    const fromIsbn = isIsbn(query) ? await mangaFromIsbn(query) : null;
    if (isIsbn(query) && !fromIsbn) return [];
    const rs = await searchComics(fromIsbn?.series ?? query, lang);
    return Promise.all(rs.map(async (r): Promise<Found> => ({ ...(await markLocal(r)), isbnSeries: fromIsbn?.series, isbnVolume: fromIsbn?.volume })));
  });
  const { results, loading, error, query: dq } = search;
  const isbnInfo = results?.[0]?.isbnSeries ? { series: results[0].isbnSeries, volume: results[0].isbnVolume ?? null } : null;

  // GCD non dà copertina e autori nella ricerca: si chiedono solo per l'anteprima aperta.
  const previewKey = preview?.source === 'gcd' ? preview.key : null;
  const firstIssue = preview?.firstIssue;
  useEffect(() => {
    if (!previewKey) return;
    let alive = true;
    comicDetails(firstIssue).then((d) => alive && setDetails({ key: previewKey, d }));
    return () => {
      alive = false;
    };
  }, [previewKey, firstIssue]);
  const d = details && details.key === preview?.key ? details.d : null;

  const add = async (r: Found) => {
    const vol = r.isbnVolume;
    if (r.localId && !vol) {
      router.replace(`/manga/${r.localId}`);
      return;
    }
    setAdding(r.key);
    try {
      const message = r.localId ? t('toast.volOwned', { n: vol ?? 0 }) : t('toast.added', { title: r.title });
      const data = r.localId ? null : await completeComic(r);
      const id = await act(message, async () => {
        const mid = r.localId ?? (await insertManga(db, { ...data!, status: 'planned' }));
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

  const view = (r: Found, extra?: ComicDetails | null): ResultView => {
    const numbered = r.volumes.filter((v) => v.n !== null).length;
    return {
      title: r.title,
      cover: r.cover_url ?? extra?.cover,
      authors: r.authors?.length ? r.authors : (extra?.authors ?? []),
      meta:
        r.source === 'apple'
          ? [numbered ? t('comics.volumesFound', { n: numbered }) : t('comics.graphicNovel'), r.year_start ? String(r.year_start) : null]
          : [
              [r.year_start ? `${r.year_start}${r.year_end ? `–${r.year_end}` : ''}` : null, r.language?.toUpperCase(), r.format].filter(Boolean).join(' · '),
              r.total_volumes ? t('comics.issues', { n: r.total_volumes }) : null,
              extra?.publisher,
              'Grand Comics Database',
            ],
      description: r.synopsis ?? extra?.synopsis,
      // Con l'ISBN di un volume il "+" segna il volume anche se la serie è già in libreria.
      inLibrary: !!r.localId && !r.isbnVolume,
    };
  };

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <IconButton name="back" label="Indietro" onPress={() => router.back()} />
        <IconButton name="scan" label={t('books.scan')} onPress={() => router.replace({ pathname: '/scan', params: { kind: 'comics' } })} />
      </Row>
      <H1>{t('comics.search')}</H1>
      <Field value={q} onChangeText={setQ} placeholder={t('comics.searchPlaceholder')} autoFocus returnKeyType="search" autoCorrect={false} />
      {loading ? <ActivityIndicator color={colors.primary} /> : null}
      {error ? <Body muted>{t('common.error')}</Body> : null}
      {isbnInfo && !loading ? (
        <Small muted={false}>{isbnInfo.volume ? t('manga.isbnFoundVol', { title: isbnInfo.series, n: isbnInfo.volume }) : t('manga.isbnFound', { title: isbnInfo.series })}</Small>
      ) : null}
      {results && !loading && isIsbn(dq) && !isbnInfo ? <Body muted>{t('manga.isbnNotFound')}</Body> : null}
      {results && results.length === 0 && !loading && !isIsbn(dq) ? <Body muted>{t('search.noResults')}</Body> : null}
      <View style={{ gap: 10 }}>
        {results?.map((r) => (
          <ResultCard key={r.key} r={view(r)} busy={adding === r.key} onPreview={() => setPreview(r)} onAdd={() => add(r)} />
        ))}
      </View>
      {results && !loading && !isIsbn(dq) ? (
        gcd?.q === dq ? (
          <View style={{ gap: 10 }}>
            <Label>Grand Comics Database</Label>
            {!gcd.results && !gcd.note ? <ActivityIndicator color={colors.primary} /> : null}
            {gcd.note ? <Body muted>{gcd.note}</Body> : null}
            {gcd.results?.length === 0 ? <Body muted>{t('search.noResults')}</Body> : null}
            {gcd.results?.map((r) => (
              <ResultCard key={r.key} r={view(r)} busy={adding === r.key} onPreview={() => setPreview(r)} onAdd={() => add(r)} />
            ))}
          </View>
        ) : (
          <View style={{ gap: 8 }}>
            <Small>{t('comics.gcdHint')}</Small>
            <Button
              kind="secondary"
              small
              icon="search"
              title={t('comics.gcdSearch')}
              onPress={async () => {
                const query = dq;
                const wait = gcdWaitMinutes();
                if (wait) {
                  setGcd({ q: query, results: null, note: t('comics.gcdWait', { n: wait }) });
                  return;
                }
                setGcd({ q: query, results: null, note: null });
                try {
                  const rs = await Promise.all((await searchGcd(query, lang)).map(markLocal));
                  setGcd({ q: query, results: rs, note: null });
                } catch {
                  const w = gcdWaitMinutes();
                  setGcd({ q: query, results: null, note: w ? t('comics.gcdWait', { n: w }) : t('common.error') });
                }
              }}
            />
          </View>
        )
      ) : null}
      <ResultPreview
        r={preview ? view(preview, d) : null}
        loading={preview?.source === 'gcd' && !d}
        onClose={() => setPreview(null)}
        onAdd={() => preview && add(preview)}
        onOpen={() => {
          if (preview?.localId) router.replace(`/manga/${preview.localId}`);
        }}
        extra={
          preview && preview.volumes.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
              {preview.volumes.map((v, i) => (
                <View key={`${v.n}-${i}`} style={{ width: 64, gap: 4 }}>
                  <Cover uri={v.cover} title={v.title} width={64} />
                  <Small numberOfLines={1} style={{ fontSize: 11 }}>
                    {v.n ? t('home.volumeN', { n: v.n }) : v.title}
                  </Small>
                </View>
              ))}
            </ScrollView>
          ) : null
        }
      />
    </Screen>
  );
}
