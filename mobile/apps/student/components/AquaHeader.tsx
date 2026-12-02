import type {ReactNode} from 'react';
import {Image,StyleSheet,useWindowDimensions,View} from 'react-native';
export const brandImage=require('../assets/aqua/brand.png');
export function AquaHeader({children,home=false}:{children:ReactNode;home?:boolean}){
 const {width}=useWindowDimensions();
 return <View style={[s.frame,{width,height:home?132:110,marginTop:home?-12:-8}]}><Image source={require('../assets/aqua/wave.png')} style={s.wave} resizeMode="stretch" accessible={false}/><View style={[s.content,home&&s.home]}>{children}</View></View>;
}
const s=StyleSheet.create({frame:{alignSelf:'center',position:'relative',flexShrink:0},wave:{position:'absolute',width:'100%',height:'100%',top:0,left:0},content:{flex:1,paddingHorizontal:12,paddingTop:3,paddingBottom:25,alignItems:'center',justifyContent:'center',flexDirection:'row',direction:'ltr'},home:{paddingBottom:23,paddingTop:2}});
