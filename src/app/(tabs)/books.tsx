import { router } from 'expo-router';
import { useState } from 'react';

import { countBooksByStatus, listBooks } from '@/db/repo';
import type { BookStatus } from '@/db/types';
import { CoverGrid, ListsStrip } from '@/features/shelf';
import { useApp, useData } from '@/state/app';
import { Chip, Chips, Empty, H1, IconButton, Row, Screen } from '@/ui/kit';

const STATUSES: BookStatus[] = ['reading', 'to_read', 'read', 'abandoned'];

export default function Books() {
  const { t } = useApp();
  const [status, setStatus] = useState<BookStatus>('read');
  const { data } = useData(async (d) => ({ books: await listBooks(d, status), counts: await countBooksByStatus(d) }), [status]);
  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <H1>{t('books.title')}</H1>
        <Row gap={4}>
          <IconButton name="scan" label={t('books.scan')} onPress={() => router.push('/scan')} />
          <IconButton name="search" label={t('books.search')} filled onPress={() => router.push('/search/books')} />
        </Row>
      </Row>
      <ListsStrip kind="books" />
      <Chips>
        {STATUSES.map((s) => (
          <Chip key={s} label={`${t(`book.status.${s}`)} ${data?.counts[s] ?? ''}`} active={status === s} onPress={() => setStatus(s)} />
        ))}
      </Chips>
      {data && data.books.length === 0 ? <Empty body={t('books.empty')} /> : null}
      <CoverGrid
        items={(data?.books ?? []).map((b) => ({
          id: b.id,
          title: b.title,
          subtitle: b.authors.join(', '),
          cover: b.cover_url,
          rating: b.rating,
          href: `/book/${b.id}` as const,
        }))}
      />
    </Screen>
  );
}
