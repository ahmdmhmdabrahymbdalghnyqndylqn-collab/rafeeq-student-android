import { type ReactNode } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { useLocale } from '../lib/locale';

// Rafeeq's shared visual language.  Keep the colours centralised so screens
// do not drift back to the older blue-only interface.
export const palette = {
  navy: '#063C36',
  blue: '#0B9F7A',
  ice: '#EAF7F2',
  ink: '#093D37',
  white: '#FFFFFF',
  muted: '#65817A',
  border: '#D3E8E0',
  forest: '#062F2C',
  mint: '#20C59B',
  cream: '#F7FCF9',
};
export function AppSurface({ children, style }: { children: ReactNode; style?: ViewStyle }) { const { direction } = useLocale(); return <SafeAreaView style={[styles.safe, { direction }, style]}><View style={styles.page}>{children}</View></SafeAreaView>; }
const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: palette.cream }, page: { flex: 1, backgroundColor: palette.cream } });
