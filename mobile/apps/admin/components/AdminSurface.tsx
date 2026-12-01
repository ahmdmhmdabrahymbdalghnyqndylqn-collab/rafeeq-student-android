import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

// Keep the administrator dashboard in the same Rafeeq family without copying
// the student app's content layout.
export const adminPalette = { navy: '#151619', blue: '#34363C', sky: '#E9EAED', page: '#FFFFFF', card: '#FFFFFF', ink: '#151619', muted: '#63666D', border: '#E5E6E9', danger: '#B6353B', success: '#13865D', warning: '#B46A00' };

export function AdminSurface({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <SafeAreaView style={[styles.safe, style]}><View style={styles.page}>{children}</View></SafeAreaView>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: adminPalette.page }, page: { flex: 1, backgroundColor: adminPalette.page } });
