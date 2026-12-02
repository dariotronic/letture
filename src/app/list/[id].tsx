import { router, useLocalSearchParams } from 'expo-router';

import { deleteList, getList, listItems } from '@/db/repo';
import type { Book } from '@/db/types';
import { confirm, CoverGrid } from '@/features/shelf';
import { useApp, useData } from '@/state/app';
import { Empty, H1, IconButton, Row, Screen } from '@/ui/kit';

export default function ListScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const listId = Number(id);
  const { t, db, act } = useApp();
  const { data } = useData(
    async (d) => {
      const list = await getList(d, listId);
      return list ? { list, items: await listItems(d, list) } : null;
    },
    [listId],
  );
  if (!data) return <Screen>{null}</Screen>;
  const isBooks = data.list.kind === 'books';
  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <IconButton name="back" label="Indietro" onPress={() => router.back()} />
        <IconButton
          name="trash"
          label={t('common.delete')}
          onPress={async () => {
            if (await confirm(t('lists.deleteConfirm'), t('common.delete'), t('common.cancel'))) {
              await act(t('toast.listDeleted', { name: data.list.name }), () => deleteList(db, listId));
              router.back();
            }
          }}
        />
      </Row>
      <H1>{data.list.name}</H1>
      {data.items.length === 0 ? <Empty body={t('lists.empty')} /> : null}
      <CoverGrid
        items={data.items.map((it) => ({
          id: it.id,
          title: it.title,
          subtitle: it.authors.join(', '),
          cover: it.cover_url,
          rating: it.rating,
          href: isBooks ? (`/book/${(it as Book).id}` as const) : (`/manga/${it.id}` as const),
        }))}
      />
    </Screen>
  );
}
