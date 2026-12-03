import { type ReactNode } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image, Pressable, StyleSheet, View, type ViewStyle, type ViewProps, type PressableProps } from 'react-native';
import { useAppearance,nightStyle } from '../lib/appearance';
import { useLocale } from '../lib/locale';
export const palette={navy:'#171717',blue:'#80612A',ice:'#FAFAF8',ink:'#181818',white:'#FFFFFF',muted:'#656565',border:'#E6E3DE',forest:'#705829',mint:'#F5F0E5',cream:'#FFFFFF',cyan:'#E9CF84',gold:'#9B783B',champagne:'#F3DDA0'};
export const pearlGlass:ViewStyle={backgroundColor:'#FFFFFF',borderWidth:1,borderColor:'#E7E5E2',borderTopColor:'#FFFFFF',borderBottomColor:'#D7D3CE',shadowColor:'#6C665D',shadowOffset:{width:0,height:4},shadowOpacity:.13,shadowRadius:12,elevation:3};
export const sapphire:ViewStyle={backgroundColor:'#161616',borderWidth:1,borderTopColor:'#74706A',borderLeftColor:'#4D4A45',borderRightColor:'#2C2B29',borderBottomColor:'#66593F',shadowColor:'#000000',shadowOffset:{width:0,height:3},shadowOpacity:.18,shadowRadius:5,elevation:3};
const darkPearlGlass:ViewStyle={...pearlGlass,backgroundColor:'#2D2D2D',borderColor:'#535353',borderTopColor:'#747474',borderBottomColor:'#414141',shadowColor:'#000000',shadowOpacity:.20,shadowRadius:10};
const jewelImage=require('../assets/luxury/black.png');
const goldImage=require('../assets/aqua/button.png');
export function Material({dark=false,gold=false,radius=20}:{dark?:boolean;gold?:boolean;radius?:number}){
 if(!dark&&!gold)return null;
 return <View pointerEvents="none" accessible={false} style={[StyleSheet.absoluteFill,{borderRadius:radius,overflow:'hidden'}]}><Image source={gold?goldImage:jewelImage} resizeMode="stretch" style={[StyleSheet.absoluteFill,{width:'100%',height:'100%',borderRadius:radius}]} accessible={false}/></View>;
}
export function GlassPanel({children,style,...props}:ViewProps){const {dark}=useAppearance();const combined=StyleSheet.flatten([dark?darkPearlGlass:pearlGlass,style]);return <View {...props} style={dark?nightStyle(combined??{}):combined}>{children}</View>;}
export function GlassPressable({children,style,...props}:PressableProps){const {dark}=useAppearance();return <Pressable {...props} style={state=>{const combined=StyleSheet.flatten([dark?darkPearlGlass:pearlGlass,typeof style==='function'?style(state):style,state.pressed&&{opacity:.86}]);return dark?nightStyle(combined??{}):combined;}}>{children}</Pressable>}
export function AppSurface({children,style,tabbed=false,home=false,light=true}:{children:ReactNode;style?:ViewStyle;tabbed?:boolean;home?:boolean;light?:boolean}){const {direction}=useLocale();const {dark}=useAppearance();return <View style={[styles.outer,{backgroundColor:dark?'#171717':home||light?'#FFFFFF':'#171717'}]}><SafeAreaView edges={tabbed?['top','left','right']:['top','left','right','bottom']} style={[styles.safe,{direction,backgroundColor:dark?'#171717':'#FFFFFF'},style]}><View style={[styles.page,{backgroundColor:dark?'#171717':'#FFFFFF'}]}>{children}</View></SafeAreaView></View>;}
const styles=StyleSheet.create({outer:{flex:1,backgroundColor:'#FFFFFF'},safe:{flex:1,backgroundColor:'#171717'},page:{flex:1,minHeight:0,backgroundColor:'transparent'}});
