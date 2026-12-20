import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { coverOptions } from '@/api/books';
import { deleteItem, getBook, setBookStatus, updateBook } from '@/db/repo';
import type { Book, BookStatus } from '@/db/types';
import { moveBookToManga } from '@/features/convert';
import { CoverSheet } from '@/features/CoverSheet';
import { NotesSection } from '@/features/notes';
import { AddToListSheet, confirm, Sheet } from '@/features/shelf';
import { formatDate } from '@/i18n/strings';
import { useApp, useData } from '@/state/app';
import { BookRating } from '@/ui/BookRating';
import { F } from '@/ui/fonts';
import { Icon } from '@/ui/Icon';
import { Body, Button, Chip, Chips, Cover, Field, H2, IconButton, Label, Row, Serif, Small } from '@/ui/kit';
import { Slider } from '@/ui/Slider';

const STATUSES: BookStatus[] = ['reading', 'to_read', 'read', 'abandoned'];

export default function BookDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const bookId = Number(id);
  const { t, theme, db, act, lang, sections } = useApp();
  const { colors } = theme;
  const { data: book } = useData((d) => getBook(d, bookId), [bookId]);
  const [tab, setTab] = useState<'notes' | 'plot'>('notes');
  const [lists, setLists] = useState(false);
  const [page, setPage] = useState<string | null>(null);
  const [coverSheet, setCoverSheet] = useState(false);
  const [metaSheet, setMetaSheet] = useState(false);
  const [moving, setMoving] = useState<'manga' | 'comic' | null>(null);
  // Posizione dello slider mentre lo si trascina (0–1): la pagina stimata compare nel campo.
  const [drag, setDrag] = useState<number | null>(null);
  // Il libro non c'è più (eliminato, spostato o aggiunta annullata): si torna indietro.
  useEffect(() => {
    if (book === null && router.canGoBack()) router.back();
  }, [book]);
  if (!book) return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} />;

  const save = (patch: Parameters<typeof updateBook>[2], message: string) => act(message, () => updateBook(db, book.id, patch));
  const num = (v: number) => (lang === 'it' ? String(v).replace('.', ',') : String(v));
  const pct = book.pages && book.current_page ? book.current_page / book.pages : 0;
  const shown = drag ?? pct;
  const dragPage = drag !== null && book.pages ? Math.round(drag * book.pages) : null;
  const meta = [
    [String(book.original_year ?? book.year ?? '—'), t('common.year')],
    [String(book.pages ?? '—'), t('common.pages')],
    [(book.language ?? '—').toUpperCase().slice(0, 2), t('common.language')],
    [book.publisher ?? '—', t('common.publisher')],
  ];

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.tint }}>
      <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ paddingBottom: 48 }}>
        <View style={{ backgroundColor: colors.tint, paddingHorizontal: 20, paddingBottom: 22, alignItems: 'center', gap: 14 }}>
          <Row style={{ alignSelf: 'stretch', justifyContent: 'space-between' }}>
            <IconButton name="back" label="Indietro" onPress={() => router.back()} />
            <IconButton
              name="trash"
              label={t('common.delete')}
              onPress={async () => {
                if (await confirm(t('book.deleteConfirm'), t('common.delete'), t('common.cancel'))) {
                  await act(t('toast.deleted', { title: book.title }), () => deleteItem(db, 'book', book.id));
                  router.back();
                }
              }}
            />
          </Row>
          <Pressable accessibilityRole="button" accessibilityLabel={t('cover.change')} accessibilityHint={t('cover.tapHint')} onPress={() => setCoverSheet(true)}>
            <Cover uri={book.cover_url} title={book.title} width={130} />
            <View
              style={{
                position: 'absolute',
                right: -8,
                bottom: -8,
                width: 34,
                height: 34,
                borderRadius: 17,
                backgroundColor: colors.primary,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 2,
                borderColor: colors.tint,
              }}>
              <Icon name="edit" size={16} color={colors.onPrimary} />
            </View>
          </Pressable>
          <Pressable accessibilityLabel={t('book.editInfo')} onPress={() => setMetaSheet(true)} style={{ alignItems: 'center', gap: 4 }}>
            <Text accessibilityRole="header" style={{ fontFamily: F.title, fontSize: 28, lineHeight: 32, color: colors.text, textAlign: 'center' }}>
              {book.title}
            </Text>
            {book.series ? <Small>{book.series}</Small> : null}
            <Serif italic style={{ fontSize: 16, color: colors.muted, textAlign: 'center' }}>
              {book.authors.join(', ')}
            </Serif>
          </Pressable>
        </View>

        <View style={{ paddingHorizontal: 20, paddingTop: 18, gap: 20 }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('book.editInfo')}
            onPress={() => setMetaSheet(true)}
            style={({ pressed }) => ({
              flexDirection: 'row',
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth: 1,
              borderRadius: 14,
              paddingVertical: 12,
              opacity: pressed ? 0.7 : 1,
            })}>
            {meta.map(([v, l], i) => (
              <View key={l} style={{ flex: 1, alignItems: 'center', gap: 2, borderLeftWidth: i ? 1 : 0, borderLeftColor: colors.border, paddingHorizontal: 4 }}>
                <Text numberOfLines={1} style={{ fontFamily: F.bold, fontSize: 14, color: colors.text }}>
                  {v}
                </Text>
                <Small style={{ fontSize: 11 }}>{l}</Small>
              </View>
            ))}
          </Pressable>

          <Chips>
            {STATUSES.map((s) => (
              <Chip
                key={s}
                label={t(`book.statusOne.${s}`)}
                active={book.status === s}
                onPress={() => act(t('toast.status', { s: t(`book.statusOne.${s}`) }), () => setBookStatus(db, book, s))}
              />
            ))}
          </Chips>

          {book.status === 'reading' && book.pages ? (
            <View style={{ gap: 8 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Label>{t('book.currentPage')}</Label>
                <Small>{Math.round(shown * 100)}%</Small>
              </Row>
              <Row gap={10}>
                <IconButton
                  name="minus"
                  label="-10"
                  onPress={() => {
                    const n = Math.max(0, (book.current_page ?? 0) - 10);
                    save({ current_page: n }, t('toast.page', { n }));
                  }}
                />
                <TextInput
                  accessibilityLabel={t('book.currentPage')}
                  keyboardType="number-pad"
                  value={dragPage !== null ? String(dragPage) : (page ?? String(book.current_page ?? 0))}
                  onChangeText={setPage}
                  onEndEditing={() => {
                    const n = parseInt(page ?? '', 10);
                    if (Number.isFinite(n) && n !== book.current_page) {
                      const p = Math.min(book.pages ?? n, Math.max(0, n));
                      save({ current_page: p }, t('toast.page', { n: p }));
                    }
                    setPage(null);
                  }}
                  style={{
                    flex: 1,
                    height: 44,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.surface,
                    textAlign: 'center',
                    fontFamily: F.semi,
                    fontSize: 16,
                    color: colors.text,
                  }}
                />
                <IconButton
                  name="plus"
                  label="+10"
                  onPress={() => {
                    const n = Math.min(book.pages ?? 0, (book.current_page ?? 0) + 10);
                    save({ current_page: n }, t('toast.page', { n }));
                  }}
                />
              </Row>
              <Slider
                value={shown}
                accessibilityLabel={t('book.pagesSlider')}
                step={Math.min(1, 10 / book.pages)}
                onChange={setDrag}
                onRelease={(v) => {
                  setDrag(null);
                  const p = Math.round(v * (book.pages ?? 0));
                  if (p !== (book.current_page ?? 0)) save({ current_page: p }, t('toast.page', { n: p }));
                }}
              />
              <Small>{t('book.progress', { page: dragPage ?? book.current_page ?? 0, total: book.pages })}</Small>
            </View>
          ) : null}

          <View style={{ gap: 6 }}>
            <Label>{t('common.yourRating')}</Label>
            <BookRating value={book.rating} onChange={(v) => save({ rating: v }, v ? t('toast.rating', { v: num(v) }) : t('toast.ratingRemoved'))} />
            {book.finished_at ? <Small>{t('book.finishedOn', { date: formatDate(book.finished_at, lang) })}</Small> : null}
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
          {tab === 'notes' ? (
            <>
              {book.review ? (
                <View style={{ gap: 6 }}>
                  <H2 style={{ fontSize: 17 }}>{t('book.review')}</H2>
                  <Body>{book.review}</Body>
                </View>
              ) : null}
              <NotesSection type="book" id={book.id} />
            </>
          ) : (
            <Body>{book.description ?? '—'}</Body>
          )}

          <Button kind="secondary" title={t('lists.addTo')} onPress={() => setLists(true)} />
          {(['manga', 'comic'] as const).filter((k) => sections[k === 'manga' ? 'manga' : 'comics']).map((kind) => (
            <Button
              key={kind}
              kind="ghost"
              small
              icon={kind === 'manga' ? 'manga' : 'comic'}
              title={t(kind === 'manga' ? 'book.moveToManga' : 'comics.moveToComics')}
              loading={moving === kind}
              disabled={!!moving}
              onPress={async () => {
                setMoving(kind);
                try {
                  const seriesId = await act(t(kind === 'manga' ? 'toast.movedToManga' : 'toast.movedToComics'), () => moveBookToManga(db, book, kind, lang));
                  router.replace(`/manga/${seriesId}`);
                } catch {
                  setMoving(null);
                }
              }}
            />
          ))}
          {book.contributors.length ? <Small>{book.contributors.join(', ')}</Small> : null}
          {book.isbn13 || book.isbn ? (
            <Row gap={6}>
              <Icon name="scan" size={14} color={colors.muted} />
              <Small>ISBN {book.isbn13 ?? book.isbn}</Small>
            </Row>
          ) : null}
        </View>
      </ScrollView>
      <AddToListSheet visible={lists} onClose={() => setLists(false)} type="book" id={book.id} />
      <CoverSheet
        visible={coverSheet}
        onClose={() => setCoverSheet(false)}
        current={book.cover_url}
        fileKey={`book-${book.id}`}
        loadOptions={() => coverOptions(book)}
        onSet={(url) => save({ cover_url: url }, url ? t('toast.cover') : t('toast.coverRemoved'))}
      />
      {metaSheet ? <MetaSheet book={book} onClose={() => setMetaSheet(false)} onSave={(patch) => save(patch, t('toast.info'))} /> : null}
    </SafeAreaView>
  );
}

