import { type ReactNode } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { useLocale } from '../lib/locale';

// Rafeeq's shared visual language.  Keep the colours centralised so screens
// do not drift back to the older blue-only interface.
export const palette = {
  navy: '#08152F',
  blue: '#20559C',
  ice: '#EBF0FB',
  ink: '#0C1735',
  white: '#FFFFFF',
  muted: '#485B78',
  border: '#D4DEEF',
  forest: '#08152F',
  mint: '#20559C',
  cream: '#DCE4F7',
};
export const pearlGlass: ViewStyle = {
  backgroundColor: 'rgba(245,246,253,0.46)',
  experimental_backgroundImage: 'linear-gradient(134deg, rgba(255,255,255,0.86) 0%, rgba(255,255,255,0.18) 19%, rgba(185,200,229,0.24) 20%, rgba(245,246,253,0.32) 48%, rgba(255,255,255,0.7) 77%, rgba(185,200,229,0.46) 98%)',
  borderWidth: 1,
  borderTopColor: '#FFFFFF',
  borderLeftColor: '#F5F6FD',
  borderRightColor: '#C4D1E8',
  borderBottomColor: '#D8CDB6',
  borderBottomWidth: 2,
  boxShadow: '0px 3px 5px rgba(55,76,111,0.19)',
};
export const sapphire: ViewStyle = {
  backgroundColor: palette.navy,
  experimental_backgroundImage: 'linear-gradient(145deg, #38CBFF 0%, #20559C 11%, #08152F 54%, #20559C 93%, #FFE4A3 100%)',
};
export function AppSurface({ children, style }: { children: ReactNode; style?: ViewStyle }) { const { direction } = useLocale(); return <SafeAreaView style={[styles.safe, { direction }, style]}><View style={styles.page}>{children}</View></SafeAreaView>; }
const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: palette.cream }, page: { flex: 1, backgroundColor: palette.cream,
  experimental_backgroundImage: 'linear-gradient(138deg, #F5F6FD 0%, #DCE4F7 27%, #B9C8E5 41%, #EEF1FB 53%, #DCE4F7 71%, #B9C8E5 100%)' } });
