import {useEffect,useState} from 'react';
import { Animated, Easing, useWindowDimensions, AccessibilityInfo, ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import { AppSurface, palette } from '../components/AppSurface';
import {useAppearance} from '../lib/appearance';
import { useAuth } from '../lib/auth';

export default function EntryScreen() {
  const { configured, ready, session, profileReady, profileComplete } = useAuth();
  const {dark}=useAppearance();
  const {height}=useWindowDimensions();
  const [intro,setIntro]=useState(true);
  const [progress]=useState(()=>new Animated.Value(0));
  useEffect(()=>{
    let active=true;
    const animation=Animated.timing(progress,{toValue:1,duration:2980,easing:Easing.linear,useNativeDriver:true});
    animation.start(({finished})=>{if(active&&finished)setIntro(false);});
    void AccessibilityInfo.isReduceMotionEnabled().then(reduce=>{
      if(active&&reduce){animation.stop();setIntro(false);}
    });
    return ()=>{active=false;animation.stop();};
  },[progress]);
  const tween=(inputRange:number[],outputRange:number[])=>progress.interpolate({inputRange,outputRange,extrapolate:'clamp'});
  if(intro)return <AppSurface><View style={{flex:1,alignItems:'center',justifyContent:'center'}}>
    <Animated.View style={{position:'absolute',width:58,height:58,borderRadius:30,borderWidth:1,borderColor:'#FFF6DA',experimental_backgroundImage:'linear-gradient(150deg,#FFFEF7,#FFECBE88,#AC702EBF,#FFFFFC)',opacity:tween([0,.2,.32],[1,1,0]),transform:[{translateY:tween([0,.23,.32],[-height*.52,-40,-40])},{scaleX:tween([0,.19,.24,.32],[.6,.85,1.2,2])},{scaleY:tween([0,.19,.24,.32],[1.1,1.4,.7,1])}]}}/>
    <Animated.View style={{position:'absolute',width:144,height:144,borderRadius:72,borderWidth:2,borderColor:'#FFE7A3',opacity:tween([.18,.27,.59],[0,1,0]),transform:[{translateY:-40},{scale:tween([.18,.59],[.25,3.3])}]}}/>
    <Animated.View style={{alignItems:'center',opacity:tween([.22,.37,.94,1],[0,1,1,0]),transform:[{translateY:tween([.74,.82,.94,1],[0,-height*.045,-height*.26,-height*.29])},{scale:tween([.22,.43,.55,.75,1],[.17,1.06,1,1,.84])}]}}>
      <View style={{width:188,height:188,borderRadius:94,overflow:'hidden',alignItems:'center',justifyContent:'center',borderWidth:2,borderColor:'#FFFFED',experimental_backgroundImage:'linear-gradient(145deg,#FFFFFFBB,#F4CD8633,#A66B2677,#FFFCDBCC)'}}>
        <Animated.Image source={require('../assets/champagne/0.webp')} resizeMode="contain" style={{width:209,height:209}}/>
        <View style={{position:'absolute',width:171,height:171,borderRadius:86,borderWidth:2,borderColor:'#FFE1A0'}}/>
        <Animated.View style={{position:'absolute',width:55,height:280,experimental_backgroundImage:'linear-gradient(90deg,#FFFFFF00,#FFFEF6DF,#FFFFFF00)',transform:[{translateX:tween([.42,.72],[-165,165])},{rotate:'22deg'}]}}/>
      </View>
      <Animated.View style={{alignItems:'center',opacity:tween([.34,.5,.73,.8],[0,1,1,0])}}>
      <Animated.Text style={{color:dark?'white':'#3B2813',fontSize:47,fontWeight:'900'}}>رفيق</Animated.Text>
      <Animated.Text style={{color:dark?'#E9C9A6':'#805320',fontSize:18,fontWeight:'800',letterSpacing:5}}>Rafeeq</Animated.Text></Animated.View>
    </Animated.View>
  </View></AppSurface>;
  if (!ready) return <AppSurface><View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}><ActivityIndicator size="large" color={palette.blue} /></View></AppSurface>;
  // A student must always pass through account creation/sign-in.  The old
  // conditional allowed an unconfigured release to fall straight into the app.
  if (!session) return <Redirect href="/sign-in" />;
  if (configured && !profileReady) return <AppSurface><View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}><ActivityIndicator size="large" color={palette.blue} /></View></AppSurface>;
  if (configured && !profileComplete) return <Redirect href="/complete-profile" />;
  return <Redirect href="/(tabs)" />;
}
