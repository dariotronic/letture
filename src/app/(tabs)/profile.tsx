import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, Switch, Text, View } from 'react-native';

import { getSetting } from '@/db/repo';
import { importBooks, importManga, pickBackup, pickGoodreads, pickMal, restoreBackup, saveBackup } from '@/features/dataTransfer';
import { AvatarPicker } from '@/features/avatar';
import { EnrichmentBar } from '@/features/EnrichmentBar';
import { importGoodreadsManga } from '@/features/goodreadsManga';
import { GoodreadsImportSheet } from '@/features/GoodreadsImportSheet';
import { confirm } from '@/features/shelf';
import { UpdateBanner } from '@/features/UpdateBanner';
import type { ImportedBook } from '@/import/goodreads';
import { useApp, type ThemeMode } from '@/state/app';
import { installedVersion } from '@/updates/updater';
import { notify } from '@/ui/dialog';
import { showToast } from '@/ui/toast';
import { F } from '@/ui/fonts';
import { Icon } from '@/ui/Icon';
import { Button, Field, H1, Label, Row, Screen, Segmented, Small } from '@/ui/kit';

export default function Profile() {
  const app = useApp();
  const { t, theme, name, palette, favorite, themeMode, lang, update, db, bump, act, runEnrichment, runCoverSearch, checkForUpdate, updateState, avatar, sections } = app;
  const { colors } = theme;
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(name);
  const [busy, setBusy] = useState<string | null>(null);
  const [checkMsg, setCheckMsg] = useState<string | null>(null);
  const [grRows, setGrRows] = useState<ImportedBook[] | null>(null);

  // Orologio aggiornato solo dopo un controllo, per non leggere Date.now() nel render.
  const [nowMs, setNowMs] = useState(() => Date.now());
  const last = updateState.lastCheck;
  const minutes = last ? Math.max(0, Math.round((nowMs - last) / 60000)) : null;

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } catch {
      notify(t('import.invalid'));
    } finally {
      setBusy(null);
    }
  };

  const rows: { key: string; label: string; onPress: () => void }[] = [
    { key: 'archive', label: t('profile.archive'), onPress: () => router.push('/archive') },
    {
      key: 'gr',
      label: t('profile.importGoodreads'),
      onPress: () =>
        run('gr', async () => {
          const rows = await pickGoodreads();
          if (rows) setGrRows(rows);
        }),
    },
    {
      key: 'mal',
      label: t('profile.importMal'),
      onPress: () =>
        run('mal', async () => {
          const list = await pickMal();
          if (!list) return;
          const ok = await confirm(t('import.previewManga', { n: list.length, skip: 0 }), t('import.confirm'), t('common.cancel'), { danger: false });
          if (!ok) return;
          await act(
            (r) => `${t('import.previewManga', { n: r.added, skip: r.skipped })} ${t('import.done')}`,
            () => importManga(db, list),
          );
          runEnrichment();
        }),
    },
    {
      key: 'covers',
      label: t('profile.covers'),
      onPress: () =>
        run('covers', async () => {
          await act((r) => (!r ? t('profile.busy') : r.total === 0 ? t('profile.coversNone') : t('profile.coversDone', r)), runCoverSearch);
        }),
    },
    {
      key: 'export',
      label: t('profile.exportBackup'),
      onPress: () =>
        run('export', async () => {
          if (await saveBackup(db)) showToast(t('backup.saved'));
        }),
    },
    {
      key: 'restore',
      label: t('profile.restoreBackup'),
      onPress: () =>
        run('restore', async () => {
          const b = await pickBackup();
          if (!b) return;
          if (!(await confirm(t('backup.restoreConfirm'), t('profile.restoreBackup'), t('common.cancel')))) return;
          await restoreBackup(db, b);
          // Ricarica le impostazioni salvate nel backup (nome, colori, lingua…).
          const patch: Record<string, unknown> = {};
          for (const k of ['name', 'lang', 'themeMode', 'palette', 'favorite', 'avatar', 'sections'] as const) patch[k] = await getSetting(db, k, app[k]);
          await update({ ...patch, onboarded: true });
          bump();
          showToast(t('backup.restored'));
        }),
    },
  ];

  return (
    <Screen>
      <H1>{t('profile.title')}</H1>
      <UpdateBanner />
      <EnrichmentBar />

      <Row gap={14}>
        <AvatarPicker value={avatar} name={name} onChange={(uri) => update({ avatar: uri })} />
        <View style={{ flex: 1, gap: 4 }}>
          {editingName ? (
            <Field
              value={draftName}
              onChangeText={setDraftName}
              autoFocus
              onEndEditing={async () => {
                if (draftName.trim()) await update({ name: draftName.trim() });
                setEditingName(false);
              }}
            />
          ) : (
            <Pressable accessibilityRole="button" accessibilityLabel={t('profile.name')} onPress={() => setEditingName(true)}>
              <Text style={{ fontFamily: F.title, fontSize: 24, color: colors.text }}>{name}</Text>
            </Pressable>
          )}
          {favorite ? (
            <Row gap={8}>
              <Small numberOfLines={1} style={{ flexShrink: 1 }}>
                {t('profile.colorsFrom')} <Text style={{ fontFamily: F.italic, fontSize: 13, color: colors.text }}>{favorite.title}</Text>
              </Small>
              <Row gap={3}>
                {(palette?.swatches ?? []).slice(0, 4).map((s) => (
                  <View key={s} style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: s }} />
                ))}
              </Row>
            </Row>
          ) : null}
        </View>
        <Button small kind="secondary" title={t('profile.change')} onPress={() => router.push('/favorite')} />
      </Row>

      <View style={{ gap: 8 }}>
        <Label>{t('profile.theme')}</Label>
        <Segmented<ThemeMode>
          value={themeMode}
          onChange={(v) => update({ themeMode: v })}
          options={[
            { value: 'system', label: t('profile.theme.system') },
            { value: 'light', label: t('profile.theme.light') },
            { value: 'dark', label: t('profile.theme.dark') },
          ]}
        />
      </View>

      <View style={{ gap: 8 }}>
        <Label>{t('profile.language')}</Label>
        <Segmented
          value={lang}
          onChange={(v) => update({ lang: v })}
          options={[
            { value: 'it', label: 'IT' },
            { value: 'en', label: 'EN' },
          ]}
        />
      </View>

      <View style={{ gap: 8 }}>
        <Label>{t('settings.sections')}</Label>
        <View style={{ backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border }}>
          {(
            [
              ['books', 'book', t('tab.books')],
              ['comics', 'comic', t('tab.comics')],
              ['manga', 'manga', t('tab.manga')],
            ] as const
          ).map(([key, icon, label], i) => {
            const on = sections[key];
            // Almeno una sezione resta accesa.
            const last = on && Object.values(sections).filter(Boolean).length === 1;
            return (
              <Row key={key} gap={12} style={{ minHeight: 54, paddingHorizontal: 16, borderTopWidth: i ? 1 : 0, borderTopColor: colors.border }}>
                <Icon name={icon} size={20} color={on ? colors.primary : colors.muted} />
                <Text style={{ flex: 1, fontFamily: F.medium, fontSize: 14, color: colors.text }}>{label}</Text>
                <Switch
                  accessibilityLabel={label}
                  value={on}
                  disabled={last}
                  onValueChange={(v) => update({ sections: { ...sections, [key]: v } })}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor={theme.dark ? colors.text : '#FFFFFF'}
                />
              </Row>
            );
          })}
        </View>
        <Small>{t('settings.sectionsHint')}</Small>
      </View>

      <View style={{ backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border }}>
        {rows.map((r, i) => (
          <Pressable
            key={r.key}
            accessibilityRole="button"
            disabled={!!busy}
            onPress={r.onPress}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              minHeight: 54,
              paddingHorizontal: 16,
              borderTopWidth: i ? 1 : 0,
              borderTopColor: colors.border,
              opacity: pressed || busy === r.key ? 0.6 : 1,
            })}>
            <Text style={{ fontFamily: F.medium, fontSize: 14, color: colors.text }}>{r.label}</Text>
            <Icon name="chevron" size={16} color={colors.muted} strokeWidth={2} />
          </Pressable>
        ))}
      </View>
      <Small style={{ marginTop: -8 }}>{t('profile.importHint')}</Small>

      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ gap: 2, flex: 1 }}>
          <Text style={{ fontFamily: F.semi, fontSize: 13, color: colors.text }}>{t('profile.version', { v: installedVersion() })}</Text>
          <Small style={{ fontSize: 11 }}>{checkMsg ?? (minutes !== null ? t('profile.lastCheck', { n: minutes }) : t('profile.neverChecked'))}</Small>
        </View>
        <Button
          small
          kind="secondary"
          title={t('profile.check')}
          loading={busy === 'check'}
          onPress={() =>
            run('check', async () => {
              const r = await checkForUpdate(true);
              setNowMs(Date.now());
              setCheckMsg(
                r.result === 'none'
                  ? t('profile.upToDate')
                  : r.result === 'wait'
                    ? t('profile.githubWait', { n: Math.max(1, Math.ceil(r.waitMs / 60000)) })
                    : r.result === 'error'
                      ? t('common.error')
                      : null,
              );
            })
          }
        />
      </Row>
      <Pressable
        accessibilityRole="link"
        accessibilityHint="github.com/dariotronic"
        onPress={() => Linking.openURL('https://github.com/dariotronic').catch(() => undefined)}
        style={{ alignSelf: 'center', paddingVertical: 8 }}>
        <Small style={{ textAlign: 'center' }}>{t('settings.madeWith')}</Small>
      </Pressable>
      {grRows ? (
        <GoodreadsImportSheet
          rows={grRows}
          onClose={() => setGrRows(null)}
          onImport={async ({ books, manga, comics }, onProgress) => {
            try {
              await act(
                ({ r, m, c }) =>
                  [
                    t('import.previewBooks', { n: r.added, skip: r.skipped }),
                    m ? t('import.grMangaDone', { added: m.added, merged: m.merged }) : null,
                    c ? t('import.grComicsDone', { added: c.added, merged: c.merged }) : null,
                    (m?.moved ?? 0) + (c?.moved ?? 0) ? t('import.grMoved', { n: (m?.moved ?? 0) + (c?.moved ?? 0) }) : null,
                    t('import.done'),
                  ]
                    .filter(Boolean)
                    .join(' '),
                async () => {
                  const r = await importBooks(db, books);
                  const m = manga.length ? await importGoodreadsManga(db, manga, onProgress) : null;
                  const c = comics.length ? await importGoodreadsManga(db, comics, onProgress, 'comic', lang) : null;
                  return { r, m, c };
                },
              );
              setGrRows(null);
              runEnrichment();
            } catch {
              setGrRows(null);
              notify(t('common.error'));
            }
          }}
        />
      ) : null}
    </Screen>
  );
}