/** Modifica a mano di titolo, autori, uscita, pagine, lingua ed editore. */
function MetaSheet({ book, onClose, onSave }: { book: Book; onClose: () => void; onSave: (patch: Partial<Book>) => Promise<unknown> }) {
  const { t } = useApp();
  const [title, setTitle] = useState(book.title);
  const [authors, setAuthors] = useState(book.authors.join(', '));
  const [year, setYear] = useState(String(book.original_year ?? book.year ?? ''));
  const [pages, setPages] = useState(book.pages ? String(book.pages) : '');
  const [language, setLanguage] = useState(book.language ?? '');
  const [publisher, setPublisher] = useState(book.publisher ?? '');
  const num = (v: string) => {
    const n = parseInt(v.replace(/\D/g, ''), 10);
    return Number.isFinite(n) && n > 0 ? n : null;
  };

  return (
    <Sheet visible onClose={onClose} title={t('book.editInfo')}>
      <Field label={t('manual.bookTitle')} value={title} onChangeText={setTitle} autoCapitalize="sentences" />
      <Field label={t('manual.authors')} value={authors} onChangeText={setAuthors} placeholder={t('manual.authorsHint')} autoCapitalize="words" autoCorrect={false} />
      <Row gap={12}>
        <View style={{ flex: 1 }}>
          <Field label={t('common.year')} value={year} onChangeText={setYear} keyboardType="number-pad" maxLength={4} />
        </View>
        <View style={{ flex: 1 }}>
          <Field label={t('common.pages')} value={pages} onChangeText={setPages} keyboardType="number-pad" maxLength={5} />
        </View>
      </Row>
      <Field label={t('common.language')} value={language} onChangeText={setLanguage} placeholder="it, en, ja…" autoCapitalize="none" autoCorrect={false} maxLength={12} />
      <Field label={t('common.publisher')} value={publisher} onChangeText={setPublisher} autoCapitalize="words" />
      <Button
        title={t('common.save')}
        disabled={!title.trim()}
        onPress={async () => {
          const y = num(year);
          const p = num(pages);
          // L'anno mostrato è quello della prima uscita: è quello che si modifica.
          await onSave({
            title: title.trim(),
            authors: authors
              .split(',')
              .map((a) => a.trim())
              .filter(Boolean),
            original_year: y,
            ...(y ? {} : { year: null }),
            pages: p,
            current_page: p && book.current_page && book.current_page > p ? p : book.current_page,
            language: language.trim().toLowerCase() || null,
            publisher: publisher.trim() || null,
          });
          onClose();
        }}
      />
    </Sheet>
  );
}
