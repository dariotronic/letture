import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef } from 'react';
import { View } from 'react-native';

import { useApp } from '@/state/app';
import { Body, Button, H1, IconButton, Row, Screen } from '@/ui/kit';

/** Inquadra il codice a barre (EAN-13) di un libro o di un volume (manga o fumetto) e apre la ricerca per ISBN. */
export default function Scan() {
  const { kind } = useLocalSearchParams<{ kind?: 'manga' | 'comics' }>();
  const { t, theme } = useApp();
  const [permission, requestPermission] = useCameraPermissions();
  const done = useRef(false);

  return (
    <Screen scroll={false}>
      <Row>
        <IconButton name="back" label="Indietro" onPress={() => router.back()} />
      </Row>
      <H1 style={{ marginBottom: 16 }}>{t('books.scan')}</H1>
      {!permission?.granted ? (
        <View style={{ gap: 16 }}>
          <Body muted>ISBN · EAN-13</Body>
          <Button title={t('common.retry')} onPress={requestPermission} />
        </View>
      ) : (
        <View style={{ flex: 1, borderRadius: 20, overflow: 'hidden', marginBottom: 24, borderWidth: 2, borderColor: theme.colors.primary }}>
          <CameraView
            style={{ flex: 1 }}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['ean13'] }}
            onBarcodeScanned={({ data }) => {
              if (done.current || !/^97[89]\d{10}$/.test(data)) return;
              done.current = true;
              router.replace({ pathname: kind === 'manga' ? '/search/manga' : kind === 'comics' ? '/search/comics' : '/search/books', params: { q: data } });
            }}
          />
        </View>
      )}
    </Screen>
  );
}
