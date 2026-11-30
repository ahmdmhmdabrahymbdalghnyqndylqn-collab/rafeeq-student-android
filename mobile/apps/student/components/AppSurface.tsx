import { type ReactNode } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { useLocale } from '../lib/locale';

// Rafeeq's shared visual language.  Keep the colours centralised so screens
// do not drift back to the older blue-only interface.
export const palette = {
  navy: '#06143C',
  blue: '#0D339D',
  ice: '#EAEDF7',
  ink: '#09173D',
  white: '#FFFFFF',
  muted: '#546492',
  border: '#D3D9E8',
  forest: '#06112F',
  mint: '#204BC5',
  cream: '#DCE0ED',
};
export function AppSurface({ children, style }: { children: ReactNode; style?: ViewStyle }) { const { direction } = useLocale(); return <SafeAreaView style={[styles.safe, { direction }, style]}><View style={styles.page}>{children}</View></SafeAreaView>; }
const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: palette.cream }, page: { flex: 1, backgroundColor: palette.cream } });
