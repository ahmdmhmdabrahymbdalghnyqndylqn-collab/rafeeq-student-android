import type {ReactNode} from 'react';
import {StyleSheet,useWindowDimensions,View} from 'react-native';
import {useAppearance} from '../lib/appearance';
export const brandImage=require('../assets/crystal/0.webp');
// Reference: full-width clean white header, no wave or dark arch.
export function AquaHeader({children,home=false}:{children:ReactNode;home?:boolean}){
 const {width,height}=useWindowDimensions();const scale=Math.max(.64,Math.min(1,width/390,height/760));const {dark}=useAppearance();
 return <View testID="aqua-header" style={[s.frame,{width,height:home?Math.round(119*scale):58,backgroundColor:dark?'#00275122':'#FFFFFF22',marginTop:0}]}>
  <View style={[s.content,{paddingHorizontal:home?14*scale:16,gap:home?5*scale:6}]}>{children}</View>
 </View>;
}
const s=StyleSheet.create({frame:{alignSelf:'center',position:'relative',flexShrink:0},content:{flex:1,alignItems:'center',justifyContent:'center',flexDirection:'row',direction:'ltr'}});
