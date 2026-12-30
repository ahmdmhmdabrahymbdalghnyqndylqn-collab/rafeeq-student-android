import {tap,useFeedback} from '../lib/feedback';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Animated, AppState,Platform,useWindowDimensions,
  AccessibilityInfo,
  Easing,
  Image,
  Pressable,
  StyleSheet,
  View,
  type ViewStyle,
  type ViewProps,
  type PressableProps,
} from 'react-native';
import { useAppearance, nightStyle } from '../lib/appearance';
import { useLocale } from '../lib/locale';
export const palette = {
  navy: '#3A2813',
  blue: '#8C6233',
  ice: '#FAF1E8',
  ink: '#372613',
  white: '#FFFFFF',
  muted: '#6D5943',
  border: '#F1DCC4',
  forest: '#6C4D2A',
  mint: '#FBF5EE',
  cream: '#FFFFFF',
  cyan: '#F0DBC3',
  gold: '#816444',
  champagne: '#FBF5EE',
};
export const pearlGlass: ViewStyle = {
  borderRadius: 22,
  experimental_backgroundImage: 'linear-gradient(152deg, #FFFFFFB0, #F8EDE155, #E7C39A26, #FFFFFF80)',
  backgroundColor: '#F8EDE177',
  borderWidth: 1,
  borderColor: '#FFFFFF',
  borderTopColor: '#FFFFFF',
  borderBottomColor: '#E7C49C',
  shadowColor: '#9B6B35',
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.08,
  shadowRadius: 10,
  elevation: 0,
};
export const sapphire: ViewStyle = {
  backgroundColor: '#5D3F1D',
  borderWidth: 1,
  borderTopColor: '#E8C69F',
  borderLeftColor: '#BA8A54',
  borderRightColor: '#84633E',
  borderBottomColor: '#BB8B56',
  shadowColor: '#000000',
  shadowOffset: { width: 0, height: 3 },
  shadowOpacity: 0.18,
  shadowRadius: 5,
  elevation: 3,
};
const darkPearlGlass: ViewStyle = {
  ...pearlGlass,
  experimental_backgroundImage: 'linear-gradient(165deg, #BC916188, #36230D88, #B47B3B66)',
  backgroundColor: '#452E1588',
  borderColor: '#AA8861',
  borderTopColor: '#BA9C7A',
  borderBottomColor: '#7C6346',
  shadowColor: '#F0DBC3',
  shadowOpacity: 0.12,
  shadowRadius: 8,
};
export function Material({
  dark = false,
  gold = false,
  radius = 20,
}: {
  dark?: boolean;
  gold?: boolean;
  radius?: number;
}) {
  if (!dark && !gold) return null;
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {
          borderRadius: radius,
          backgroundColor: gold ? "#F5DCB0" : "#583817",
          experimental_backgroundImage: gold
            ? 'linear-gradient(155deg, #FFFDF5 0%, #F9EBD2 32%, #DFB777 61%, #FFEBC5 88%, #FFFDF7 100%)'
            : 'linear-gradient(165deg, #946735, #422B12, #704E29)',
        },
      ]}
    />
  );
}
export function GlassSheen({
  radius = 20,
  dark = false,
}: {
  radius?: number;
  dark?: boolean;
  gold?: boolean;
}) {
  return (
    <View
      pointerEvents="none"
      accessible={false}
      style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}
    >
      <View
        style={{
          position: 'absolute',
          inset: 1,
          borderRadius: radius,
          borderWidth: 2,
          borderTopColor: '#FFF9E9BB',
          borderLeftColor: '#FFF5DA85',
          borderRightColor: '#C3996C55',
          borderBottomColor: dark ? '#D4A97180' : '#FFFFFFB8',
        }}
      />
      <View
        style={{
          position: 'absolute',
          inset: 4,
          borderRadius: Math.max(0, radius - 4),
          borderWidth: 1,
          borderColor: dark ? '#FFE0B457' : '#FFFFFFCC',
          borderBottomColor: '#D5A46288',
          experimental_backgroundImage:
            'linear-gradient(145deg,#FFFFFF21,transparent 34%,#D8A35909 74%,#FFF5DC30)',
        }}
      />
      {[true, false].map((top) => (
        <View
          key={String(top)}
          style={{
            position: 'absolute',
            ...(top ? { left: '18%', top: 1 } : { right: '15%', bottom: 1 }),
            width: '19%',
            height: 2,
            borderRadius: 4,
            experimental_backgroundImage: 'linear-gradient(90deg,transparent,#FFFDF6,transparent)',
          }}
        />
      ))}
    </View>
  );
}
export function GlassPanel({ children, style, ...props }: ViewProps) {
  const { dark } = useAppearance();
  const combined = StyleSheet.flatten([dark ? darkPearlGlass : pearlGlass, style]);
  return (
    <View {...props} style={dark ? nightStyle(combined ?? {}) : combined}>
      <GlassSheen
        dark={dark}
        radius={typeof combined?.borderRadius === 'number' ? combined.borderRadius : 20}
      />
      {children}
    </View>
  );
}
export function GlassPressable({ children, style, ...props }: PressableProps) {
  const { dark } = useAppearance();
  return (
    <Pressable
      {...props}
      onPress={props.onPress?event=>{tap();props.onPress?.(event)}:undefined}
      style={(state) => {
        const combined = StyleSheet.flatten([
          dark ? darkPearlGlass : pearlGlass,
          typeof style === 'function' ? style(state) : style,
          state.pressed && { opacity: 0.86 },
        ]);
        return dark ? nightStyle(combined ?? {}) : combined;
      }}
    >
      {(state) => {
        const resolved = StyleSheet.flatten(typeof style === 'function' ? style(state) : style);
        return (
          <>
            <GlassSheen
              dark={dark}
              radius={typeof resolved?.borderRadius === 'number' ? resolved.borderRadius : 20}
            />
            {typeof children === 'function' ? children(state) : children}
          </>
        );
      }}
    </Pressable>
  );
}
export function AppSurface({
  children,
  style,
  tabbed = false,
  home = false,
  light = true,
}: {
  children: ReactNode;
  style?: ViewStyle;
  tabbed?: boolean;
  home?: boolean;
  light?: boolean;
}) {
  const { direction } = useLocale();
  const {motion}=useFeedback();
  const {width}=useWindowDimensions();
  const [shine]=useState(()=>new Animated.Value(1));
  const [tilt]=useState(()=>new Animated.Value(0));
  const [progress] = useState(() => new Animated.Value(1));
  useFocusEffect(
    useCallback(() => {
      let active = true;
      let subscription:{remove:()=>void}|undefined;
      let state:{remove:()=>void}|undefined;
      if(!motion)return;
      void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
        if (!active || reduce) return;
        shine.setValue(0);
        Animated.timing(shine,{toValue:1,duration:1050,delay:100,easing:Easing.inOut(Easing.quad),isInteraction:false,useNativeDriver:true}).start();
        if(home&&Platform.OS==='android'){
          void import('expo-sensors').then(async({Accelerometer})=>{
            if(!await Accelerometer.isAvailableAsync()||!active)return;
            const observe=()=>{
              if(!active||subscription)return;
              Accelerometer.setUpdateInterval(130);
              subscription=Accelerometer.addListener(({x})=>{
                Animated.timing(tilt,{toValue:Math.min(1,Math.max(-1,x*2.2)),duration:170,isInteraction:false,useNativeDriver:true}).start();
              });
            };
            if(AppState.currentState==='active')observe();
            state=AppState.addEventListener('change',v=>{if(v==='active')observe();else{subscription?.remove();subscription=undefined}});
          }).catch(()=>undefined)
        }
        progress.setValue(0);
        Animated.timing(progress, {
          toValue: 1,
          duration: 205,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start();
      });
      return () => {
        active = false;
        subscription?.remove();state?.remove();
        shine.stopAnimation();shine.setValue(1);tilt.stopAnimation();tilt.setValue(0);
        progress.stopAnimation();
        progress.setValue(1);
      };
    }, [progress,shine,tilt,motion,home]),
  );

  const { dark } = useAppearance();
  return (
    <View
      style={[
        styles.outer,
        { backgroundColor: dark ? '#2A1C0D' : home || light ? '#FFFFFF' : '#3A2813' },
      ]}
    >
      <SafeAreaView
        edges={tabbed ? ['top', 'left', 'right'] : ['top', 'left', 'right', 'bottom']}
        style={[styles.safe, { direction, backgroundColor: dark ? '#2A1C0D' : '#F4E3D1' }, style]}
      >
        <View style={[styles.page, { backgroundColor: dark ? '#2A1C0D' : '#F4E3D1' }]}>
          <Image
            accessible={false}
            resizeMode="stretch"
            source={
              dark ? require('../assets/champagne/bg0.webp') : require('../assets/champagne/bg1.webp')
            }
            style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]}
          />
          <Animated.View
            style={{
              flex: 1,
              minHeight: 0,
              opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }),
              transform: [
                { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.91, 1] }) },
              ],
            }}
          >
            {children}
          </Animated.View>
          <View pointerEvents="none" style={[StyleSheet.absoluteFill,{overflow:'hidden'}]}>
            {home&&<Animated.View style={{position:'absolute',height:'135%',top:'-20%',width:90,left:'35%',opacity:tilt.interpolate({inputRange:[-1,0,1],outputRange:[.26,0,.26]}),experimental_backgroundImage:'linear-gradient(90deg,#FFFFFF00,#FFE8B8,#FFFFFF00)',transform:[{translateX:Animated.multiply(tilt,width*.36)},{rotate:'24deg'}]}}/>}
            <Animated.View testID="pearl-sweep" style={{height:'180%',width:'34%',position:'absolute',top:'-40%',left:'33%',experimental_backgroundImage:'linear-gradient(90deg,#FFF7E200,#FFEBC48C,#FFFFFF,#FFE8B577,#FFFFFF00)',opacity:shine.interpolate({inputRange:[0,.36,.65,1],outputRange:[0,dark?.28:.42,dark?.24:.38,0]}),transform:[{translateX:shine.interpolate({inputRange:[0,1],outputRange:[-width,width]})},{rotate:'22deg'}]}}>
              <View style={{height:'100%',width:1.5,backgroundColor:'#FFFFFF',alignSelf:'center'}}/>
            </Animated.View>
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}
const styles = StyleSheet.create({
  outer: { flex: 1, backgroundColor: '#FFFFFF' },
  safe: { flex: 1, backgroundColor: '#3A2813' },
  page: { flex: 1, minHeight: 0, backgroundColor: 'transparent' },
});
