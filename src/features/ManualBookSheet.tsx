import { useState } from 'react';
import { View } from 'react-native';

import type { NewBook } from '@/db/repo';
import { useApp } from '@/state/app';
import { Body, Button, Field, Row } from '@/ui/kit';

import { manualBook, manualDraft } from './manualBook';
import { Sheet } from './shelf';

/**
 * Inserimento a mano di un libro che nessuna fonte conosce. Basta il titolo; copertina e trama
 * le cerca poi l'arricchimento in background, che non tocca i dati scritti qui.
 */
export function ManualBookSheet({ query, onClose, onSubmit }: { query: string; onClose: () => void; onSubmit: (b: NewBook) => Promise<unknown> }) {
  const { t } = useApp();
  const draft = manualDraft(query);
  const [title, setTitle] = useState(draft.title);
  const [authors, setAuthors] = useState('');
  const [pages, setPages] = useState('');
  const [year, setYear] = useState('');
  const [publisher, setPublisher] = useState('');
  const [isbn, setIsbn] = useState(draft.isbn);
  const [badIsbn, setBadIsbn] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const b = manualBook({ title, authors, pages, year, publisher, isbn });
    if (b === 'bad-isbn') {
      setBadIsbn(true);
      return;
    }
    setBusy(true);
    try {
      await onSubmit(b);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible onClose={onClose} title={t('manual.title')}>
      <Field label={t('manual.bookTitle')} value={title} onChangeText={setTitle} autoFocus={!title} autoCapitalize="sentences" />
      <Field label={t('manual.authors')} value={authors} onChangeText={setAuthors} placeholder={t('manual.authorsHint')} autoCapitalize="words" autoCorrect={false} />
      <Row gap={12}>
        <View style={{ flex: 1 }}>
          <Field label={t('common.pages')} value={pages} onChangeText={setPages} keyboardType="number-pad" maxLength={5} />
        </View>
        <View style={{ flex: 1 }}>
          <Field label={t('common.year')} value={year} onChangeText={setYear} keyboardType="number-pad" maxLength={4} />
        </View>
      </Row>
      <Field label={t('common.publisher')} value={publisher} onChangeText={setPublisher} autoCapitalize="words" />
      <Field
        label="ISBN"
        value={isbn}
        onChangeText={(v) => {
          setIsbn(v);
          setBadIsbn(false);
        }}
        keyboardType="number-pad"
        autoCorrect={false}
        maxLength={17}
      />
      {badIsbn ? <Body muted>{t('manual.isbnInvalid')}</Body> : null}
      <Button title={t('manual.add')} icon="plus" disabled={!title.trim()} loading={busy} onPress={submit} />
    </Sheet>
  );
}
