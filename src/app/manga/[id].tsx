import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { findItalianEditions, type ItalianEdition } from '@/api/italianEditions';
import { deleteItem, getManga, getVolumes, setReadUpTo, setVolume, updateManga } from '@/db/repo';
import type { MangaStatus } from '@/db/types';
import { NotesSection } from '@/features/notes';
import { AddToListSheet, confirm, Sheet } from '@/features/shelf';
import { useApp, useData } from '@/state/app';
import { BookRating } from '@/ui/BookRating';
import { F } from '@/ui/fonts';
import { Body, Button, Chip, Chips, Cover, Field, H2, IconButton, Label, Row, Segmented, Serif, Small } from '@/ui/kit';

const STATUSES: MangaStatus[] = ['reading', 'paused', 'completed', 'planned', 'dropped'];

export default function MangaDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const mangaId = Number(id);
  const { t, theme, db, bump } = useApp();
  const { colors } = theme;
  const { width } = useWindowDimensions();
  const { data } = useData(async (d) => ({ manga: await getManga(d, mangaId), volumes: await getVolumes(d, mangaId) }), [mangaId]);
  const [mode, setMode] = useState<'read' | 'owned'>('read');
  const [tab, setTab] = useState<'notes' | 'plot'>('notes');
  const [lists, setLists] = useState(false);
  const [itOpen, setItOpen] = useState(false);
  // Volumi mostrati in più con il "+": è un minimo, non si somma ai volumi già segnati.
  const [shown, setShown] = useState(0);
  const m = data?.manga;
  if (!m || !data) return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} />;

  const vols = new Map(data.volumes.map((v) => [v.number, v]));
  const maxKnown = Math.max(m.total_volumes, m.it_volumes ?? 0, ...data.volumes.map((v) => v.number), 0);
  const count = Math.max(maxKnown, shown);
  const readCount = data.volumes.filter((v) => v.read).length;
  const ownedCount = data.volumes.filter((v) => v.owned).length;
  const cols = 8;
  const tile = Math.floor((width - 40 - (cols - 1) * 6) / cols);
  const years = m.year_start ? `${m.year_start}${m.year_end ? `–${m.year_end}` : ''}` : null;
  const pub = m.pub_status ? t(`manga.pub.${m.pub_status}` as 'manga.pub.ongoing') : null;

  const toggle = async (n: number) => {
    const v = vols.get(n);
    if (mode === 'read') await setVolume(db, m.id, n, { read: !v?.read });
    else await setVolume(db, m.id, n, { owned: !v?.owned });
    Haptics.selectionAsync().catch(() => undefined);
    bump();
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
              if (await confirm(t('manga.deleteConfirm'), t('common.delete'), t('common.cancel'))) {
                await deleteItem(db, 'manga', m.id);
                bump();
                router.back();
              }
            }}
          />
        </Row>

        <Row gap={16} style={{ alignItems: 'flex-start' }}>
          <Cover uri={m.cover_url} title={m.title} width={104} />
          <View style={{ flex: 1, gap: 6 }}>
            <Text accessibilityRole="header" style={{ fontFamily: F.title, fontSize: 26, lineHeight: 30, color: colors.text }}>
              {m.title}
            </Text>
            {m.title_en && m.title_en !== m.title ? <Small>{m.title_en}</Small> : null}
            <Serif italic style={{ fontSize: 15, color: colors.muted }}>
              {m.authors.join(', ')}
            </Serif>
            <Small>{[years, pub, m.magazine].filter(Boolean).join(' · ')}</Small>
            <Row gap={6} style={{ flexWrap: 'wrap' }}>
              {[m.demographic, ...m.genres.slice(0, 2)].filter(Boolean).map((g) => (
                <Text key={g as string} style={{ fontFamily: F.semi, fontSize: 11, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 99, overflow: 'hidden', backgroundColor: colors.tint, color: colors.text }}>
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
              onPress={async () => {
                await updateManga(db, m.id, { status: s });
                bump();
              }}
            />
          ))}
        </Chips>

        <View style={{ gap: 6 }}>
          <Label>{t('common.yourRating')}</Label>
          <BookRating
            value={m.rating}
            onChange={async (v) => {
              await updateManga(db, m.id, { rating: v });
              bump();
            }}
          />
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
                    await setReadUpTo(db, m.id, n);
                    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
                    bump();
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
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('manga.addVolume')}
              onPress={() => setShown(count + 1)}
              style={{ width: tile, height: Math.round(tile * 1.25), borderRadius: 6, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: F.semi, fontSize: 16, color: colors.muted }}>+</Text>
            </Pressable>
          </View>
          <Small>{t('manga.longPressHint')}</Small>
        </View>

        <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 16, gap: 8 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Label>{t('manga.itEdition')}</Label>
            <Pressable accessibilityRole="button" onPress={() => setItOpen(true)} hitSlop={10}>
              <Text style={{ fontFamily: F.semi, fontSize: 13, color: colors.primary }}>{t('profile.change')}</Text>
            </Pressable>
          </Row>
          {m.it_publisher ? (
            <Body>
              <Text style={{ fontFamily: F.semi }}>{m.it_publisher}</Text>
              {m.it_volumes ? ` · ${m.it_volumes} ${t('common.volumes').toLowerCase()}` : ''}
            </Body>
          ) : (
            <Body muted>{t('manga.itNone')}</Body>
          )}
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
      </ScrollView>
      <AddToListSheet visible={lists} onClose={() => setLists(false)} type="manga" id={m.id} />
      <ItalianEditionSheet
        visible={itOpen}
        onClose={() => setItOpen(false)}
        title={m.title_en ?? m.title}
        current={{ publisher: m.it_publisher, volumes: m.it_volumes }}
        onSave={async (publisher, volumes) => {
          await updateManga(db, m.id, { it_publisher: publisher, it_volumes: volumes });
          bump();
        }}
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

