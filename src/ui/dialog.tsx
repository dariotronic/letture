import { useSyncExternalStore } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';

import { useApp } from '@/state/app';

import { F } from './fonts';

/**
 * Finestre di dialogo nello stile dell'app, al posto di Alert di Android.
 * Si aprono da qualsiasi punto (anche fuori dai componenti) e restituiscono il pulsante scelto.
 */

type DialogButton = { label: string; kind?: 'primary' | 'secondary' | 'danger'; value: string };
type Dialog = { id: number; title?: string; message: string; buttons: DialogButton[]; resolve: (v: string | null) => void };

let queue: Dialog[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function showDialog(d: { title?: string; message: string; buttons: DialogButton[] }): Promise<string | null> {
  return new Promise((resolve) => {
    queue = [...queue, { ...d, id: nextId++, resolve }];
    emit();
  });
}

function close(value: string | null) {
  const [head, ...rest] = queue;
  if (!head) return;
  queue = rest;
  emit();
  head.resolve(value);
}

/** Messaggio con un solo pulsante. */
export async function notify(message: string, opts?: { title?: string; ok?: string }): Promise<void> {
  await showDialog({ title: opts?.title, message, buttons: [{ label: opts?.ok ?? 'OK', kind: 'primary', value: 'ok' }] });
}

/** Domanda sì/no: true se l'utente conferma. */
export async function confirm(message: string, okLabel: string, cancelLabel: string, opts?: { title?: string; danger?: boolean }): Promise<boolean> {
  const r = await showDialog({
    title: opts?.title,
    message,
    buttons: [
      { label: cancelLabel, kind: 'secondary', value: 'cancel' },
      { label: okLabel, kind: opts?.danger === false ? 'primary' : 'danger', value: 'ok' },
    ],
  });
  return r === 'ok';
}

/** Va montato una volta sola, sopra la navigazione. */
export function DialogHost() {
  const current = useSyncExternalStore(subscribe, () => queue[0] ?? null);
  const { theme } = useApp();
  const { colors } = theme;
  if (!current) return null;
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={() => close(null)}>
      <Pressable accessibilityLabel="Chiudi" onPress={() => close(null)} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 28 }}>
        <Pressable
          accessibilityRole="alert"
          onPress={() => undefined}
          style={{ backgroundColor: colors.bg, borderRadius: 22, padding: 22, gap: 14, borderWidth: 1, borderColor: colors.border }}>
          {current.title ? <Text style={{ fontFamily: F.title, fontSize: 21, lineHeight: 26, color: colors.text }}>{current.title}</Text> : null}
          <Text style={{ fontFamily: F.body, fontSize: 15, lineHeight: 22, color: colors.text }}>{current.message}</Text>
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
            {current.buttons.map((b) => {
              const primary = b.kind === 'primary';
              const danger = b.kind === 'danger';
              return (
                <Pressable
                  key={b.value}
                  accessibilityRole="button"
                  onPress={() => close(b.value)}
                  style={({ pressed }) => ({
                    minHeight: 42,
                    paddingHorizontal: 18,
                    borderRadius: 12,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: primary ? colors.primary : danger ? colors.danger : 'transparent',
                    borderWidth: primary || danger ? 0 : 1,
                    borderColor: colors.border,
                    opacity: pressed ? 0.8 : 1,
                  })}>
                  <Text style={{ fontFamily: F.semi, fontSize: 14, color: primary ? colors.onPrimary : danger ? (theme.dark ? '#1E1B18' : '#FFFFFF') : colors.text }}>
                    {b.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
