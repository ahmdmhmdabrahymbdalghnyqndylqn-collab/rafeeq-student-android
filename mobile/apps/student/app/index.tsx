import {useEffect,useState} from 'react';
import { Animated, AccessibilityInfo, ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import { AppSurface, palette } from '../components/AppSurface';
import {useAppearance} from '../lib/appearance';
import { useAuth } from '../lib/auth';

export default function EntryScreen() {
  const { configured, ready, session, profileReady, profileComplete } = useAuth();
  const {dark}=useAppearance();
  const [intro,setIntro]=useState(true);
  const [progress]=useState(()=>new Animated.Value(0));
  useEffect(()=>{
    let active=true;
    const animation=Animated.timing(progress,{toValue:1,duration:2750,useNativeDriver:true});
    animation.start(({finished})=>{if(active&&finished)setIntro(false);});
    void AccessibilityInfo.isReduceMotionEnabled().then(reduce=>{
      if(active&&reduce){animation.stop();setIntro(false);}
    });
    return ()=>{active=false;animation.stop();};
  },[progress]);
  if(intro)return <AppSurface><View style={{flex:1,alignItems:'center',justifyContent:'center'}}>
    <Animated.View style={{alignItems:'center',opacity:progress.interpolate({inputRange:[0,.28,1],outputRange:[0,1,1]}),transform:[{scale:progress.interpolate({inputRange:[0,.47,.72,1],outputRange:[.64,1.07,1,1]})}]}}>
    <Animated.Image source={require('../assets/champagne/0.webp')} resizeMode="contain" style={{width:255,height:148,transform:[{scale:1.65}]}}/>
    <Animated.Text style={{color:dark?'white':'#3B2813',fontSize:51,fontWeight:'900',opacity:progress.interpolate({inputRange:[0,.2,.6,1],outputRange:[0,0,1,1]})}}>رفيق</Animated.Text>
    <Animated.Text style={{color:dark?'#E9C9A6':'#916029',fontSize:20,fontWeight:'800',letterSpacing:5,opacity:progress.interpolate({inputRange:[0,.35,.7,1],outputRange:[0,0,1,1]})}}>Rafeeq</Animated.Text></Animated.View>
  </View></AppSurface>;
  if (!ready) return <AppSurface><View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}><ActivityIndicator size="large" color={palette.blue} /></View></AppSurface>;
  // A student must always pass through account creation/sign-in.  The old
  // conditional allowed an unconfigured release to fall straight into the app.
  if (!session) return <Redirect href="/sign-in" />;
  if (configured && !profileReady) return <AppSurface><View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}><ActivityIndicator size="large" color={palette.blue} /></View></AppSurface>;
  if (configured && !profileComplete) return <Redirect href="/complete-profile" />;
  return <Redirect href="/(tabs)" />;
}
