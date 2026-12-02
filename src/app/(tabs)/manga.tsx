import { router } from 'expo-router';
import { useState } from 'react';

import { countMangaByStatus, listManga } from '@/db/repo';
import type { MangaStatus } from '@/db/types';
import { CoverGrid, ListsStrip } from '@/features/shelf';
import { useApp, useData } from '@/state/app';
import { Chip, Chips, Empty, H1, IconButton, Row, Screen } from '@/ui/kit';

const STATUSES: MangaStatus[] = ['reading', 'paused', 'completed', 'planned', 'dropped'];

export default function MangaShelf() {
  const { t } = useApp();
  const [status, setStatus] = useState<MangaStatus>('reading');
  const { data } = useData(async (d) => ({ list: await listManga(d, status), counts: await countMangaByStatus(d) }), [status]);
  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <H1>{t('manga.title')}</H1>
        <IconButton name="search" label={t('manga.search')} filled onPress={() => router.push('/search/manga')} />
      </Row>
      <ListsStrip kind="manga" />
      <Chips>
        {STATUSES.map((s) => (
          <Chip key={s} label={`${t(`manga.status.${s}`)} ${data?.counts[s] ?? ''}`} active={status === s} onPress={() => setStatus(s)} />
        ))}
      </Chips>
      {data && data.list.length === 0 ? <Empty body={t('manga.empty')} /> : null}
      <CoverGrid
        items={(data?.list ?? []).map((m) => {
          const total = Math.max(m.total_volumes, m.it_volumes ?? 0);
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
