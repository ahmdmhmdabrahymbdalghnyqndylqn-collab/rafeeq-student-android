import type {ReactNode} from 'react';
import {StyleSheet,useWindowDimensions,View} from 'react-native';
import {useAppearance} from '../lib/appearance';
export const brandImage=require('../assets/aqua/brand.png');
// A centered, full-width circular arch replaces the horizontal wave. The
// original control row stays intact, including every accessibility target.
export function AquaHeader({children,home=false}:{children:ReactNode;home?:boolean}){
 const {width,height}=useWindowDimensions();const scale=Math.max(.64,Math.min(1,width/390,height/760));const {dark}=useAppearance();
 const h=home?(width<300?90:100)*scale:94;
 const archWidth=width*1.44,archHeight=h*2.5;
 return <View testID="aqua-header" style={[s.frame,{width,height:h,marginTop:home?-10*scale:-8}]}>
   <View pointerEvents="none" accessible={false} style={[StyleSheet.absoluteFill,{overflow:'hidden'}]}>
    <View style={{position:'absolute',width:archWidth+6,height:archHeight+4,left:(width-archWidth-6)/2,bottom:0,borderRadius:archHeight/2,backgroundColor:dark?'#AD9567':'#BCA16D',opacity:.35}}/>
    <View style={{position:'absolute',width:archWidth,height:archHeight,left:(width-archWidth)/2,bottom:3,borderRadius:archHeight/2,backgroundColor:dark?'#45413B':'#1E1D1B',borderWidth:1,borderColor:dark?'#E4C58B':'#B89A64',overflow:'hidden'}}>
      <View style={{position:'absolute',width:archWidth*.85,height:archHeight*.86,left:archWidth*.075,bottom:5,borderRadius:archHeight*.43,borderWidth:1,borderColor:dark?'#FAE6BE55':'#F1D69A32',backgroundColor:dark?'#FFFFFF05':'#FFFFFF03'}}/>
      <View style={{position:'absolute',width:archWidth*.62,height:archHeight*.7,left:archWidth*.19,bottom:12,borderRadius:archHeight*.35,backgroundColor:dark?'#E9C98B0D':'#F4D89A07'}}/>
    </View>
   </View>
   <View style={[s.content,home&&{paddingHorizontal:9*scale,paddingTop:4*scale,paddingBottom:(width<300?10:15)*scale,gap:4*scale}]}>{children}</View>
 </View>;
}
const s=StyleSheet.create({frame:{alignSelf:'center',position:'relative',flexShrink:0},content:{flex:1,paddingHorizontal:13,paddingTop:1,paddingBottom:24,alignItems:'center',justifyContent:'center',flexDirection:'row',direction:'ltr'}});
