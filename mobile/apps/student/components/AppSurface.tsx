import { type ReactNode } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image, Pressable, StyleSheet, View, type ViewStyle, type ViewProps, type PressableProps } from 'react-native';
import { useLocale } from '../lib/locale';
export const palette={navy:'#08152F',blue:'#20559C',ice:'#DCE8FA',ink:'#0C1735',white:'#FFFFFF',muted:'#485B78',border:'#D9E5FA',forest:'#08152F',mint:'#20559C',cream:'#DCE4F7',cyan:'#38CBFF',gold:'#AD7935',champagne:'#FFE4A3'};
export const pearlGlass:ViewStyle={backgroundColor:'#DCE8FA',borderWidth:1.2,borderTopColor:'#FFFFFF',borderLeftColor:'#F5FAFF',borderRightColor:'#B4CCEF',borderBottomColor:'#CFDFF5',borderBottomWidth:1.5,shadowColor:'#41628D',shadowOffset:{width:0,height:3},shadowOpacity:.22,shadowRadius:6,elevation:2};
export const sapphire:ViewStyle={backgroundColor:'#08152F',borderWidth:1.5,borderTopColor:'#91DEFF',borderLeftColor:'#D0E9FF',borderRightColor:'#E4BB70',borderBottomColor:'#FFE4A3',borderBottomWidth:2,shadowColor:'#855C27',shadowOffset:{width:0,height:3},shadowOpacity:.4,shadowRadius:6,elevation:4};
const glassImage=require('../assets/reference/pearl.png');
const jewelImage=require('../assets/reference/blue.png');
const backdrop=require('../assets/reference/background.png');
const homeBackdrop=require('../assets/reference/home.png');
export function Material({dark=false,radius=20}:{dark?:boolean;radius?:number}){
 return <View pointerEvents="none" accessible={false} style={[StyleSheet.absoluteFill,{borderRadius:radius,overflow:'hidden'}]}><Image source={dark?jewelImage:glassImage} resizeMode="stretch" style={[StyleSheet.absoluteFill,{width:'100%',height:'100%',borderRadius:radius}]} accessible={false}/></View>;
}
export function GlassPanel({children,style,...props}:ViewProps){const radius=StyleSheet.flatten(style)?.borderRadius;return <View {...props} style={[pearlGlass,style]}><Material radius={typeof radius==='number'?radius:20}/>{children}</View>;}
export function GlassPressable({children,style,...props}:PressableProps){return <Pressable {...props} style={state=>[pearlGlass,typeof style==='function'?style(state):style,state.pressed&&{opacity:.86}]}>{state=>{const radius=StyleSheet.flatten(typeof style==='function'?style(state):style)?.borderRadius;return <><Material radius={typeof radius==='number'?radius:20}/>{typeof children==='function'?children(state):children}</>;}}</Pressable>}
export function AppSurface({children,style,tabbed=false,home=false}:{children:ReactNode;style?:ViewStyle;tabbed?:boolean;home?:boolean}){const {direction}=useLocale();return <View style={styles.outer}><Image source={home?homeBackdrop:backdrop} resizeMode="stretch" style={[StyleSheet.absoluteFill,{width:'100%',height:'100%'}]} accessible={false}/><SafeAreaView edges={tabbed?['top','left','right']:['top','left','right','bottom']} style={[styles.safe,{direction},style]}><View style={styles.page}>{children}</View></SafeAreaView></View>;}
const styles=StyleSheet.create({outer:{flex:1,backgroundColor:palette.cream},safe:{flex:1,backgroundColor:'transparent'},page:{flex:1,minHeight:0,backgroundColor:'transparent'}});
