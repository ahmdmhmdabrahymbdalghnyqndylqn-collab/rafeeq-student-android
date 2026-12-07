import { type ReactNode } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image, Pressable, StyleSheet, View, type ViewStyle, type ViewProps, type PressableProps } from 'react-native';
import { useAppearance,nightStyle } from '../lib/appearance';
import { useLocale } from '../lib/locale';
export const palette={navy:'#171717',blue:'#626356',ice:'#FAFAF8',ink:'#181818',white:'#FFFFFF',muted:'#656565',border:'#E6E3DE',forest:'#58594c',mint:'#F1F2EC',cream:'#FFFFFF',cyan:'#c3c4b7',gold:'#797a6d',champagne:'#e1e2d5'};
export const pearlGlass:ViewStyle={experimental_backgroundImage:'linear-gradient(172deg, #FFFFFF 0%, #FCFCF8 18%, #EAE9DF 52%, #F5F4ED 84%, #FFFFFF 100%)',backgroundColor:'#FFFFFF',borderWidth:1,borderColor:'#cecfc2',borderTopColor:'#FFFFFF',borderBottomColor:'#b3b4a7',shadowColor:'#696a5d',shadowOffset:{width:0,height:4},shadowOpacity:.08,shadowRadius:10,elevation:2};
export const sapphire:ViewStyle={backgroundColor:'#161616',borderWidth:1,borderTopColor:'#74706A',borderLeftColor:'#4D4A45',borderRightColor:'#2C2B29',borderBottomColor:'#595a4d',shadowColor:'#000000',shadowOffset:{width:0,height:3},shadowOpacity:.18,shadowRadius:5,elevation:3};
const darkPearlGlass:ViewStyle={...pearlGlass,experimental_backgroundImage:'linear-gradient(165deg, #55554C, #383736, #474740)',backgroundColor:'#383736',borderColor:'#625D54',borderTopColor:'#86877a',borderBottomColor:'#514B42',shadowColor:'#c5c6b9',shadowOpacity:.12,shadowRadius:8};
const jewelImage=require('../assets/luxury/black.png');
export function Material({dark=false,gold=false,radius=20}:{dark?:boolean;gold?:boolean;radius?:number}){
 if(gold)return <View pointerEvents="none" style={[StyleSheet.absoluteFill,{borderRadius:radius,backgroundColor:'#C2C5B6',experimental_backgroundImage:'linear-gradient(172deg, #FFFFFF 0%, #FCFCF8 18%, #EAE9DF 52%, #F5F4ED 84%, #FFFFFF 100%)'}]}/>;
 if(!dark)return null;
 return <View pointerEvents="none" accessible={false} style={[StyleSheet.absoluteFill,{borderRadius:radius,overflow:'hidden'}]}><Image source={jewelImage} resizeMode="stretch" style={[StyleSheet.absoluteFill,{width:'100%',height:'100%',borderRadius:radius}]} accessible={false}/></View>;
}
// Subtle specular edge lighting, behind content and outside the touch path.
export function GlassSheen({radius=20,dark=false,gold=false}:{radius?:number;dark?:boolean;gold?:boolean}){
 return <View pointerEvents="none" accessible={false} style={[StyleSheet.absoluteFill,{borderRadius:radius,overflow:'hidden'}]}>
  <View style={{position:'absolute',top:1,left:2,right:2,height:Math.max(8,radius*.66),borderTopLeftRadius:radius,borderTopRightRadius:radius,borderTopWidth:1,borderTopColor:gold?'#f2f3e6':dark?'#e0e1d470':'#FFFFFF',backgroundColor:gold?'#FFFFFF24':dark?'#f5f6e909':'#FFFFFF88'}}/>
  <View style={{position:'absolute',top:0,left:'15%',width:'38%',height:1,borderRadius:1,backgroundColor:gold?'#f6f7ea':dark?'#c6c7ba99':'#afb0a366'}}/>
  <View style={{position:'absolute',bottom:1,left:3,right:3,height:Math.max(5,radius*.36),borderBottomLeftRadius:radius,borderBottomRightRadius:radius,borderBottomWidth:1,borderBottomColor:gold?'#7a7b6e':dark?'#b4b5a836':'#DDD4C64D'}}/>
 </View>;
}
export function GlassPanel({children,style,...props}:ViewProps){const {dark}=useAppearance();const combined=StyleSheet.flatten([dark?darkPearlGlass:pearlGlass,style]);return <View {...props} style={dark?nightStyle(combined??{}):combined}><GlassSheen dark={dark} radius={typeof combined?.borderRadius==='number'?combined.borderRadius:20}/>{children}</View>;}
export function GlassPressable({children,style,...props}:PressableProps){const {dark}=useAppearance();return <Pressable {...props} style={state=>{const combined=StyleSheet.flatten([dark?darkPearlGlass:pearlGlass,typeof style==='function'?style(state):style,state.pressed&&{opacity:.86}]);return dark?nightStyle(combined??{}):combined;}}>{state=>{const resolved=StyleSheet.flatten(typeof style==='function'?style(state):style);return <><GlassSheen dark={dark} radius={typeof resolved?.borderRadius==='number'?resolved.borderRadius:20}/>{typeof children==='function'?children(state):children}</>}}</Pressable>}
export function AppSurface({children,style,tabbed=false,home=false,light=true}:{children:ReactNode;style?:ViewStyle;tabbed?:boolean;home?:boolean;light?:boolean}){const {direction}=useLocale();const {dark}=useAppearance();return <View style={[styles.outer,{backgroundColor:dark?'#242424':home||light?'#FFFFFF':'#171717'}]}><SafeAreaView edges={tabbed?['top','left','right']:['top','left','right','bottom']} style={[styles.safe,{direction,backgroundColor:dark?'#242424':'#FFFFFF'},style]}><View style={[styles.page,{backgroundColor:dark?'#242424':'#FFFFFF'}]}>
  {!dark && <View pointerEvents="none" accessible={false} style={[StyleSheet.absoluteFill,{experimental_backgroundImage:'linear-gradient(145deg, #FFFFFF 0%, #FFFFFF 46%, #F6F5EE 79%, #FFFFFF 100%)'}]}/>}
  <View pointerEvents="none" accessible={false} style={{height:1,position:'absolute',top:0,left:'18%',right:'18%',zIndex:1,experimental_backgroundImage:'linear-gradient(90deg, transparent, #93948755, #e2e3d6, #93948755, transparent)'}}/>
  {children}</View></SafeAreaView></View>;}
const styles=StyleSheet.create({outer:{flex:1,backgroundColor:'#FFFFFF'},safe:{flex:1,backgroundColor:'#171717'},page:{flex:1,minHeight:0,backgroundColor:'transparent'}});
