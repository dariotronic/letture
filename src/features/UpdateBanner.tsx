import { useState } from 'react';
import { Text, View } from 'react-native';

import { useApp } from '@/state/app';
import { releaseBullets } from '@/updates/logic';
import { downloadApk, installApk } from '@/updates/updater';
import { F } from '@/ui/fonts';
import { Body, Button, Progress, Row, Small } from '@/ui/kit';

const mb = (b: number) => (b / 1024 / 1024).toFixed(1);

/** Mostra la nuova versione, la scarica con avanzamento e apre l'installer. */
export function UpdateBanner() {
  const { release, theme, t, lang } = useApp();
  const { colors } = theme;
  const [state, setState] = useState<'idle' | 'downloading' | 'ready' | 'error'>('idle');
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [hidden, setHidden] = useState(false);
  const [file, setFile] = useState<Awaited<ReturnType<typeof downloadApk>> | null>(null);
  if (!release || hidden) return null;

  const start = async () => {
    setState('downloading');
    try {
      const f = await downloadApk(release, (done, total) => setProgress({ done, total }));
      setFile(f);
      setState('ready');
      await installApk(f);
    } catch {
      setState('error');
    }
  };

  const pct = progress.total > 0 ? progress.done / progress.total : 0;
  const fmt = (s: string) => (lang === 'it' ? s.replace('.', ',') : s);
  const bullets = releaseBullets(release.notes);

  return (
    <View style={{ backgroundColor: colors.tint, borderColor: colors.border, borderWidth: 1, borderRadius: 18, padding: 16, gap: 10 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={{ fontFamily: F.title, fontSize: 18, color: colors.text, flex: 1 }}>{t('update.available', { v: release.version })}</Text>
        <Text style={{ fontFamily: F.semi, fontSize: 11, color: colors.onPrimary, backgroundColor: colors.primary, paddingHorizontal: 9, paddingVertical: 3, borderRadius: 99, overflow: 'hidden' }}>
          {t('update.new')}
        </Text>
      </Row>
      {bullets.map((b) => (
        <Body key={b} style={{ fontSize: 13 }}>
          {'• '}
          {b}
        </Body>
      ))}
      {state === 'downloading' || state === 'ready' ? (
        <>
          <Row style={{ justifyContent: 'space-between' }}>
            <Small>{t('update.downloading')}</Small>
            <Small muted={false}>{t('update.progress', { pct: Math.round(pct * 100), done: fmt(mb(progress.done)), total: fmt(mb(progress.total)) })}</Small>
          </Row>
          <Progress value={pct} />
          {state === 'ready' && file ? (
            <Button small title={t('update.install')} onPress={() => installApk(file)} />
          ) : (
            <Small>{t('update.installHint')}</Small>
          )}
        </>
      ) : (
        <Row gap={10}>
          <Button small title={t('update.download')} icon="download" onPress={start} style={{ flex: 1 }} />
          <Button small kind="ghost" title={t('update.later')} onPress={() => setHidden(true)} />
        </Row>
      )}
      {state === 'error' ? <Small style={{ color: colors.danger }}>{t('update.failed')}</Small> : null}
    </View>
  );
}
