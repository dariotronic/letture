import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp } from '@/state/app';
import { F } from '@/ui/fonts';
import { Icon } from '@/ui/Icon';

export default function TabLayout() {
  const { theme, t, sections } = useApp();
  const { colors } = theme;
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: theme.dark ? colors.surface : '#FFFFFF',
          borderTopColor: colors.border,
          height: 64 + insets.bottom,
          paddingTop: 8,
          paddingBottom: insets.bottom + 8,
        },
        tabBarLabelStyle: { fontFamily: F.semi, fontSize: 11 },
        sceneStyle: { backgroundColor: colors.bg },
      }}>
      <Tabs.Screen name="index" options={{ title: t('tab.home'), tabBarIcon: ({ color }) => <Icon name="home" color={String(color)} /> }} />
      {/* Una sezione spenta nelle impostazioni resta come schermata ma sparisce dalla barra (href: null). */}
      <Tabs.Screen
        name="books"
        options={{ href: sections.books ? undefined : null, title: t('tab.books'), tabBarIcon: ({ color }) => <Icon name="book" color={String(color)} /> }}
      />
      <Tabs.Screen
        name="comics"
        options={{ href: sections.comics ? undefined : null, title: t('tab.comics'), tabBarIcon: ({ color }) => <Icon name="comic" color={String(color)} /> }}
      />
      <Tabs.Screen
        name="manga"
        options={{ href: sections.manga ? undefined : null, title: t('tab.manga'), tabBarIcon: ({ color }) => <Icon name="manga" color={String(color)} /> }}
      />
      <Tabs.Screen name="profile" options={{ title: t('tab.profile'), tabBarIcon: ({ color }) => <Icon name="user" color={String(color)} /> }} />
    </Tabs>
  );
}
