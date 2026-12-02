import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

// Keep the administrator dashboard in the same Rafeeq family without copying
// the student app's content layout.
export const adminPalette = { navy: '#071A20', blue: '#00818B', sky: '#DDF9F7', page: '#FFFFFF', card: '#FFFFFF', ink: '#121B20', muted: '#56666E', border: '#DCE9EB', danger: '#B6353B', success: '#13865D', warning: '#B46A00' };

export function AdminSurface({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <SafeAreaView style={[styles.safe, style]}><View style={styles.page}>{children}</View></SafeAreaView>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: adminPalette.page }, page: { flex: 1, backgroundColor: adminPalette.page } });
