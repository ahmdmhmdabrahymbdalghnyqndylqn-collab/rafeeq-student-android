import { type ReactNode } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image, Pressable, StyleSheet, View, type ViewStyle, type ViewProps, type PressableProps } from 'react-native';
import { useLocale } from '../lib/locale';
export const palette={navy:'#08152F',blue:'#20559C',ice:'#DCE8FA',ink:'#0C1735',white:'#FFFFFF',muted:'#485B78',border:'#D9E5FA',forest:'#08152F',mint:'#20559C',cream:'#DCE4F7',cyan:'#38CBFF',gold:'#AD7935',champagne:'#FFE4A3'};
export const pearlGlass:ViewStyle={backgroundColor:'#DCE8FA',borderWidth:1,borderTopColor:'#FFFFFF',borderLeftColor:'#FFFFFF',borderRightColor:'#AFC3E4',borderBottomColor:'#C7D8F4',borderBottomWidth:2,shadowColor:'#41628D',shadowOffset:{width:0,height:3},shadowOpacity:.25,shadowRadius:6,elevation:3};
export const sapphire:ViewStyle={backgroundColor:'#08152F',borderWidth:1.5,borderTopColor:'#91DEFF',borderLeftColor:'#D0E9FF',borderRightColor:'#E4BB70',borderBottomColor:'#FFE4A3',borderBottomWidth:2,shadowColor:'#855C27',shadowOffset:{width:0,height:3},shadowOpacity:.4,shadowRadius:6,elevation:4};
const glassImage=require('../assets/premium/pearl.png');
const jewelImage=require('../assets/premium/sapphire.png');
const backdrop=require('../assets/premium/background.png');
export function Material({dark=false,radius=20}:{dark?:boolean;radius?:number}){
 return <View pointerEvents="none" accessible={false} style={[StyleSheet.absoluteFill,{borderRadius:radius,overflow:'hidden'}]}><Image source={dark?jewelImage:glassImage} resizeMode="stretch" style={[StyleSheet.absoluteFill,{width:'100%',height:'100%'}]} accessible={false}/></View>;
}
export function GlassPanel({children,style,...props}:ViewProps){const radius=StyleSheet.flatten(style)?.borderRadius;return <View {...props} style={[pearlGlass,style]}><Material radius={typeof radius==='number'?radius:20}/>{children}</View>;}
export function GlassPressable({children,style,...props}:PressableProps){return <Pressable {...props} style={state=>[pearlGlass,typeof style==='function'?style(state):style,state.pressed&&{opacity:.86}]}>{state=>{const radius=StyleSheet.flatten(typeof style==='function'?style(state):style)?.borderRadius;return <><Material radius={typeof radius==='number'?radius:20}/>{typeof children==='function'?children(state):children}</>;}}</Pressable>}
export function AppSurface({children,style}:{children:ReactNode;style?:ViewStyle}){const {direction}=useLocale();return <SafeAreaView style={[styles.safe,{direction},style]}><View style={styles.page}><Image source={backdrop} resizeMode="stretch" style={[StyleSheet.absoluteFill,{width:'100%',height:'100%'}]} accessible={false}/>{children}</View></SafeAreaView>;}
const styles=StyleSheet.create({safe:{flex:1,backgroundColor:'#6B93CF'},page:{flex:1,minHeight:0,backgroundColor:palette.cream}});
