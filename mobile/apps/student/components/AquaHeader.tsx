import type {ReactNode} from 'react';
import {Image,StyleSheet,useWindowDimensions,View} from 'react-native';
import {useAppearance} from '../lib/appearance';
export const brandImage=require('../assets/aqua/brand.png');
export function AquaHeader({children,home=false}:{children:ReactNode;home?:boolean}){
 const {width}=useWindowDimensions();const {dark}=useAppearance();
 return <View testID="aqua-header" style={[s.frame,{width,height:home?119:100,marginTop:home?-10:-8}]}><Image source={dark?require('../assets/aqua/wave.png'):require('../assets/aqua/wave-light.png')} style={s.wave} resizeMode="stretch" accessible={false}/><View style={[s.content,home&&s.home]}>{children}</View></View>;
}
const s=StyleSheet.create({frame:{alignSelf:'center',position:'relative',flexShrink:0},wave:{position:'absolute',width:'100%',height:'100%',top:0,left:0},content:{flex:1,paddingHorizontal:13,paddingTop:1,paddingBottom:27,alignItems:'center',justifyContent:'center',flexDirection:'row',direction:'ltr'},home:{paddingBottom:25,paddingTop:0}});