function ItalianEditionSheet({
  visible,
  onClose,
  title,
  current,
  onSave,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  current: { publisher: string | null; volumes: number | null };
  onSave: (publisher: string | null, volumes: number | null) => Promise<void>;
}) {
  const { t, theme } = useApp();
  const [results, setResults] = useState<ItalianEdition[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [publisher, setPublisher] = useState(current.publisher ?? '');
  const [volumes, setVolumes] = useState(current.volumes ? String(current.volumes) : '');

  const search = async () => {
    setLoading(true);
    setResults(await findItalianEditions(title).catch(() => []));
    setLoading(false);
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={t('manga.itEdition')}>
      <Button kind="secondary" icon="search" title={t('manga.itSearch')} onPress={search} loading={loading} />
      {loading ? <ActivityIndicator color={theme.colors.primary} /> : null}
      {results && results.length === 0 ? <Small>{t('manga.itNoResults')}</Small> : null}
      {results?.map((r) => (
        <Pressable
          key={r.publisher}
          accessibilityRole="button"
          onPress={() => {
            setPublisher(r.publisher);
            if (r.volumes) setVolumes(String(r.volumes));
          }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 12, backgroundColor: publisher === r.publisher ? theme.colors.tint : 'transparent' }}>
          <Cover uri={r.cover} title={r.publisher} width={36} />
          <View style={{ flex: 1 }}>
            <Body style={{ fontFamily: F.semi }}>{r.publisher}</Body>
            {r.volumes ? <Small>{t('manga.itFound', { n: r.volumes })}</Small> : null}
          </View>
        </Pressable>
      ))}
      <Field label={t('manga.itPublisher')} value={publisher} onChangeText={setPublisher} placeholder="Star Comics, Planet Manga, J-POP…" />
      <Field label={t('manga.itVolumes')} value={volumes} onChangeText={setVolumes} keyboardType="number-pad" />
      <Button
        title={t('common.save')}
        onPress={async () => {
          const n = parseInt(volumes, 10);
          await onSave(publisher.trim() || null, Number.isFinite(n) && n > 0 ? n : null);
          onClose();
        }}
      />
    </Sheet>
  );
}
