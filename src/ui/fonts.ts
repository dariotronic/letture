import {
  Montserrat_400Regular,
  Montserrat_500Medium,
  Montserrat_600SemiBold,
  Montserrat_700Bold,
} from '@expo-google-fonts/montserrat';
import { Spectral_400Regular_Italic, Spectral_600SemiBold, Spectral_700Bold } from '@expo-google-fonts/spectral';

export const FONT_MAP = {
  Montserrat_400Regular,
  Montserrat_500Medium,
  Montserrat_600SemiBold,
  Montserrat_700Bold,
  Spectral_400Regular_Italic,
  Spectral_600SemiBold,
  Spectral_700Bold,
};

export const F = {
  title: 'Spectral_600SemiBold',
  titleBold: 'Spectral_700Bold',
  italic: 'Spectral_400Regular_Italic',
  body: 'Montserrat_400Regular',
  medium: 'Montserrat_500Medium',
  semi: 'Montserrat_600SemiBold',
  bold: 'Montserrat_700Bold',
} as const;
