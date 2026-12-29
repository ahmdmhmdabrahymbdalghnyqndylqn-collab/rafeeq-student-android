import {useEffect,useRef,useState} from 'react';
import { Animated, AccessibilityInfo, ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import { AppSurface, palette } from '../components/AppSurface';
import { useAuth } from '../lib/auth';

export default function EntryScreen() {
  const { configured, ready, session, profileReady, profileComplete } = useAuth();
  const [intro,setIntro]=useState(true);
  const progress=useRef(new Animated.Value(0)).current;
  useEffect(()=>{
    let active=true;
    const animation=Animated.timing(progress,{toValue:1,duration:580,useNativeDriver:true});
    animation.start(({finished})=>{if(active&&finished)setIntro(false);});
    void AccessibilityInfo.isReduceMotionEnabled().then(reduce=>{
      if(active&&reduce){animation.stop();setIntro(false);}
    });
    return ()=>{active=false;animation.stop();};
  },[progress]);
  if(intro)return <AppSurface><View style={{flex:1,alignItems:'center',justifyContent:'center'}}>
    <Animated.Image source={require('../assets/crystal/adaptive.png')} style={{width:300,height:300,opacity:progress,
      transform:[{scale:progress.interpolate({inputRange:[0,.8,1],outputRange:[.82,1.04,1]})}]}}/>
  </View></AppSurface>;
  if (!ready) return <AppSurface><View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}><ActivityIndicator size="large" color={palette.blue} /></View></AppSurface>;
  // A student must always pass through account creation/sign-in.  The old
  // conditional allowed an unconfigured release to fall straight into the app.
  if (!session) return <Redirect href="/sign-in" />;
  if (configured && !profileReady) return <AppSurface><View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}><ActivityIndicator size="large" color={palette.blue} /></View></AppSurface>;
  if (configured && !profileComplete) return <Redirect href="/complete-profile" />;
  return <Redirect href="/(tabs)" />;
}
