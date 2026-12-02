import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { isIsbn } from '@/api/books';
import { mangaFromIsbn, searchManga, type MangaResult } from '@/api/manga';
import { getMangaByMalId, insertManga, setVolume } from '@/db/repo';
import { useSearch } from '@/features/useSearch';
import { useApp } from '@/state/app';
import { Icon } from '@/ui/Icon';
import { Body, Cover, Field, H1, IconButton, Row, Screen, Serif, Small } from '@/ui/kit';

export default function SearchManga() {
  const { t, theme, db, act } = useApp();
  const { colors } = theme;
  const params = useLocalSearchParams<{ q?: string }>();
  const [q, setQ] = useState(params.q ?? '');
  const search = useSearch(q, async (query: string) => {
    // Un ISBN è il codice di un singolo volume: si risale alla serie e al numero.
    const fromIsbn = isIsbn(query) ? await mangaFromIsbn(query) : null;
    if (isIsbn(query) && !fromIsbn) return [];
    const rs = await searchManga(fromIsbn?.series ?? query);
    return Promise.all(
      rs.map(async (r): Promise<MangaResult & { localId?: number; isbnSeries?: string; isbnVolume?: number | null }> => ({
        ...r,
        localId: r.mal_id ? (await getMangaByMalId(db, r.mal_id))?.id : undefined,
        isbnSeries: fromIsbn?.series,
        isbnVolume: fromIsbn?.volume,
      })),
    );
  });
  const { results, loading, error, query: dq } = search;
  const isbnInfo = results?.[0]?.isbnSeries ? { series: results[0].isbnSeries, volume: results[0].isbnVolume ?? null } : null;

  const open = async (r: MangaResult & { localId?: number; isbnVolume?: number | null }) => {
    const vol = r.isbnVolume;
    if (r.localId && !vol) {
      router.replace(`/manga/${r.localId}`);
      return;
    }
    const message = r.localId ? t('toast.volOwned', { n: vol ?? 0 }) : t('toast.added', { title: r.title });
    const id = await act(message, async () => {
      let mid = r.localId;
      if (!mid) {
        const { type: _type, localId: _l, isbnVolume: _v, ...m } = r;
        mid = await insertManga(db, { ...m, status: 'planned', enriched: 1 });
      }
      // Chi scansiona il codice di un volume ce l'ha in mano: lo segna come posseduto.
      if (vol) await setVolume(db, mid, vol, { owned: true });
      return mid;
    });
    router.replace(`/manga/${id}`);
  };

  const pub = (s: string | null | undefined) => (s ? t(`manga.pub.${s}` as 'manga.pub.ongoing') : null);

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
          <Pressable
            key={`${r.mal_id ?? 'x'}-${i}`}
            accessibilityRole="button"
            accessibilityLabel={r.title}
            onPress={() => open(r)}
            style={{
              flexDirection: 'row',
              gap: 14,
              alignItems: 'center',
              backgroundColor: colors.surface,
              borderRadius: 16,
              padding: 12,
              borderWidth: 1,
              borderColor: colors.border,
            }}>
            <Cover uri={r.cover_url} title={r.title} width={56} />
            <View style={{ flex: 1, gap: 3 }}>
              <Serif numberOfLines={2}>{r.title}</Serif>
              <Small numberOfLines={1}>{(r.authors ?? []).join(', ')}</Small>
              <Small numberOfLines={1}>
                {[
                  r.year_start ? `${r.year_start}${r.year_end ? `–${r.year_end}` : ''}` : null,
                  r.total_volumes ? `${r.total_volumes} vol.` : null,
                  pub(r.pub_status),
                  r.type && r.type !== 'Manga' ? r.type : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Small>
            </View>
            {r.localId ? (
              <Small style={{ color: colors.primary, width: 64, textAlign: 'right' }}>{t('common.inLibrary')}</Small>
            ) : (
              <View style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="plus" color={colors.primary} size={20} strokeWidth={2.2} />
              </View>
            )}
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}
