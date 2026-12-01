import {Image,Pressable,StyleSheet,Text,View,type ImageSourcePropType,type ViewStyle} from 'react-native';
import {useAppearance,nightStyles} from '../lib/appearance';
import {router} from 'expo-router';
import {GlassPanel,Material,palette,pearlGlass,sapphire} from './AppSurface';
export const artwork={
 logo:require('../assets/onyx/logo.png'),
 books:require('../assets/luxury/hero.webp'),
 teacher:require('../assets/luxury/teacher.webp'),
 competition:require('../assets/luxury/competition.webp'),
 library:require('../assets/luxury/library.webp'),
 planner:require('../assets/luxury/planner.webp'),
 clock:require('../assets/luxury/clock.webp'),
 tasks:require('../assets/luxury/tasks.webp'),
 stats:require('../assets/luxury/stats.webp'),
 trophy:require('../assets/luxury/trophy.webp'),
 navActive:require('../assets/luxury/active-ring.png'),
 homeFilled:require('../assets/luxury/home-filled.png'),
 duel:require('../assets/luxury/duel.png'),
 flame:require('../assets/luxury/flame.webp'),
 bell:require('../assets/reference/bell.png'),
 mic:require('../assets/reference/mic.png'),
 back:require('../assets/reference/back.png'),
};
export function TitleBar({title,icon,onBack,onAction,actionLabel}:{title:string;icon?:ImageSourcePropType;onBack?:()=>void;onAction?:()=>void;actionLabel?:string}){
 const {dark}=useAppearance();const s=dark?nightStyles(baseStyles):baseStyles;
 return <View style={s.header}><Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack??(()=>router.navigate('/(tabs)'))} style={s.circle}><Text style={s.back}>‹</Text></Pressable><Text numberOfLines={1} style={s.title}>{title}</Text>{onAction?<Pressable accessibilityRole="button" onPress={onAction} style={s.circle}><Text style={s.action}>{actionLabel??'•••'}</Text></Pressable>:icon?<Image source={icon} style={s.headerIcon}/>:<View style={{width:36}}/>}</View>;
}
export function JewelButton({label,onPress,disabled=false,style}:{label:string;onPress:()=>void;disabled?:boolean;style?:ViewStyle}){return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[s.jewel,style,disabled&&{opacity:.45}]}><Material dark radius={24}/><Text style={s.jewelText}>{label}</Text></Pressable>}
export function Pill({label,active,onPress}:{label:string;active:boolean;onPress:()=>void}){return <Pressable accessibilityRole="button" accessibilityState={{selected:active}} onPress={onPress} style={[s.pill,active?sapphire:pearlGlass]}><Material gold={active} radius={19}/><Text numberOfLines={1} style={[s.pillText,active&&{color:'#171A20'}]}>{label}</Text></Pressable>}
export function ProgressRing({percent}:{percent:number}){return <View style={s.ring}><Material dark radius={44}/><View pointerEvents="none" style={[s.ringStroke,{borderColor:'#555A62'}]}/>{[0,1].map(half=>{const degrees=Math.max(0,Math.min(180,percent*3.6-half*180));return degrees>0?<View key={half} pointerEvents="none" style={[s.ringClip,{left:half?0:44}]}><View style={[s.ringRotate,{left:half?0:-44,transform:[{rotate:degrees+'deg'}]}]}><View style={[s.ringArc,{left:half?44:0,borderColor:half?palette.champagne:palette.cyan,transform:[{scaleX:half?-1:1}]}]}/></View></View>:null})}<Text style={s.percent}>{percent}%</Text></View>}
export function Stats({done,minutes,streak,ar}:{done:number;minutes:number;streak:number;ar:boolean}){const {dark}=useAppearance();const s=dark?nightStyles(baseStyles):baseStyles;return <GlassPanel style={s.stats}>{([{value:done,ar:'مهمة مكتملة',en:'Completed',source:artwork.trophy},{value:minutes>=60?Math.round(minutes/6)/10+'h':minutes+'m',ar:'وقت الدراسة',en:'Study time',source:artwork.clock},{value:streak,ar:'أيام متتالية',en:'Day streak',source:artwork.flame}]).map((v,i)=><View key={v.en} style={[s.stat,i!==0&&{borderStartWidth:1,borderStartColor:'#E7E7E7'}]}><Image source={v.source} style={s.statIcon}/><Text style={s.statValue}>{v.value}</Text><Text style={s.statLabel}>{ar?v.ar:v.en}</Text></View>)}</GlassPanel>}
const baseStyles=StyleSheet.create({header:{height:53,backgroundColor:'#FFFFFF',borderRadius:16,flexDirection:'row',direction:'ltr',alignItems:'center',justifyContent:'space-between',paddingHorizontal:4,gap:9},circle:{width:35,height:35,borderRadius:18,borderColor:'#EEEEEE',borderWidth:1,backgroundColor:'#FFFFFF',alignItems:'center',justifyContent:'center'},back:{color:palette.ink,fontSize:32,lineHeight:35,fontWeight:'600'},action:{color:palette.ink,fontSize:12,fontWeight:'800'},title:{flex:1,textAlign:'center',fontWeight:'900',fontSize:21,color:palette.ink},headerIcon:{width:33,height:30,resizeMode:'contain'},jewel:{...sapphire,backgroundColor:'#17191D',borderColor:'#484A50',borderRadius:24,minHeight:43,justifyContent:'center',alignItems:'center',paddingHorizontal:20,paddingVertical:10},jewelText:{color:'#F5F5F5',fontWeight:'900',fontSize:15,textAlign:'center'},pill:{flex:1,minHeight:35,paddingHorizontal:8,paddingVertical:7,borderRadius:19,justifyContent:'center',alignItems:'center'},pillText:{color:palette.ink,fontSize:12,fontWeight:'800'},ring:{width:88,height:88,borderRadius:44,...sapphire,borderColor:'#55575D',borderWidth:2,alignItems:'center',justifyContent:'center'},ringStroke:{position:'absolute',top:3,left:3,right:3,bottom:3,borderRadius:44,borderWidth:5},ringClip:{position:'absolute',top:0,width:44,height:88,overflow:'hidden',direction:'ltr'},ringRotate:{position:'absolute',width:88,height:88},ringArc:{position:'absolute',width:44,height:88,borderWidth:5,borderTopLeftRadius:44,borderBottomLeftRadius:44,borderRightWidth:0},percent:{color:'white',fontSize:23,fontWeight:'900'},stats:{flex:1,flexDirection:'row',borderRadius:17,paddingVertical:8,alignItems:'center',minHeight:76},stat:{flex:1,alignItems:'center',gap:3},statIcon:{width:30,height:30,resizeMode:'contain'},statValue:{color:palette.ink,fontSize:17,fontWeight:'900'},statLabel:{color:palette.ink,fontSize:10,textAlign:'center'}});

const s=baseStyles;
