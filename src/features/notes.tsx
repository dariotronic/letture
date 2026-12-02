import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { addNote, deleteNote, listNotes } from '@/db/repo';
import type { ItemType, Note } from '@/db/types';
import { formatDate } from '@/i18n/strings';
import { useApp, useData } from '@/state/app';
import { F } from '@/ui/fonts';
import { Body, Button, Field, Label, Row, Segmented, Serif, Small } from '@/ui/kit';

import { confirm, Sheet } from './shelf';

export function NotesSection({ type, id }: { type: ItemType; id: number }) {
  const { t, theme, db, act, lang } = useApp();
  const { colors } = theme;
  const { data: notes } = useData((d) => listNotes(d, type, id), [type, id]);
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<Note['kind']>('note');
  const [text, setText] = useState('');
  const [where, setWhere] = useState('');

  return (
    <View style={{ gap: 12 }}>
      {notes && notes.length === 0 ? <Body muted>{t('notes.empty')}</Body> : null}
      {notes?.map((n) => (
        <Pressable
          key={n.id}
          onLongPress={async () => {
            if (await confirm(`${t('common.delete')}?`, t('common.delete'), t('common.cancel'))) await act(t('toast.noteDeleted'), () => deleteNote(db, n.id));
          }}
          style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 16, padding: 16, gap: 8 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Label>{n.kind === 'quote' ? t('notes.quote') : t('notes.note')}</Label>
            <Small>{n.location || formatDate(n.created_at, lang)}</Small>
          </Row>
          {n.kind === 'quote' ? (
            <Serif italic style={{ fontSize: 18, lineHeight: 25 }}>
              «{n.text}»
            </Serif>
          ) : (
            <Body>{n.text}</Body>
          )}
        </Pressable>
      ))}
      <Button kind="secondary" icon="plus" title={t('notes.add')} onPress={() => setOpen(true)} />
      <Sheet visible={open} onClose={() => setOpen(false)} title={t('notes.add')}>
        <Segmented
          value={kind}
          onChange={setKind}
          options={[
            { value: 'note', label: t('notes.note') },
            { value: 'quote', label: t('notes.quote') },
          ]}
        />
        <Field
          value={text}
          onChangeText={setText}
          placeholder={t('notes.placeholder')}
          multiline
          style={{ minHeight: 120, paddingTop: 14, textAlignVertical: 'top', fontFamily: kind === 'quote' ? F.italic : F.body }}
        />
        <Field value={where} onChangeText={setWhere} placeholder={t('notes.where')} />
        <Button
          title={t('common.save')}
          disabled={!text.trim()}
          onPress={async () => {
            await act(kind === 'quote' ? t('toast.quoteAdded') : t('toast.noteAdded'), () =>
              addNote(db, { item_type: type, item_id: id, kind, text: text.trim(), location: where.trim() || null }),
            );
            setText('');
            setWhere('');
            setOpen(false);
          }}
        />
      </Sheet>
    </View>
  );
}
