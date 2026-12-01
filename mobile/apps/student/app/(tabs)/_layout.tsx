import {useEffect} from 'react';
import {supabase} from '../../lib/supabase';
import { ActivityIndicator, AppState, Image, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Redirect, Tabs } from 'expo-router';
import { Material, sapphire, AppSurface, palette } from '../../components/AppSurface';
import { useAuth } from '../../lib/auth';
import { useLocale } from '../../lib/locale';

export default function StudentTabsLayout() {
  const insets = useSafeAreaInsets();
  const { t } = useLocale();
  const { configured, ready, session, profileReady, profileComplete } = useAuth();
  const userId=session?.user.id;
  useEffect(()=>{const client=supabase;if(!client||!userId)return;const touch=(online:boolean)=>{void client.rpc('rafeeq_touch_presence',{is_online:online});};touch(AppState.currentState==='active');const timer=setInterval(()=>{if(AppState.currentState==='active')touch(true);},25000);const subscription=AppState.addEventListener('change',state=>touch(state==='active'));return()=>{clearInterval(timer);subscription.remove();touch(false);};},[userId]);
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
    ['teacher', t('teacher'), require('../../assets/material/nav-teacher.png')],
    ['competition', t('competition'), require('../../assets/material/nav-competition.png')],
    ['index', t('home'), require('../../assets/material/nav-home.png')],
    ['library', t('library'), require('../../assets/material/nav-library.png')],
    ['planner', t('planner'), require('../../assets/material/nav-planner.png')],
  ] as const;
  const bar = {
    height: 55 + insets.bottom,
    paddingBottom: Math.max(4, insets.bottom),
    paddingTop: 4,
    ...sapphire,
    borderRadius: 23,
    marginHorizontal: 4,
    marginBottom: 0,
    backgroundColor: '#11161E',
    borderTopColor: '#343940',
    direction: 'ltr' as const,
  };
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle:{backgroundColor:'#FAFAFB'},
        tabBarStyle: bar,
        tabBarBackground: () => <Material dark radius={24} />,
        tabBarLabelStyle: {fontSize: 10,fontWeight:'700',marginTop:3},
        tabBarActiveTintColor: '#F4C76D',
        tabBarInactiveTintColor: '#F2F3F5',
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
            tabBarStyle: bar,
            tabBarIcon: ({ focused }) => (
              <View style={focused ? { ...sapphire, borderRadius: 28, borderColor:'#E4B652', width:46,height:46,alignItems:'center',justifyContent:'center',overflow:'hidden',marginTop:-8 } : {width:40,height:37,alignItems:'center',justifyContent:'center'}}>{focused&&<Material dark radius={28}/>}<Image
                source={icon}
                style={{
                  width: name === 'index' ? 27 : 23,
                  height: name === 'index' ? 35 : 25,
                  borderRadius: 8,
                  opacity: 1,
                  tintColor: focused ? '#F4C76D' : '#FFFFFF',
                }}
              /></View>
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
