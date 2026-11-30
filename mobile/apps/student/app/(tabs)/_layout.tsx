import { ActivityIndicator, Image, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Redirect, Tabs } from 'expo-router';
import { pearlGlass, sapphire, AppSurface, palette } from '../../components/AppSurface';
import { useAuth } from '../../lib/auth';
import { useLocale } from '../../lib/locale';

export default function StudentTabsLayout() {
  const insets = useSafeAreaInsets();
  const { t } = useLocale();
  const { configured, ready, session, profileReady, profileComplete } = useAuth();
  if (!ready)
    return (
      <AppSurface>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <ActivityIndicator size="large" color={palette.blue} />
        </View>
      </AppSurface>
    );
  if (!session) return <Redirect href="/sign-in" />;
  if (configured && !profileReady)
    return (
      <AppSurface>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <ActivityIndicator size="large" color={palette.blue} />
        </View>
      </AppSurface>
    );
  if (configured && !profileComplete) return <Redirect href="/complete-profile" />;
  const routes = [
    ['teacher', t('teacher'), require('../../assets/blue/nav-teacher.jpg')],
    ['competition', t('competition'), require('../../assets/blue/nav-competition.jpg')],
    ['index', t('home'), require('../../assets/blue/home.jpg')],
    ['library', t('library'), require('../../assets/blue/nav-library.jpg')],
    ['planner', t('planner'), require('../../assets/blue/nav-planner.jpg')],
  ] as const;
  const bar = {
    height: 60 + insets.bottom,
    paddingBottom: Math.max(4, insets.bottom),
    paddingTop: 4,
    ...pearlGlass,
    borderRadius: 23,
    borderTopColor: '#FFFFFF',
    direction: 'ltr' as const,
  };
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: bar,
        tabBarActiveTintColor: '#174985',
        tabBarInactiveTintColor: '#32496C',
        tabBarHideOnKeyboard: true,
        animation: 'fade',
      }}
    >
      {routes.map(([name, label, icon]) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title: label,
            tabBarStyle: name === 'teacher' ? { display: 'none' } : bar,
            tabBarIcon: ({ focused }) => (
              <View style={focused ? { ...sapphire, borderRadius: 20, paddingHorizontal: 6, borderBottomWidth: 1, borderBottomColor: '#FFE4A3' } : undefined}><Image
                source={icon}
                style={{
                  width: name === 'index' ? 37 : 25,
                  height: name === 'index' ? 37 : 23,
                  borderRadius: 8,
                  opacity: focused ? 1 : 0.82,
                }}
              /></View>
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
