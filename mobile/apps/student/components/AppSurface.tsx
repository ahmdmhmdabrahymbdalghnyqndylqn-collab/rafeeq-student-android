import { type ReactNode } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image, Pressable, StyleSheet, View, type ViewStyle, type ViewProps, type PressableProps } from 'react-native';
import { useAppearance,nightStyle } from '../lib/appearance';
import { useLocale } from '../lib/locale';
export const palette={navy:'#101010',blue:'#775019',ice:'#FFFFFF',ink:'#121212',white:'#FFFFFF',muted:'#626262',border:'#E5E5E5',forest:'#101010',mint:'#5B626C',cream:'#FFFFFF',cyan:'#F6C447',gold:'#A96D07',champagne:'#FFE08B'};
export const pearlGlass:ViewStyle={backgroundColor:'#FFFFFF',borderWidth:1,borderColor:'#EEEEEE',borderBottomColor:'#DEDEDE',shadowColor:'#000000',shadowOffset:{width:0,height:2},shadowOpacity:.09,shadowRadius:5,elevation:2};
export const sapphire:ViewStyle={backgroundColor:'#141414',borderWidth:1,borderTopColor:'#484848',borderLeftColor:'#444444',borderRightColor:'#343434',borderBottomColor:'#454545',shadowColor:'#000000',shadowOffset:{width:0,height:3},shadowOpacity:.18,shadowRadius:5,elevation:3};
const jewelImage=require('../assets/luxury/black.png');
const goldImage=require('../assets/luxury/gold.png');
export function Material({dark=false,gold=false,radius=20}:{dark?:boolean;gold?:boolean;radius?:number}){
 if(!dark&&!gold)return null;
 return <View pointerEvents="none" accessible={false} style={[StyleSheet.absoluteFill,{borderRadius:radius,overflow:'hidden'}]}><Image source={gold?goldImage:jewelImage} resizeMode="stretch" style={[StyleSheet.absoluteFill,{width:'100%',height:'100%',borderRadius:radius}]} accessible={false}/></View>;
}
export function GlassPanel({children,style,...props}:ViewProps){const {dark}=useAppearance();const combined=StyleSheet.flatten([pearlGlass,style]);return <View {...props} style={dark?nightStyle(combined??{}):combined}>{children}</View>;}
export function GlassPressable({children,style,...props}:PressableProps){const {dark}=useAppearance();return <Pressable {...props} style={state=>{const combined=StyleSheet.flatten([pearlGlass,typeof style==='function'?style(state):style,state.pressed&&{opacity:.86}]);return dark?nightStyle(combined??{}):combined;}}>{children}</Pressable>}
export function AppSurface({children,style,tabbed=false,home=false,light=true}:{children:ReactNode;style?:ViewStyle;tabbed?:boolean;home?:boolean;light?:boolean}){const {direction}=useLocale();const {dark}=useAppearance();return <View style={[styles.outer,{backgroundColor:dark?'#151619':home||light?'#FFFFFF':'#101010'}]}><SafeAreaView edges={tabbed?['top','left','right']:['top','left','right','bottom']} style={[styles.safe,{direction},style]}><View style={styles.page}>{children}</View></SafeAreaView></View>;}
const styles=StyleSheet.create({outer:{flex:1,backgroundColor:'#FFFFFF'},safe:{flex:1,backgroundColor:'transparent'},page:{flex:1,minHeight:0,backgroundColor:'transparent'}});
