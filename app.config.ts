import type { ConfigContext, ExpoConfig } from 'expo/config';

import pkg from './package.json';

// La CI passa la versione calcolata dai commit; in locale vale quella di package.json.
const version = process.env.APP_VERSION ?? pkg.version;
const [major, minor, patch] = version.split('.').map((n: string) => parseInt(n, 10) || 0);
const versionCode = major * 1_000_000 + minor * 1_000 + patch;
// APP_VARIANT=preview: build di prova da installare accanto all'app vera, senza toccarne i dati.
const preview = process.env.APP_VARIANT === 'preview';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: preview ? 'Letture (prova)' : 'Letture',
  slug: 'letture',
  version,
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'letture',
  userInterfaceStyle: 'automatic',
  android: {
    package: preview ? 'io.github.dariotronic.letture.preview' : 'io.github.dariotronic.letture',
    versionCode,
    adaptiveIcon: {
      backgroundColor: '#B4573A',
      foregroundImage: './assets/images/android-icon-foreground.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    permissions: ['android.permission.REQUEST_INSTALL_PACKAGES'],
    blockedPermissions: ['android.permission.RECORD_AUDIO'],
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    'expo-router',
    ['expo-splash-screen', { backgroundColor: '#F7F5F0', image: './assets/images/splash-icon.png', imageWidth: 120, dark: { backgroundColor: '#121110' } }],
    'expo-sqlite',
    ['expo-localization', { supportedLocales: ['it', 'en'] }],
    ['expo-camera', { cameraPermission: 'Letture usa la fotocamera per leggere il codice ISBN dei libri.', recordAudioAndroid: false }],
    ['expo-image-picker', { photosPermission: false, microphonePermission: false, cameraPermission: 'Letture usa la fotocamera per fotografare le copertine.' }],
    './plugins/withReleaseSigning.js',
  ],
  experiments: { typedRoutes: true, reactCompiler: true },
});
