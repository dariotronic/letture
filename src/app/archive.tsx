import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { archive, archiveYears, type ArchiveEntry } from '@/db/repo';
import { formatDate, formatNumber, MONTHS, MONTHS_LONG } from '@/i18n/strings';
import { useApp, useData } from '@/state/app';
import { RatingBadge } from '@/ui/BookRating';
import { F } from '@/ui/fonts';
import { Chip, Chips, Cover, Empty, H1, H2, IconButton, Row, Screen, Serif, Small } from '@/ui/kit';

export default function Archive() {
  const { t, theme, lang } = useApp();
  const { colors } = theme;
  const [year, setYear] = useState<number | null>(new Date().getFullYear());
  const { data: years } = useData(archiveYears);
  const { data: items } = useData((d) => archive(d, year), [year]);

  const yearList = [...new Set([new Date().getFullYear(), ...(years ?? [])])].sort((a, b) => b - a);
  const books = items?.filter((i) => i.type === 'book') ?? [];
  const pages = books.reduce((s, b) => s + (b.pages ?? 0), 0);
  const perMonth = Array.from({ length: 12 }, (_, m) => (items ?? []).filter((i) => Number(i.date.slice(5, 7)) === m + 1).length);
  const peak = Math.max(1, ...perMonth);

  const groups = new Map<string, ArchiveEntry[]>();
  for (const it of items ?? []) {
    const key = it.date.slice(0, 7);
    groups.set(key, [...(groups.get(key) ?? []), it]);
  }

  return (
    <Screen>
      <Row>
        <IconButton name="back" label="Indietro" onPress={() => router.back()} />
        <H1>{t('archive.title')}</H1>
      </Row>
      <Chips>
        {yearList.map((y) => (
          <Chip key={y} label={String(y)} active={year === y} onPress={() => setYear(y)} />
        ))}
        <Chip label={t('archive.all')} active={year === null} onPress={() => setYear(null)} />
      </Chips>

      <Row gap={8}>
        {[
          [books.length, t('archive.books')],
          [(items?.length ?? 0) - books.length, t('archive.volumes')],
          [formatNumber(pages, lang), t('archive.pages')],
        ].map(([v, l]) => (
          <View key={l as string} style={{ flex: 1, backgroundColor: colors.surface, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: colors.border }}>
            <Text style={{ fontFamily: F.titleBold, fontSize: 24, color: colors.text }}>{v}</Text>
            <Small style={{ fontSize: 11 }}>{l as string}</Small>
          </View>
        ))}
      </Row>

      {year !== null ? (
        <View style={{ backgroundColor: colors.surface, borderRadius: 16, padding: 14, gap: 10, borderWidth: 1, borderColor: colors.border }}>
          <Small>{t('archive.perMonth')}</Small>
          <Row gap={6} style={{ alignItems: 'flex-end', height: 96 }}>
            {perMonth.map((v, i) => (
              <View key={i} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', gap: 4, height: 96 }}>
                <Text style={{ fontFamily: F.medium, fontSize: 10.5, color: colors.muted }}>{v || ''}</Text>
                <View style={{ width: '100%', height: Math.max(2, (v / peak) * 70), borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: v ? colors.primary : colors.tint }} />
              </View>
            ))}
          </Row>
          <Row gap={6}>
            {MONTHS[lang].map((m) => (
              <Text key={m} style={{ flex: 1, textAlign: 'center', fontFamily: F.medium, fontSize: 10, color: colors.muted }}>
                {m.slice(0, 1).toUpperCase()}
              </Text>
            ))}
          </Row>
        </View>
      ) : null}

      {items && items.length === 0 ? <Empty body={t('archive.empty')} /> : null}
      {[...groups.entries()].map(([ym, list]) => (
        <View key={ym} style={{ gap: 8 }}>
          <H2 style={{ fontSize: 18 }}>
            {MONTHS_LONG[lang][Number(ym.slice(5, 7)) - 1]} {year === null ? ym.slice(0, 4) : ''}
          </H2>
          {list.map((it, i) => (
            <Pressable
              key={`${it.type}${it.id}${it.volume ?? ''}${i}`}
              accessibilityRole="button"
              onPress={() => router.push(`/${it.type}/${it.id}`)}
              style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 4 }}>
              <Cover uri={it.cover_url} title={it.title} width={38} />
              <View style={{ flex: 1, gap: 2 }}>
                <Serif numberOfLines={1} style={{ fontSize: 15 }}>
                  {it.title}
                  {it.volume ? `, vol. ${it.volume}` : ''}
                </Serif>
                <Small style={{ fontSize: 11 }}>
                  {t('archive.finishedOn', { type: it.type === 'book' ? t('common.book') : it.kind === 'comic' ? t('common.comic') : t('common.manga'), date: formatDate(it.date, lang) })}
                </Small>
              </View>
              <RatingBadge value={it.rating} />
            </Pressable>
          ))}
        </View>
      ))}
    </Screen>
  );
}
