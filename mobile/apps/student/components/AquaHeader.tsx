import type {ReactNode} from 'react';
import {Image,StyleSheet,useWindowDimensions,View} from 'react-native';
import {useAppearance} from '../lib/appearance';
export const brandImage=require('../assets/aqua/brand.png');
export function AquaHeader({children,home=false}:{children:ReactNode;home?:boolean}){
 const {width,height}=useWindowDimensions();const scale=Math.max(.64,Math.min(1,width/390,height/760));const {dark}=useAppearance();
 return <View testID="aqua-header" style={[s.frame,{width,height:home?(width<300?90:100)*scale:94,marginTop:home?-10*scale:-8}]}><Image source={dark?require('../assets/aqua/wave.png'):require('../assets/aqua/wave-light.png')} style={[s.wave,{opacity:dark?.88:.72}]} resizeMode="stretch" accessible={false}/><View style={[s.content,home&&s.home,home&&{paddingHorizontal:9*scale,paddingTop:4*scale,paddingBottom:(width<300?10:15)*scale,gap:4*scale}]}>{children}</View></View>;
}
const s=StyleSheet.create({frame:{alignSelf:'center',position:'relative',flexShrink:0},wave:{position:'absolute',width:'100%',height:'100%',top:0,left:0},content:{flex:1,paddingHorizontal:13,paddingTop:1,paddingBottom:27,alignItems:'center',justifyContent:'center',flexDirection:'row',direction:'ltr'},home:{paddingBottom:25,paddingTop:0}});
