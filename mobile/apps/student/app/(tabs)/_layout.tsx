import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Redirect, Tabs } from 'expo-router';
import { AppSurface, palette } from '../../components/AppSurface';
import { useAuth } from '../../lib/auth';
import { useLocale } from '../../lib/locale';

export default function StudentTabsLayout() {
  const { t } = useLocale();
  const { configured, ready, session, profileReady, profileComplete } = useAuth();
  if (!ready) return <AppSurface><View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}><ActivityIndicator size="large" color={palette.blue} /></View></AppSurface>;
  if (!session) return <Redirect href="/sign-in" />;
  if (configured && !profileReady) return <AppSurface><View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}><ActivityIndicator size="large" color={palette.blue} /></View></AppSurface>;
  if (configured && !profileComplete) return <Redirect href="/complete-profile" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: palette.forest,
        tabBarInactiveTintColor: palette.muted,
        tabBarStyle: styles.tabBar,
        tabBarLabelStyle: styles.tabLabel,
        tabBarItemStyle: styles.tabItem,
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('home'), tabBarIcon: ({ focused }) => <TabMark label="⌂" focused={focused} /> }} />
      <Tabs.Screen name="teacher" options={{ title: t('teacher'), tabBarIcon: ({ focused }) => <TabMark label="✎" focused={focused} /> }} />
      <Tabs.Screen name="planner" options={{ href: null }} />
      <Tabs.Screen name="competition" options={{ title: t('competition'), tabBarIcon: ({ focused }) => <TabMark label="🏆" focused={focused} /> }} />
      <Tabs.Screen name="library" options={{ title: t('library'), tabBarIcon: ({ focused }) => <TabMark label="▤" focused={focused} /> }} />
    </Tabs>
  );
}

function TabMark({ focused, label }: { focused: boolean; label: string }) {
  return <View style={[styles.tabMark, focused && styles.tabMarkActive]}><Text style={[styles.tabMarkText, focused && styles.tabMarkTextActive]}>{label}</Text></View>;
}

const styles = StyleSheet.create({
  tabBar: { borderRadius:26,marginHorizontal:8,marginBottom:5,borderWidth:1,borderColor:'#E8FFF7',elevation:6,height: 70, paddingTop: 8, paddingBottom: 8, backgroundColor: '#F9FFFC', borderTopColor: '#DCEEE7' },
  tabLabel: { fontSize: 10, fontWeight: '800', marginTop: 0 },
  tabItem: { paddingTop: 0 },
  tabMark: { width: 27, height: 27, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EAF7F2' },
  tabMarkActive: { backgroundColor: '#00795F',borderRadius:16 },
  tabMarkText: { color: palette.muted, fontSize: 17, fontWeight: '900' },
  tabMarkTextActive: { color: palette.white },
});
