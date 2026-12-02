import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { comicCoverOptions } from '@/api/comics';
import { mangaCoverOptions } from '@/api/manga';
import { deleteItem, getManga, getVolumes, setReadUpTo, setVolume, setVolumeTotal, updateManga } from '@/db/repo';
import { listKindOf, type MangaStatus } from '@/db/types';
import { moveMangaToBooks, setSeriesKind } from '@/features/convert';
import { CoverSheet } from '@/features/CoverSheet';
import { NotesSection } from '@/features/notes';
import { AddToListSheet, confirm } from '@/features/shelf';
import { useApp, useData } from '@/state/app';
import { BookRating } from '@/ui/BookRating';
import { F } from '@/ui/fonts';
import { Icon } from '@/ui/Icon';
import { Body, Button, Chip, Chips, Cover, H2, IconButton, Label, Row, Segmented, Serif, Small } from '@/ui/kit';

const STATUSES: MangaStatus[] = ['reading', 'paused', 'completed', 'planned', 'dropped'];

export default function MangaDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const mangaId = Number(id);
  const { t, theme, db, act, lang, sections } = useApp();
  const { colors } = theme;
  const { width } = useWindowDimensions();
  const { data } = useData(async (d) => ({ manga: await getManga(d, mangaId), volumes: await getVolumes(d, mangaId) }), [mangaId]);
  const [mode, setMode] = useState<'read' | 'owned'>('read');
  const [tab, setTab] = useState<'notes' | 'plot'>('notes');
  const [lists, setLists] = useState(false);
  const [coverSheet, setCoverSheet] = useState(false);
  const [moving, setMoving] = useState(false);
  const [switching, setSwitching] = useState(false);
  const m = data?.manga;
  // Il manga non c'è più (eliminato, spostato o aggiunta annullata): si torna indietro.
  const gone = data !== undefined && data.manga === null;
  useEffect(() => {
    if (gone && router.canGoBack()) router.back();
  }, [gone]);
  if (!m || !data) return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} />;

  const comic = m.kind === 'comic';
  const vols = new Map(data.volumes.map((v) => [v.number, v]));
  // Totale: quello della serie o il volume più alto segnato. "+" e "−" lo cambiano davvero.
  const count = Math.max(m.total_volumes, ...data.volumes.map((v) => v.number), 0);
  const readCount = data.volumes.filter((v) => v.read).length;
  const ownedCount = data.volumes.filter((v) => v.owned).length;
  const cols = 8;
  const tile = Math.floor((width - 40 - (cols - 1) * 6) / cols);
  const years = m.year_start ? `${m.year_start}${m.year_end ? `–${m.year_end}` : ''}` : null;
  const pub = m.pub_status ? t(`manga.pub.${m.pub_status}` as 'manga.pub.ongoing') : null;

  const toggle = async (n: number) => {
    const v = vols.get(n);
    Haptics.selectionAsync().catch(() => undefined);
    if (mode === 'read') await act(t(v?.read ? 'toast.volUnread' : 'toast.volRead', { n }), () => setVolume(db, m.id, n, { read: !v?.read }));
    else await act(t(v?.owned ? 'toast.volNotOwned' : 'toast.volOwned', { n }), () => setVolume(db, m.id, n, { owned: !v?.owned }));
  };
  const setTotal = (n: number) => act(t('toast.volTotal', { n }), () => setVolumeTotal(db, m.id, n));
  const num = (v: number) => (lang === 'it' ? String(v).replace('.', ',') : String(v));
  const tileStyle = {
    width: tile,
    height: Math.round(tile * 1.25),
    borderRadius: 6,
    borderWidth: 1.5,
    borderStyle: 'dashed' as const,
    borderColor: colors.border,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  };

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48, gap: 18 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <IconButton name="back" label="Indietro" onPress={() => router.back()} />
          <IconButton
            name="trash"
            label={t('common.delete')}
            onPress={async () => {
              if (await confirm(t(comic ? 'comics.deleteConfirm' : 'manga.deleteConfirm'), t('common.delete'), t('common.cancel'))) {
                await act(t('toast.deleted', { title: m.title }), () => deleteItem(db, 'manga', m.id));
                router.back();
              }
            }}
          />
        </Row>

        <Row gap={16} style={{ alignItems: 'flex-start' }}>
          <Pressable accessibilityRole="button" accessibilityLabel={t('cover.change')} accessibilityHint={t('cover.tapHint')} onPress={() => setCoverSheet(true)}>
            <Cover uri={m.cover_url} title={m.title} width={104} />
            <View
              style={{
                position: 'absolute',
                right: -7,
                bottom: -7,
                width: 30,
                height: 30,
                borderRadius: 15,
                backgroundColor: colors.primary,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 2,
                borderColor: colors.bg,
              }}>
              <Icon name="edit" size={14} color={colors.onPrimary} />
            </View>
          </Pressable>
          <View style={{ flex: 1, gap: 6 }}>
            <Text accessibilityRole="header" style={{ fontFamily: F.title, fontSize: 26, lineHeight: 30, color: colors.text }}>
              {m.title}
            </Text>
            {m.title_en && m.title_en !== m.title ? <Small>{m.title_en}</Small> : null}
            <Serif italic style={{ fontSize: 15, color: colors.muted }}>
              {m.authors.join(', ')}
            </Serif>
            <Small>{[years, pub, m.magazine ?? m.publisher].filter(Boolean).join(' · ')}</Small>
            <Row gap={6} style={{ flexWrap: 'wrap' }}>
              {[m.demographic, ...m.genres.slice(0, 2)].filter(Boolean).map((g) => (
                <Text
                  key={g as string}
                  style={{
                    fontFamily: F.semi,
                    fontSize: 11,
                    paddingHorizontal: 9,
                    paddingVertical: 3,
                    borderRadius: 99,
                    overflow: 'hidden',
                    backgroundColor: colors.tint,
                    color: colors.text,
                  }}>
                  {g}
                </Text>
              ))}
            </Row>
          </View>
        </Row>

        <Row gap={8}>
          {[
            [`${readCount}`, count ? ` / ${count}` : '', t('manga.read')],
            [`${ownedCount}`, count ? ` / ${count}` : '', t('manga.owned')],
          ].map(([a, b, l]) => (
            <View key={l} style={{ flex: 1, backgroundColor: colors.surface, borderRadius: 14, padding: 12, borderWidth: 1, borderColor: colors.border }}>
              <Text style={{ fontFamily: F.bold, fontSize: 18, color: colors.text }}>
                {a}
                <Text style={{ fontFamily: F.medium, fontSize: 12, color: colors.muted }}>{b}</Text>
              </Text>
              <Small style={{ fontSize: 11 }}>{l}</Small>
            </View>
          ))}
        </Row>

        <Chips>
          {STATUSES.map((s) => (
            <Chip
              key={s}
              label={t(`manga.statusOne.${s}`)}
              active={m.status === s}
              onPress={() => act(t('toast.status', { s: t(`manga.statusOne.${s}`) }), () => updateManga(db, m.id, { status: s }))}
            />
          ))}
        </Chips>

        <View style={{ gap: 6 }}>
          <Label>{t('common.yourRating')}</Label>
          <BookRating value={m.rating} onChange={(v) => act(v ? t('toast.rating', { v: num(v) }) : t('toast.ratingRemoved'), () => updateManga(db, m.id, { rating: v }))} />
        </View>

        <View style={{ gap: 12 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <H2>{t('common.volumes')}</H2>
          </Row>
          <Segmented
            value={mode}
            onChange={setMode}
            options={[
              { value: 'read', label: t('manga.readOne') },
              { value: 'owned', label: t('manga.ownedOne') },
            ]}
          />
          <Row gap={14}>
            <Legend color={colors.primary} filled label={t('manga.readOne')} />
            <Legend color={colors.primary} label={t('manga.ownedOne')} />
            <Legend color={colors.tint} filled label={t('manga.missing')} />
          </Row>
          {count === 0 ? <Small>{t('manga.volumesUnknown')}</Small> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {Array.from({ length: count }, (_, i) => i + 1).map((n) => {
              const v = vols.get(n);
              const read = !!v?.read;
              const owned = !!v?.owned;
              return (
                <Pressable
                  key={n}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('home.volumeN', { n })}${read ? `, ${t('manga.readOne')}` : ''}${owned ? `, ${t('manga.ownedOne')}` : ''}`}
                  onPress={() => toggle(n)}
                  onLongPress={async () => {
                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
                    await act(t('toast.readUpTo', { n }), () => setReadUpTo(db, m.id, n));
                  }}
                  style={{
                    width: tile,
                    height: Math.round(tile * 1.25),
                    borderRadius: 6,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: read ? colors.primary : owned ? 'transparent' : colors.tint,
                    borderWidth: owned ? 1.5 : 0,
                    borderColor: colors.primary,
                  }}>
                  <Text style={{ fontFamily: F.semi, fontSize: 13, color: read ? colors.onPrimary : owned ? colors.text : colors.muted }}>{n}</Text>
                </Pressable>
              );
            })}
            <Pressable accessibilityRole="button" accessibilityLabel={t('manga.addVolume')} onPress={() => setTotal(count + 1)} style={tileStyle}>
              <Text style={{ fontFamily: F.semi, fontSize: 16, color: colors.muted }}>+</Text>
            </Pressable>
            {count > 0 ? (
              <Pressable accessibilityRole="button" accessibilityLabel={t('manga.removeVolume')} onPress={() => setTotal(count - 1)} style={tileStyle}>
                <Text style={{ fontFamily: F.semi, fontSize: 16, color: colors.muted }}>−</Text>
              </Pressable>
            ) : null}
          </View>
          <Small>{t('manga.longPressHint')}</Small>
          <Small>{t('manga.totalHint')}</Small>
        </View>

        <Row gap={22} style={{ borderBottomWidth: 1, borderBottomColor: colors.border }}>
          {(['notes', 'plot'] as const).map((k) => (
            <Pressable
              key={k}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === k }}
              onPress={() => setTab(k)}
              style={{ paddingVertical: 10, borderBottomWidth: 2.5, borderBottomColor: tab === k ? colors.primary : 'transparent', marginBottom: -1 }}>
              <Text style={{ fontFamily: tab === k ? F.semi : F.medium, fontSize: 14, color: tab === k ? colors.text : colors.muted }}>
                {k === 'notes' ? t('common.notes') : t('common.plot')}
              </Text>
            </Pressable>
          ))}
        </Row>
        {tab === 'notes' ? <NotesSection type="manga" id={m.id} /> : <Body>{m.synopsis ?? '—'}</Body>}

        <Button kind="secondary" title={t('lists.addTo')} onPress={() => setLists(true)} />
        {sections.books ? (
          <Button
            kind="ghost"
            small
            icon="book"
            title={t('manga.moveToBooks')}
            loading={moving}
            onPress={async () => {
              // Un libro non ha volumi: se ne sono segnati più d'uno, lo dice prima.
              if (
                data.volumes.length > 1 &&
                !(await confirm(t('manga.moveToBooksConfirm', { n: data.volumes.length }), t('manga.moveToBooks'), t('common.cancel'), { danger: false }))
              )
                return;
              setMoving(true);
              try {
                const bookId = await act(t('toast.movedToBooks'), () => moveMangaToBooks(db, m));
                router.replace(`/book/${bookId}`);
              } catch {
                setMoving(false);
              }
            }}
          />
        ) : null}
        {sections[comic ? 'manga' : 'comics'] ? (
          <Button
            kind="ghost"
            small
            icon={comic ? 'manga' : 'comic'}
            title={t(comic ? 'comics.moveToManga' : 'comics.moveToComics')}
            loading={switching}
            onPress={async () => {
              setSwitching(true);
              try {
                await act(t(comic ? 'toast.movedToManga' : 'toast.movedToComics'), () => setSeriesKind(db, m.id, comic ? 'manga' : 'comic'));
              } finally {
                setSwitching(false);
              }
            }}
          />
        ) : null}
      </ScrollView>
      <AddToListSheet visible={lists} onClose={() => setLists(false)} type="manga" listKind={listKindOf(m.kind)} id={m.id} />
      <CoverSheet
        visible={coverSheet}
        onClose={() => setCoverSheet(false)}
        current={m.cover_url}
        fileKey={`manga-${m.id}`}
        loadOptions={() => (comic ? comicCoverOptions(m) : mangaCoverOptions(m))}
        onSet={(url) => act(url ? t('toast.cover') : t('toast.coverRemoved'), () => updateManga(db, m.id, { cover_url: url }))}
      />
    </SafeAreaView>
  );
}

function Legend({ color, filled, label }: { color: string; filled?: boolean; label: string }) {
  return (
    <Row gap={6}>
      <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: filled ? color : 'transparent', borderWidth: filled ? 0 : 1.5, borderColor: color }} />
      <Small style={{ fontSize: 11 }}>{label}</Small>
    </Row>
  );
}
