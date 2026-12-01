import { type ReactNode } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image, Pressable, StyleSheet, View, type ViewStyle, type ViewProps, type PressableProps } from 'react-native';
import { useLocale } from '../lib/locale';
export const palette={navy:'#11161E',blue:'#3D434C',ice:'#E8EAEF',ink:'#171A20',white:'#FFFFFF',muted:'#535B67',border:'#D4D7DE',forest:'#141A22',mint:'#5B626C',cream:'#111821',cyan:'#F3C66B',gold:'#A66D18',champagne:'#F5D486'};
export const pearlGlass:ViewStyle={backgroundColor:'#F4F5F7',borderWidth:1,borderTopColor:'#FFFFFF',borderLeftColor:'#F8F8FA',borderRightColor:'#D4D7DE',borderBottomColor:'#C5C9D0',shadowColor:'#000000',shadowOffset:{width:0,height:3},shadowOpacity:.18,shadowRadius:5,elevation:2};
export const sapphire:ViewStyle={backgroundColor:'#171D26',borderWidth:1,borderTopColor:'#6B727D',borderLeftColor:'#494F58',borderRightColor:'#AA7A31',borderBottomColor:'#DDB15B',shadowColor:'#000000',shadowOffset:{width:0,height:3},shadowOpacity:.35,shadowRadius:5,elevation:3};
const glassImage=require('../assets/onyx/pearl.png');
const jewelImage=require('../assets/onyx/black.png');
const backdrop=require('../assets/onyx/background.png');
const homeBackdrop=require('../assets/onyx/light.png');
const goldImage=require('../assets/onyx/gold.png');
export function Material({dark=false,gold=false,radius=20}:{dark?:boolean;gold?:boolean;radius?:number}){
 return <View pointerEvents="none" accessible={false} style={[StyleSheet.absoluteFill,{borderRadius:radius,overflow:'hidden'}]}><Image source={gold?goldImage:dark?jewelImage:glassImage} resizeMode="stretch" style={[StyleSheet.absoluteFill,{width:'100%',height:'100%',borderRadius:radius}]} accessible={false}/></View>;
}
export function GlassPanel({children,style,...props}:ViewProps){const radius=StyleSheet.flatten(style)?.borderRadius;return <View {...props} style={[pearlGlass,style]}><Material radius={typeof radius==='number'?radius:20}/>{children}</View>;}
export function GlassPressable({children,style,...props}:PressableProps){return <Pressable {...props} style={state=>[pearlGlass,typeof style==='function'?style(state):style,state.pressed&&{opacity:.86}]}>{state=>{const radius=StyleSheet.flatten(typeof style==='function'?style(state):style)?.borderRadius;return <><Material radius={typeof radius==='number'?radius:20}/>{typeof children==='function'?children(state):children}</>;}}</Pressable>}
export function AppSurface({children,style,tabbed=false,home=false,light=false}:{children:ReactNode;style?:ViewStyle;tabbed?:boolean;home?:boolean;light?:boolean}){const {direction}=useLocale();return <View style={[styles.outer,home&&{backgroundColor:'#10151C'}]}><Image source={light?homeBackdrop:backdrop} resizeMode="stretch" style={[StyleSheet.absoluteFill,{width:'100%',height:'100%'}]} accessible={false}/><SafeAreaView edges={tabbed?['top','left','right']:['top','left','right','bottom']} style={[styles.safe,{direction},style]}><View style={styles.page}>{children}</View></SafeAreaView></View>;}
const styles=StyleSheet.create({outer:{flex:1,backgroundColor:palette.cream},safe:{flex:1,backgroundColor:'transparent'},page:{flex:1,minHeight:0,backgroundColor:'transparent'}});
