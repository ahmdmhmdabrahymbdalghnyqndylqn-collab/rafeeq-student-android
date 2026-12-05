import {useEffect} from 'react';
import {supabase} from '../../lib/supabase';
import { ActivityIndicator, AppState, Image, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Redirect, Tabs } from 'expo-router';
import { LiquidTabs } from '../../components/LiquidTabs';
import {useCompetitionPush} from '../../lib/competition-push';
import {trackUsage} from '../../lib/usage';
import { useAppearance } from '../../lib/appearance';
import { artwork } from '../../components/Premium';
import { Material, sapphire, AppSurface, palette } from '../../components/AppSurface';
import { useAuth } from '../../lib/auth';
import { useLocale } from '../../lib/locale';

export default function StudentTabsLayout() {
  const {dark}=useAppearance();
  const insets = useSafeAreaInsets();
  const { t } = useLocale();
  const { configured, ready, session, profileReady, profileComplete } = useAuth();
  const userId=session?.user.id;
  useCompetitionPush(profileComplete?userId:undefined);
  useEffect(()=>{const client=supabase;if(!client||!userId)return;const touch=(online:boolean)=>{void client.rpc('rafeeq_touch_presence',{is_online:online});};if(AppState.currentState!=='background'&&AppState.currentState!=='inactive')touch(true);const timer=setInterval(()=>{if(AppState.currentState==='active')touch(true);},25000);const subscription=AppState.addEventListener('change',state=>{if(state==='active')touch(true);});return()=>{clearInterval(timer);subscription.remove();void client.rpc('rafeeq_touch_presence',{is_online:false});};},[userId]);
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
    height: 65 + insets.bottom,
    paddingBottom: Math.max(4, insets.bottom),
    paddingTop: 5,
    ...sapphire,
    borderRadius: 27,
    marginHorizontal: 8,
    marginBottom: 0,
    backgroundColor: '#101010',
    borderTopColor: '#373737',
    direction: 'ltr' as const,
  };
  return (
    <Tabs
      tabBar={props=><LiquidTabs {...props} entries={routes}/>}
      screenOptions={{
        headerShown: false,
        sceneStyle:{backgroundColor:dark?'#242424':'#FFFFFF'},
        tabBarStyle: bar,
        tabBarBackground: () => <Material dark radius={27} />,
        tabBarLabelStyle: {fontSize: 10,fontWeight:'700',marginTop:1},
        tabBarActiveTintColor: '#F6F6F6',
        tabBarInactiveTintColor: '#F2F3F5',
        tabBarHideOnKeyboard: true,
        animation: 'shift',
        freezeOnBlur: true,
      }}
    >
      {routes.map(([name, label, icon]) => (
        <Tabs.Screen
          key={name}
          name={name}
          listeners={{focus:()=>{void trackUsage(name==='index'?'home':name);}}}
          options={{
            title: label,
            tabBarStyle: bar,
            tabBarIcon: ({ focused }) => (
              <View style={focused ? { borderRadius: 29, width:54,height:54,alignItems:'center',justifyContent:'center',marginTop:-7 } : {width:40,height:38,alignItems:'center',justifyContent:'center'}}>{focused&&<Image source={artwork.navActive} style={{position:'absolute',width:58,height:58}}/>}<Image
                source={focused&&name==='index'?artwork.homeFilled:icon}
                style={{
                  width: focused ? 29 : 24,
                  height: focused ? 29 : 25,
                  borderRadius: 8,
                  opacity: 1,
                  tintColor: focused&&name==='index'?undefined:focused?'#FFFFFF':'#D5D5D5',resizeMode:'contain',
                }}
              /></View>
            ),
          }}
        />
      ))}
    </Tabs>
  );
}
