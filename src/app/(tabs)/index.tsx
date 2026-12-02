import { router } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { archive, listBooks, listManga, setVolume } from '@/db/repo';
import { EnrichmentBar } from '@/features/EnrichmentBar';
import { UpdateBanner } from '@/features/UpdateBanner';
import { formatNumber, type StringKey } from '@/i18n/strings';
import { Avatar } from '@/features/avatar';
import { useApp, useData } from '@/state/app';
import { F } from '@/ui/fonts';
import { Icon } from '@/ui/Icon';
import { Body, Card, Cover, Empty, H2, Progress, Row, Screen, Serif, Small } from '@/ui/kit';

export default function Home() {
  const { t, name, avatar, theme, lang, db, act, sections } = useApp();
  const { colors } = theme;
  const year = new Date().getFullYear();
  const { data } = useData(async (d) => {
    // Le sezioni spente non compaiono neanche qui; i loro dati restano.
    const none = Promise.resolve([]);
    const [reading, mangaReading, comicsReading, recentBooks, recentManga, recentComics, allItems] = await Promise.all([
      sections.books ? listBooks(d, 'reading') : none,
      sections.manga ? listManga(d, 'reading', 'manga') : none,
      sections.comics ? listManga(d, 'reading', 'comic') : none,
      sections.books ? listBooks(d) : none,
      sections.manga ? listManga(d, undefined, 'manga') : none,
      sections.comics ? listManga(d, undefined, 'comic') : none,
      archive(d, year),
    ]);
    const yearItems = allItems.filter((i) => (i.type === 'book' ? sections.books : i.kind === 'comic' ? sections.comics : sections.manga));
    const recent = [
      ...recentBooks.slice(0, 8).map((b) => ({ type: 'book' as const, id: b.id, title: b.title, cover: b.cover_url, added: b.added_at })),
      ...[...recentManga, ...recentComics].slice(0, 16).map((m) => ({ type: 'manga' as const, id: m.id, title: m.title, cover: m.cover_url, added: m.added_at })),
    ]
      .sort((a, b) => b.added.localeCompare(a.added))
      .slice(0, 8);
    const books = yearItems.filter((i) => i.type === 'book');
    return {
      reading,
      mangaReading: [...mangaReading, ...comicsReading],
      recent,
      stats: {
        books: books.length,
        volumes: yearItems.length - books.length,
        pages: books.reduce((s, b) => s + (b.pages ?? 0), 0),
      },
      empty: recentBooks.length === 0 && recentManga.length === 0 && recentComics.length === 0,
    };
  }, [sections]);

  const hour = new Date().getHours();
  const greet: StringKey = hour < 13 ? 'home.greetingMorning' : hour < 18 ? 'home.greetingAfternoon' : 'home.greetingEvening';

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ flex: 1, gap: 4 }}>
          <Small>{new Date().toLocaleDateString(lang === 'it' ? 'it-IT' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</Small>
          <Text accessibilityRole="header" style={{ fontFamily: F.title, fontSize: 30, lineHeight: 34, color: colors.text }}>
            {t(greet, { name: name || '' }).replace(/,\s*$/, '')}
          </Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={t('tab.profile')} onPress={() => router.navigate('/profile')}>
          <Avatar uri={avatar} name={name} size={44} />
        </Pressable>
      </Row>

      <UpdateBanner />
      <EnrichmentBar />

      {data?.empty ? (
        <Card>
          <Empty title={t('home.emptyTitle')} body={t('home.emptyBody')} />
        </Card>
      ) : (
        <View style={{ gap: 12 }}>
          <H2>{t('home.readingNow')}</H2>
          {data && data.reading.length === 0 && data.mangaReading.length === 0 ? <Body muted>{t('home.nothingReading')}</Body> : null}
          {data?.reading.map((b) => {
            const pct = b.pages && b.current_page ? b.current_page / b.pages : 0;
            return (
              <Card key={`b${b.id}`} onPress={() => router.push(`/book/${b.id}`)} accessibilityLabel={b.title} style={{ flexDirection: 'row', gap: 16 }}>
                <Cover uri={b.cover_url} title={b.title} width={78} />
                <View style={{ flex: 1, gap: 6 }}>
                  <Small style={{ color: colors.primary, fontFamily: F.semi, textTransform: 'uppercase' }}>{t('common.book')}</Small>
                  <Serif numberOfLines={2} style={{ fontSize: 19 }}>
                    {b.title}
                  </Serif>
                  <Small numberOfLines={1}>{b.authors.join(', ')}</Small>
                  <View style={{ flex: 1 }} />
                  {b.pages ? (
                    <>
                      <Row style={{ justifyContent: 'space-between' }}>
                        <Small>{t('book.progress', { page: b.current_page ?? 0, total: b.pages })}</Small>
                        <Small muted={false} style={{ fontFamily: F.semi }}>
                          {Math.round(pct * 100)}%
                        </Small>
                      </Row>
                      <Progress value={pct} />
                    </>
                  ) : null}
                </View>
              </Card>
            );
          })}
          {data?.mangaReading.map((m) => {
            const next = m.last_read + 1;
            const total = m.total_volumes;
            return (
              <Card key={`m${m.id}`} onPress={() => router.push(`/manga/${m.id}`)} accessibilityLabel={m.title} style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
                <Cover uri={m.cover_url} title={m.title} width={46} />
                <View style={{ flex: 1, gap: 4 }}>
                  <Small style={{ color: colors.primary, fontFamily: F.semi, textTransform: 'uppercase' }}>{t(m.kind === 'comic' ? 'common.comic' : 'common.manga')}</Small>
                  <Serif numberOfLines={1}>{m.title}</Serif>
                  <Small>{total ? t('home.volumeOf', { n: next, total }) : t('home.volumeN', { n: next })}</Small>
                </View>
                {!total || next <= total ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('home.markRead', { n: next })}
                    onPress={() => act(t('toast.volReadOf', { n: next, title: m.title }), () => setVolume(db, m.id, next, { read: true }))}
                    style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="check" color={colors.primary} size={20} strokeWidth={2.2} />
                  </Pressable>
                ) : null}
              </Card>
            );
          })}
        </View>
      )}

      {data && !data.empty ? (
        <View style={{ backgroundColor: colors.primary, borderRadius: 18, padding: 18, gap: 6 }}>
          <Text style={{ fontFamily: F.title, fontSize: 18, color: colors.onPrimary }}>{t('home.thisYear', { year })}</Text>
          <Text style={{ fontFamily: F.medium, fontSize: 13, color: colors.onPrimary, opacity: 0.9 }}>
            {t('home.yearStats', { books: data.stats.books, volumes: data.stats.volumes, pages: formatNumber(data.stats.pages, lang) })}
          </Text>
        </View>
      ) : null}

      {data && data.recent.length > 0 ? (
        <View style={{ gap: 12 }}>
          <H2>{t('home.recent')}</H2>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }} style={{ marginHorizontal: -20, paddingHorizontal: 20 }}>
            {data.recent.map((r) => (
              <Pressable key={`${r.type}${r.id}`} accessibilityRole="button" accessibilityLabel={r.title} onPress={() => router.push(`/${r.type}/${r.id}`)}>
                <Cover uri={r.cover} title={r.title} width={74} />
              </Pressable>
            ))}
            <View style={{ width: 28 }} />
          </ScrollView>
        </View>
      ) : null}
    </Screen>
  );
}
