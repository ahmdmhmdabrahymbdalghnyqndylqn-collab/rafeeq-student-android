import { type ReactNode } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image, Pressable, StyleSheet, View, type ViewStyle, type ViewProps, type PressableProps } from 'react-native';
import { useLocale } from '../lib/locale';

export const palette = {
 navy:'#08152F', blue:'#20559C', ice:'#EBF0FB', ink:'#0C1735', white:'#FFFFFF',
 muted:'#485B78', border:'#D4DEEF', forest:'#08152F', mint:'#20559C', cream:'#DCE4F7',
 cyan:'#38CBFF', gold:'#AD7935', champagne:'#FFE4A3',
};
export const pearlGlass: ViewStyle = {
 backgroundColor:'rgba(245,246,253,0.42)', borderWidth:1,
 borderTopColor:'#FFFFFF', borderLeftColor:'#FFFFFF', borderRightColor:'#B9C8E5',
 borderBottomColor:'#E1C48B', borderBottomWidth:2,
 shadowColor:'#587399', shadowOffset:{width:0,height:4}, shadowOpacity:0.23, shadowRadius:10, elevation:3,
};
export const sapphire: ViewStyle = {
 backgroundColor:palette.navy, borderWidth:1, borderTopColor:'#79D8FF', borderLeftColor:'#4C91D5',
 borderRightColor:'#20559C', borderBottomColor:'#FFE4A3', borderBottomWidth:2,
};
const glassImage=require('../assets/material/pearl.png');
const jewelImage=require('../assets/material/sapphire.png');
const backdrop=require('../assets/material/backdrop.png');
export function Material({dark=false,radius=20}:{dark?:boolean;radius?:number}) {
 return <View pointerEvents="none" accessible={false} style={[StyleSheet.absoluteFill,{borderRadius:radius,overflow:'hidden'}]}><Image source={dark?jewelImage:glassImage} resizeMode="stretch" style={[StyleSheet.absoluteFill,{width:"100%",height:"100%"}]} accessible={false}/></View>;
}
export function GlassPanel({children,style,...props}:ViewProps) {
 const radius=StyleSheet.flatten(style)?.borderRadius;
 return <View {...props} style={[pearlGlass,style]}><Material radius={typeof radius==='number'?radius:20}/>{children}</View>;
}
export function GlassPressable({children,style,...props}:PressableProps) {
 return <Pressable {...props} style={state=>[pearlGlass,typeof style==='function'?style(state):style,state.pressed&&{opacity:0.89}]}>{state=>{const radius=StyleSheet.flatten(typeof style==='function'?style(state):style)?.borderRadius;return <><Material radius={typeof radius==='number'?radius:20}/>{typeof children==='function'?children(state):children}</>;}}</Pressable>;
}
export function AppSurface({children,style}:{children:ReactNode;style?:ViewStyle}) {
 const {direction}=useLocale();
 return <SafeAreaView style={[styles.safe,{direction},style]}><View style={styles.page}><Image source={backdrop} resizeMode="stretch" style={[StyleSheet.absoluteFill,{width:"100%",height:"100%"}]} accessible={false}/>{children}</View></SafeAreaView>;
}
const styles=StyleSheet.create({safe:{flex:1,backgroundColor:palette.cream},page:{flex:1,minHeight:0,backgroundColor:palette.cream}});
