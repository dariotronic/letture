import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { searchManga, type MangaResult } from '@/api/manga';
import { getMangaByMalId, insertManga } from '@/db/repo';
import { useSearch } from '@/features/useSearch';
import { useApp } from '@/state/app';
import { Icon } from '@/ui/Icon';
import { Body, Cover, Field, H1, IconButton, Row, Screen, Serif, Small } from '@/ui/kit';

export default function SearchManga() {
  const { t, theme, db, bump } = useApp();
  const { colors } = theme;
  const [q, setQ] = useState('');
  const search = useSearch(q, async (query: string) => {
    const rs = await searchManga(query);
    return Promise.all(
      rs.map(async (r): Promise<MangaResult & { localId?: number }> => ({ ...r, localId: r.mal_id ? (await getMangaByMalId(db, r.mal_id))?.id : undefined })),
    );
  });
  const { results, loading, error, query: dq } = search;

  const add = async (r: MangaResult) => {
    const { type: _type, ...m } = r;
    const id = await insertManga(db, { ...m, status: 'planned', enriched: 1 });
    bump();
    router.replace(`/manga/${id}`);
  };

  const pub = (s: string | null | undefined) => (s ? t(`manga.pub.${s}` as 'manga.pub.ongoing') : null);

  return (
    <Screen>
      <Row>
        <IconButton name="back" label="Indietro" onPress={() => router.back()} />
      </Row>
      <H1>{t('manga.search')}</H1>
      <Field value={q} onChangeText={setQ} placeholder={t('manga.searchPlaceholder')} autoFocus returnKeyType="search" autoCorrect={false} />
      {loading ? <ActivityIndicator color={colors.primary} /> : null}
      {error ? <Body muted>{t('common.error')}</Body> : null}
      {results && !loading ? <Small>{t('manga.results', { n: results.length, q: dq })}</Small> : null}
      <View style={{ gap: 10 }}>
        {results?.map((r, i) => (
          <Pressable
            key={`${r.mal_id ?? 'x'}-${i}`}
            accessibilityRole="button"
            accessibilityLabel={r.title}
            onPress={() => (r.localId ? router.replace(`/manga/${r.localId}`) : add(r))}
            style={{ flexDirection: 'row', gap: 14, alignItems: 'center', backgroundColor: colors.surface, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: colors.border }}>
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
