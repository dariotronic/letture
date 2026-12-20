import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';

import { createList, listIdsContaining, listLists, toggleListItem } from '@/db/repo';
import type { ItemType, List } from '@/db/types';
import { useApp, useData } from '@/state/app';
import { RatingBadge } from '@/ui/BookRating';
import { Icon } from '@/ui/Icon';
import { ToastHost } from '@/ui/toast';
import { Body, Button, Cover, Field, H2, Label, Row, Serif, Small } from '@/ui/kit';

export type GridItem = { id: number; title: string; subtitle: string; cover: string | null; rating: number | null; href: `/book/${number}` | `/manga/${number}` };

/** Griglia di copertine a tre colonne. */
export function CoverGrid({ items }: { items: GridItem[] }) {
  const { width } = useWindowDimensions();
  const w = Math.floor((width - 40 - 24) / 3);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, rowGap: 18 }}>
      {items.map((it) => (
        <Pressable key={it.href} accessibilityRole="button" accessibilityLabel={it.title} onPress={() => router.push(it.href)} style={{ width: w, gap: 6 }}>
          <Cover uri={it.cover} title={it.title} width={w} />
          <Serif numberOfLines={1} style={{ fontSize: 13 }}>
            {it.title}
          </Serif>
          <Small numberOfLines={1} style={{ fontSize: 11 }}>
            {it.subtitle}
          </Small>
          <RatingBadge value={it.rating} />
        </Pressable>
      ))}
    </View>
  );
}

/** Striscia delle readlist della sezione, con il pulsante per crearne una. */
export function ListsStrip({ kind }: { kind: List['kind'] }) {
  const { t, theme, db, act } = useApp();
  const { colors } = theme;
  const { data: lists } = useData((d) => listLists(d, kind), [kind]);
  const [creating, setCreating] = useState(false);
  return (
    <View style={{ gap: 10 }}>
      <Label>{t('lists.title')}</Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 20 }} style={{ marginHorizontal: -20 }}>
        {lists?.map((l) => (
          <Pressable
            key={l.id}
            accessibilityRole="button"
            onPress={() => router.push(`/list/${l.id}`)}
            style={{ backgroundColor: colors.tint, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, minWidth: 130, gap: 2 }}>
            <Serif numberOfLines={1} style={{ fontSize: 16 }}>
              {l.name}
            </Serif>
            <Small>{t('lists.count', { n: l.count ?? 0 })}</Small>
          </Pressable>
        ))}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('lists.new')}
          onPress={() => setCreating(true)}
          style={{
            width: 56,
            borderRadius: 14,
            borderWidth: 1.5,
            borderStyle: 'dashed',
            borderColor: colors.border,
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: 64,
          }}>
          <Icon name="plus" color={colors.muted} />
        </Pressable>
      </ScrollView>
      <NewListModal visible={creating} onClose={() => setCreating(false)} onCreate={(name) => act(t('toast.listCreated', { name }), () => createList(db, name, kind))} />
    </View>
  );
}

export function NewListModal({ visible, onClose, onCreate }: { visible: boolean; onClose: () => void; onCreate: (name: string) => Promise<unknown> }) {
  const { t } = useApp();
  const [name, setName] = useState('');
  return (
    <Sheet visible={visible} onClose={onClose} title={t('lists.new')}>
      <Field label={t('lists.name')} value={name} onChangeText={setName} autoFocus />
      <Button
        title={t('common.save')}
        disabled={!name.trim()}
        onPress={async () => {
          await onCreate(name.trim());
          setName('');
          onClose();
        }}
      />
    </Sheet>
  );
}

/** Foglio modale semplice dal basso. */
export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const { theme, t } = useApp();
  const { colors } = theme;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {/* Il foglio sale sopra la tastiera: i campi in basso restano raggiungibili scorrendo. */}
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <Pressable accessibilityLabel={t('common.close')} onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} />
        <View style={{ backgroundColor: colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 36, gap: 16, maxHeight: '85%' }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <H2>{title}</H2>
            <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} onPress={onClose} hitSlop={10}>
              <Icon name="close" color={colors.text} />
            </Pressable>
          </Row>
          <ScrollView contentContainerStyle={{ gap: 14 }} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
      <ToastHost bottom={24} />
    </Modal>
  );
}

/** Scelta delle liste in cui mettere un titolo. */
export function AddToListSheet({
  visible,
  onClose,
  type,
  id,
  listKind,
}: {
  visible: boolean;
  onClose: () => void;
  type: ItemType;
  id: number;
  /** Per le serie: liste dei manga o dei fumetti. */
  listKind?: List['kind'];
}) {
  const { t, theme, db, act } = useApp();
  const kind = listKind ?? (type === 'book' ? 'books' : 'manga');
  const { data, reload } = useData(async (d) => ({ lists: await listLists(d, kind), inside: await listIdsContaining(d, type, id) }), [kind, type, id, visible]);
  const [creating, setCreating] = useState(false);
  return (
    <Sheet visible={visible} onClose={onClose} title={t('lists.addTo')}>
      {data?.lists.map((l) => {
        const on = data.inside.includes(l.id);
        return (
          <Pressable
            key={l.id}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            onPress={async () => {
              await act(t(on ? 'toast.listRemoved' : 'toast.listAdded', { name: l.name }), () => toggleListItem(db, l.id, type, id));
              reload();
            }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 }}>
            <View
              style={{
                width: 24,
                height: 24,
                borderRadius: 6,
                borderWidth: 1.5,
                borderColor: on ? theme.colors.primary : theme.colors.border,
                backgroundColor: on ? theme.colors.primary : 'transparent',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              {on ? <Icon name="check" color={theme.colors.onPrimary} size={16} strokeWidth={2.4} /> : null}
            </View>
            <Body style={{ flex: 1 }}>{l.name}</Body>
            <Small>{l.count ?? 0}</Small>
          </Pressable>
        );
      })}
      {creating ? (
        <InlineNewList
          onCreate={async (name) => {
            await act(t('toast.listAdded', { name }), async () => {
              const listId = await createList(db, name, kind);
              await toggleListItem(db, listId, type, id);
            });
            setCreating(false);
            reload();
          }}
        />
      ) : (
        <Button kind="secondary" icon="plus" title={t('lists.new')} onPress={() => setCreating(true)} />
      )}
    </Sheet>
  );
}

function InlineNewList({ onCreate }: { onCreate: (name: string) => Promise<void> }) {
  const { t } = useApp();
  const [name, setName] = useState('');
  return (
    <Row gap={10}>
      <View style={{ flex: 1 }}>
        <Field placeholder={t('lists.name')} value={name} onChangeText={setName} autoFocus />
      </View>
      <Button small title={t('common.add')} disabled={!name.trim()} onPress={() => onCreate(name.trim())} />
    </Row>
  );
}

export { confirm } from '@/ui/dialog';
