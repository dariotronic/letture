import { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';

import { googleBooksKey, testGoogleBooksKey } from '@/api/books';
import { useApp } from '@/state/app';
import { F } from '@/ui/fonts';
import { Icon } from '@/ui/Icon';
import { Body, Button, Field, Label, Row, Small } from '@/ui/kit';

const CONSOLE_URL = 'https://console.cloud.google.com/apis/library/books.googleapis.com';
const STEPS = ['gkey.step1', 'gkey.step2', 'gkey.step3', 'gkey.step4', 'gkey.step5', 'gkey.step6'] as const;

/** Impostazioni: chiave Google Books inserita dall'utente, con la procedura per ottenerla. */
export function GoogleKeySection() {
  const { t, theme, googleBooksKey: saved, update } = useApp();
  const { colors } = theme;
  const [draft, setDraft] = useState('');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const builtIn = !saved && !!googleBooksKey();
  const status = saved ? `${t('gkey.active')} · …${saved.slice(-4)}` : builtIn ? t('gkey.fromBuild') : t('gkey.none');

  const save = async () => {
    const key = draft.trim();
    if (!key) return;
    setBusy(true);
    setMsg(null);
    const ok = await testGoogleBooksKey(key);
    setBusy(false);
    if (!ok) {
      setMsg({ ok: false, text: t('gkey.invalid') });
      return;
    }
    await update({ googleBooksKey: key });
    setDraft('');
    setMsg({ ok: true, text: t('gkey.saved') });
  };

  return (
    <View style={{ gap: 10, backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 16 }}>
      <Label>{t('gkey.title')}</Label>
      <Small>{t('gkey.why')}</Small>
      <Row gap={8}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: saved || builtIn ? colors.primary : colors.border }} />
        <Text style={{ fontFamily: F.semi, fontSize: 13, color: colors.text, flex: 1 }}>{status}</Text>
      </Row>

      <Field value={draft} onChangeText={setDraft} placeholder={t('gkey.placeholder')} autoCapitalize="none" autoCorrect={false} />
      <Row gap={10}>
        <Button small title={t('gkey.save')} onPress={save} loading={busy} disabled={!draft.trim()} />
        {saved ? <Button small kind="secondary" title={t('gkey.remove')} onPress={() => update({ googleBooksKey: null })} /> : null}
      </Row>
      {msg ? <Small style={{ color: msg.ok ? colors.primary : colors.danger }}>{msg.text}</Small> : null}

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((o) => !o)}
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 6 }}>
        <Text style={{ fontFamily: F.semi, fontSize: 14, color: colors.text }}>{t('gkey.how')}</Text>
        <View style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}>
          <Icon name="chevron" size={16} color={colors.muted} strokeWidth={2} />
        </View>
      </Pressable>
      {open ? (
        <View style={{ gap: 10 }}>
          {STEPS.map((k, i) => (
            <Row key={k} gap={10} style={{ alignItems: 'flex-start' }}>
              <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: F.bold, fontSize: 12, color: colors.text }}>{i + 1}</Text>
              </View>
              <Body style={{ flex: 1, fontSize: 14 }}>{t(k)}</Body>
            </Row>
          ))}
          <Button small kind="secondary" title={t('gkey.open')} onPress={() => Linking.openURL(CONSOLE_URL)} />
        </View>
      ) : null}
    </View>
  );
}
