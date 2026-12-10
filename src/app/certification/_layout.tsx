import { Stack } from 'expo-router';

import { useTheme } from '@/theme/ThemeProvider';

/**
 * Parcours d'arrivée du profil TOEIC (A2 à A8) : aucun compte demandé. Ouvert à tous, sans drapeau distant (refus Apple
 * 2.5.19 du 9 décembre 2026, voir `services/certification/drapeau.ts`).
 */
export default function LayoutCertification() {
  const { theme } = useTheme();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.fond.app } }} />;
}
