import { router } from 'expo-router';
import { useState } from 'react';

import { countMangaByStatus, listManga } from '@/db/repo';
import { listKindOf, type MangaStatus, type SeriesKind } from '@/db/types';
import { useApp, useData } from '@/state/app';
import { Chip, Chips, Empty, H1, IconButton, Row, Screen } from '@/ui/kit';

import { CoverGrid, ListsStrip } from './shelf';

const STATUSES: MangaStatus[] = ['reading', 'paused', 'completed', 'planned', 'dropped'];

/** Scaffale delle serie a volumi: manga o fumetti, stessa struttura. */
export function SeriesShelf({ kind }: { kind: SeriesKind }) {
  const { t } = useApp();
  const comic = kind === 'comic';
  const [status, setStatus] = useState<MangaStatus>('reading');
  const { data } = useData(async (d) => ({ list: await listManga(d, status, kind), counts: await countMangaByStatus(d, kind) }), [status, kind]);
  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <H1>{t(comic ? 'comics.title' : 'manga.title')}</H1>
        <IconButton
          name="search"
          label={t(comic ? 'comics.search' : 'manga.search')}
          filled
          onPress={() => router.push(comic ? '/search/comics' : '/search/manga')}
        />
      </Row>
      <ListsStrip kind={listKindOf(kind)} />
      <Chips>
        {STATUSES.map((s) => (
          <Chip key={s} label={`${t(`manga.status.${s}`)} ${data?.counts[s] ?? ''}`} active={status === s} onPress={() => setStatus(s)} />
        ))}
      </Chips>
      {data && data.list.length === 0 ? <Empty body={t(comic ? 'comics.empty' : 'manga.empty')} /> : null}
      <CoverGrid
        items={(data?.list ?? []).map((m) => {
          const total = m.total_volumes;
          return {
            id: m.id,
            title: m.title,
            subtitle: total ? `${m.read_count} / ${total}` : `${m.read_count}`,
            cover: m.cover_url,
            rating: m.rating,
            href: `/manga/${m.id}` as const,
          };
        })}
      />
    </Screen>
  );
}
