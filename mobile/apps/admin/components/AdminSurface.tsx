import type { ReactNode } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

// Admin-only visual identity based on the Admin Dashboard V2 reference.
export const adminPalette = { navy: '#102F47', blue: '#087E9E', sky: '#D9F3F6', page: '#D9E9F1', card: '#F6FBFD', ink: '#16394C', muted: '#4D697A', border: '#C1DAE4', danger: '#A83243', success: '#087D69', warning: '#946000' };

export function AdminSurface({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <SafeAreaView style={[styles.safe, style]}><View style={styles.page}><View pointerEvents="none" style={styles.glowTop}/><View pointerEvents="none" style={styles.glowBottom}/>{children}</View></SafeAreaView>;
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: adminPalette.page },
  page: { flex: 1, backgroundColor: adminPalette.page, overflow: 'hidden' },
  glowTop: { position: 'absolute', width: 430, height: 430, borderRadius: 215, top: -240, left: -130, backgroundColor: '#A7DCE5', opacity: 0.6 },
  glowBottom: { position: 'absolute', width: 520, height: 520, borderRadius: 260, bottom: -330, right: -200, backgroundColor: '#A4C8E1', opacity: 0.5 },
});
