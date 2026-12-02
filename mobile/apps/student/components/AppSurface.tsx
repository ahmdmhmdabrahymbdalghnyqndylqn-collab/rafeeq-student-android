import { type ReactNode } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image, Pressable, StyleSheet, View, type ViewStyle, type ViewProps, type PressableProps } from 'react-native';
import { useAppearance,nightStyle } from '../lib/appearance';
import { useLocale } from '../lib/locale';
export const palette={navy:'#071A20',blue:'#00818B',ice:'#F4FCFC',ink:'#121B20',white:'#FFFFFF',muted:'#56666E',border:'#DCE9EB',forest:'#075D65',mint:'#D7F7F4',cream:'#FFFFFF',cyan:'#13DCD7',gold:'#008E96',champagne:'#76F6EF'};
export const pearlGlass:ViewStyle={backgroundColor:'#FFFFFF',borderWidth:1,borderColor:'#DCE8EB',borderTopColor:'#FFFFFF',borderBottomColor:'#CBDDE1',shadowColor:'#315661',shadowOffset:{width:0,height:3},shadowOpacity:.10,shadowRadius:11,elevation:2};
export const sapphire:ViewStyle={backgroundColor:'#0C1B22',borderWidth:1,borderTopColor:'#27525D',borderLeftColor:'#21434D',borderRightColor:'#142D35',borderBottomColor:'#26535D',shadowColor:'#000000',shadowOffset:{width:0,height:3},shadowOpacity:.18,shadowRadius:5,elevation:3};
const darkPearlGlass:ViewStyle={...pearlGlass,backgroundColor:'#1A2A32',borderColor:'#38515B',borderTopColor:'#506873',borderBottomColor:'#293F48',shadowColor:'#000000',shadowOpacity:.20,shadowRadius:10};
const jewelImage=require('../assets/luxury/black.png');
const goldImage=require('../assets/aqua/button.png');
export function Material({dark=false,gold=false,radius=20}:{dark?:boolean;gold?:boolean;radius?:number}){
 if(!dark&&!gold)return null;
 return <View pointerEvents="none" accessible={false} style={[StyleSheet.absoluteFill,{borderRadius:radius,overflow:'hidden'}]}><Image source={gold?goldImage:jewelImage} resizeMode="stretch" style={[StyleSheet.absoluteFill,{width:'100%',height:'100%',borderRadius:radius}]} accessible={false}/></View>;
}
export function GlassPanel({children,style,...props}:ViewProps){const {dark}=useAppearance();const combined=StyleSheet.flatten([dark?darkPearlGlass:pearlGlass,style]);return <View {...props} style={dark?nightStyle(combined??{}):combined}>{children}</View>;}
export function GlassPressable({children,style,...props}:PressableProps){const {dark}=useAppearance();return <Pressable {...props} style={state=>{const combined=StyleSheet.flatten([dark?darkPearlGlass:pearlGlass,typeof style==='function'?style(state):style,state.pressed&&{opacity:.86}]);return dark?nightStyle(combined??{}):combined;}}>{children}</Pressable>}
export function AppSurface({children,style,tabbed=false,home=false,light=true}:{children:ReactNode;style?:ViewStyle;tabbed?:boolean;home?:boolean;light?:boolean}){const {direction}=useLocale();const {dark}=useAppearance();return <View style={[styles.outer,{backgroundColor:dark?'#0C171D':home||light?'#FFFFFF':'#0C171D'}]}><SafeAreaView edges={tabbed?['top','left','right']:['top','left','right','bottom']} style={[styles.safe,{direction,backgroundColor:dark?'#0C171D':'#FFFFFF'},style]}><View style={[styles.page,{backgroundColor:dark?'#0C171D':'#FFFFFF'}]}>{children}</View></SafeAreaView></View>;}
const styles=StyleSheet.create({outer:{flex:1,backgroundColor:'#FFFFFF'},safe:{flex:1,backgroundColor:'#0C171D'},page:{flex:1,minHeight:0,backgroundColor:'transparent'}});
