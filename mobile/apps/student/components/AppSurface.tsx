import {useFocusEffect} from 'expo-router';
import {useCallback,useState,type ReactNode} from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Animated,AccessibilityInfo,Easing,Image,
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
  navy: '#071C46',
  blue: '#175DA8',
  ice: '#E3F3FF',
  ink: '#081F42',
  white: '#FFFFFF',
  muted: '#36557A',
  border: '#B6DFFF',
  forest: '#154681',
  mint: '#EAF6FF',
  cream: '#FFFFFF',
  cyan: '#B4DDFF',
  gold: '#316394',
  champagne: '#EAF6FF',
};
export const pearlGlass: ViewStyle = {
  experimental_backgroundImage:
    'linear-gradient(152deg, #FFFFFFB0, #DAF3FF55, #82BCFF26, #FFFFFF80)',
  backgroundColor: '#DAF0FF77',
  borderWidth: 1,
  borderColor: '#FFFFFF',
  borderTopColor: '#FFFFFF',
  borderBottomColor: '#84CAFF',
  shadowColor: '#1469BC',
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.08,
  shadowRadius: 10,
  elevation: 0,
};
export const sapphire: ViewStyle = {
  backgroundColor: '#093671',
  borderWidth: 1,
  borderTopColor: '#88DDFF',
  borderLeftColor: '#3385DB',
  borderRightColor: '#27599B',
  borderBottomColor: '#357BDC',
  shadowColor: '#000000',
  shadowOffset: { width: 0, height: 3 },
  shadowOpacity: 0.18,
  shadowRadius: 5,
  elevation: 3,
};
const darkPearlGlass: ViewStyle = {
  ...pearlGlass,
  experimental_backgroundImage: 'linear-gradient(165deg, #448DD988, #001D4388, #1583DA66)',
  backgroundColor: '#05265588',
  borderColor: '#498BC2',
  borderTopColor: '#6598CF',
  borderBottomColor: '#355F8D',
  shadowColor: '#B4DDFF',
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
          experimental_backgroundImage: gold
            ? 'linear-gradient(145deg, #B1E5FF, #79BFFF, #D9F3FF)'
            : 'linear-gradient(165deg, #166CB3, #032451, #125687)',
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
      <View style={{position:'absolute',inset:0,backgroundColor:dark?'#1767AD12':'#F3FBFF25',experimental_backgroundImage:'linear-gradient(132deg,#FFFFFF36,transparent 28%,#FFFFFF0D 55%,#8BCEFF24)'}}/>
      <View
        style={{
          position: 'absolute',
          inset: 2,
          borderRadius: Math.max(0, radius - 2),
          borderWidth: 1,
          borderColor: dark ? '#59BEFF60' : '#FFFFFFA6',
          borderTopColor: '#FFFFFFCC',
          borderBottomColor: '#59BEFF99',
        }}
      />
      <View
        style={{
          position: 'absolute',
          left: '14%',
          top: 1,
          width: '40%',
          height: 2,
          experimental_backgroundImage: 'linear-gradient(90deg,transparent,#FFFFFF,transparent)',
        }}
      />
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
  const [progress]=useState(()=>new Animated.Value(1));
  useFocusEffect(useCallback(()=>{
    let active=true;
    void AccessibilityInfo.isReduceMotionEnabled().then(reduce=>{
      if(!active||reduce)return;
      progress.setValue(0);
      Animated.timing(progress,{toValue:1,duration:245,easing:Easing.out(Easing.cubic),useNativeDriver:true}).start();
    });
    return ()=>{active=false;progress.stopAnimation();progress.setValue(1)};
  },[progress]));

  const { dark } = useAppearance();
  return (
    <View
      style={[
        styles.outer,
        { backgroundColor: dark ? '#041833' : home || light ? '#FFFFFF' : '#071C46' },
      ]}
    >
      <SafeAreaView
        edges={tabbed ? ['top', 'left', 'right'] : ['top', 'left', 'right', 'bottom']}
        style={[styles.safe, { direction, backgroundColor: dark ? '#041833' : '#C6E6FF' }, style]}
      >
        <View style={[styles.page, { backgroundColor: dark ? '#041833' : '#C6E6FF' }]}>
          <Image
            accessible={false}
            resizeMode="stretch"
            source={
              dark
                ? require('../assets/crystal/silk0.webp')
                : require('../assets/crystal/silk1.webp')
            }
            style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]}
          />
          <Animated.View style={{flex:1,minHeight:0,opacity:progress.interpolate({inputRange:[0,1],outputRange:[.55,1]}),transform:[{scale:progress.interpolate({inputRange:[0,1],outputRange:[.89,1]})}]}}>{children}</Animated.View>
        </View>
      </SafeAreaView>
    </View>
  );
}
const styles = StyleSheet.create({
  outer: { flex: 1, backgroundColor: '#FFFFFF' },
  safe: { flex: 1, backgroundColor: '#071C46' },
  page: { flex: 1, minHeight: 0, backgroundColor: 'transparent' },
});
