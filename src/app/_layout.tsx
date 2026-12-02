import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DB_NAME, migrate } from '@/db/schema';
import { installUndo } from '@/db/undo';
import { AppProvider, useApp } from '@/state/app';
import { DialogHost } from '@/ui/dialog';
import { FONT_MAP } from '@/ui/fonts';
import { ToastHost } from '@/ui/toast';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

async function openDb(db: Parameters<typeof migrate>[0]) {
  await migrate(db);
  await installUndo(db);
}

function Navigator() {
  const { ready, onboarded, theme } = useApp();

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(theme.colors.bg).catch(() => undefined);
  }, [theme.colors.bg]);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);

  if (!ready) return null;

  return (
    <>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.bg }, animation: 'slide_from_right' }}>
        <Stack.Protected guard={!onboarded}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Protected guard={onboarded}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="book/[id]" />
          <Stack.Screen name="manga/[id]" />
          <Stack.Screen name="search/books" />
          <Stack.Screen name="search/manga" />
          <Stack.Screen name="scan" />
          <Stack.Screen name="list/[id]" />
          <Stack.Screen name="archive" />
          <Stack.Screen name="favorite" />
        </Stack.Protected>
      </Stack>
      <ToastHost />
      <DialogHost />
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts(FONT_MAP);
  if (!fontsLoaded) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <SQLiteProvider databaseName={DB_NAME} onInit={openDb}>
          <AppProvider>
            <Navigator />
          </AppProvider>
        </SQLiteProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
