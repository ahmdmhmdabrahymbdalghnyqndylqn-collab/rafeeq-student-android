import {Text} from './Typography';
import {Image, Pressable, StyleSheet, View, type ImageSourcePropType, type ViewStyle} from 'react-native';
import {useAppearance,nightStyles} from '../lib/appearance';
import {AquaHeader,brandImage} from './AquaHeader';
import {router} from 'expo-router';
import {GlassPanel,Material,palette,pearlGlass,sapphire} from './AppSurface';
export const artwork={
 logo:brandImage,
 books:require('../assets/aqua/hero.png'),
 teacher:require('../assets/aqua/teacher.png'),
 competition:require('../assets/aqua/competition.png'),
 library:require('../assets/aqua/library.png'),
 planner:require('../assets/aqua/planner.png'),
 clock:require('../assets/aqua/clock.png'),
 tasks:require('../assets/aqua/tasks.png'),
 stats:require('../assets/aqua/stats.png'),
 trophy:require('../assets/aqua/trophy.png'),
 navActive:require('../assets/aqua/active-ring.png'),
 homeFilled:require('../assets/aqua/home-filled.png'),
 duel:require('../assets/aqua/duel.png'),
 flame:require('../assets/aqua/flame.png'),
 bell:require('../assets/reference/bell.png'),
 mic:require('../assets/reference/mic.png'),
 back:require('../assets/reference/back.png'),
};
export function TitleBar({title,icon,onBack,onAction,actionLabel}:{title:string;icon?:ImageSourcePropType;onBack?:()=>void;onAction?:()=>void;actionLabel?:string}){
 const {dark,toggle}=useAppearance();const headInk=dark?'#F3FFFF':'#10282F';const control=dark?{backgroundColor:'#10252B',borderColor:'#34525A'}:{backgroundColor:'#E9F9FA',borderColor:'#A8DCDD'};
 return <AquaHeader><Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack??(()=>router.navigate('/(tabs)'))} style={[s.circle,control]}><Text style={[s.back,{color:headInk}]}>‹</Text></Pressable><View style={s.titleGroup}><Image source={brandImage} style={s.miniBrand}/><Text numberOfLines={1} style={[s.title,{color:headInk}]}>{title}</Text></View>{onAction?<Pressable accessibilityRole="button" onPress={onAction} style={[s.circle,control]}><Text style={[s.action,{color:headInk}]}>{actionLabel??'•••'}</Text></Pressable>:icon?<Image source={icon} style={s.headerIcon}/>:<View style={{width:36}}/>}<Pressable accessibilityRole="button" accessibilityLabel="تغيير الوضع" accessibilityState={{selected:dark}} onPress={toggle} style={[s.circle,control]}><Text style={[s.action,{color:headInk,fontSize:19}]}>{dark?'☀':'☾'}</Text></Pressable></AquaHeader>;
}
export function JewelButton({label,onPress,disabled=false,style}:{label:string;onPress:()=>void;disabled?:boolean;style?:ViewStyle}){return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[s.jewel,style,disabled&&{opacity:.45}]}><Material gold radius={24}/><Text style={s.jewelText}>{label}</Text></Pressable>}
export function Pill({label,active,onPress}:{label:string;active:boolean;onPress:()=>void}){const {dark}=useAppearance();const s=dark?nightStyles(baseStyles):baseStyles;return <Pressable accessibilityRole="button" accessibilityState={{selected:active}} onPress={onPress} style={[s.pill,active?{...sapphire,backgroundColor:'#13DCD7'}:dark?{backgroundColor:'#14272F',borderWidth:1,borderColor:'#2D4A53'}:pearlGlass]}><Material gold={active} radius={19}/><Text numberOfLines={1} style={[s.pillText,active&&{color:'#09272C'}]}>{label}</Text></Pressable>}
export function ProgressRing({percent,scale=1}:{percent:number;scale?:number}){return <View style={{width:88*scale,height:88*scale,alignItems:'center',justifyContent:'center'}}><View style={[s.ring,{transform:[{scale}]}]}><Material dark radius={44}/><View pointerEvents="none" style={[s.ringStroke,{borderColor:'#21C8C1'}]}/>{[0,1].map(half=>{const degrees=Math.max(0,Math.min(180,percent*3.6-half*180));return degrees>0?<View key={half} pointerEvents="none" style={[s.ringClip,{left:half?0:44}]}><View style={[s.ringRotate,{left:half?0:-44,transform:[{rotate:degrees+'deg'}]}]}><View style={[s.ringArc,{left:half?44:0,borderColor:half?palette.champagne:palette.cyan,transform:[{scaleX:half?-1:1}]}]}/></View></View>:null})}<Text style={s.percent}>{percent}%</Text></View></View>}
export function Stats({done,minutes,streak,ar,scale=1}:{done:number;minutes:number;streak:number;ar:boolean;scale?:number}){const {dark}=useAppearance();const s=dark?nightStyles(baseStyles):baseStyles;return <GlassPanel style={[s.stats,{minHeight:68*scale,paddingVertical:4*scale,alignItems:'stretch'}]}>{([{value:done,ar:'مهام\nمكتملة',en:'Completed',source:artwork.trophy},{value:minutes>=60?Math.round(minutes/6)/10+'h':minutes+'m',ar:'وقت\nالدراسة',en:'Study\ntime',source:artwork.clock},{value:streak,ar:'أيام\nمتتالية',en:'Day\nstreak',source:artwork.flame}]).map((v,i)=><View key={v.en} style={[s.stat,i!==0&&{borderStartWidth:1,borderStartColor:dark?'#36535B':'#DCE9EB'}]}><Image source={v.source} style={[s.statIcon,{width:24*scale,height:24*scale}]}/><Text style={[s.statValue,{fontSize:Math.max(13,15*scale),lineHeight:Math.max(17,19*scale),includeFontPadding:false}]}>{v.value}</Text><Text style={[s.statLabel,{fontSize:Math.max(10,11*scale),lineHeight:Math.max(13,14*scale),includeFontPadding:false}]}>{ar?v.ar:v.en}</Text></View>)}</GlassPanel>}
const baseStyles=StyleSheet.create({titleGroup:{flex:1,alignItems:'center',gap:3},miniBrand:{width:58,height:39,resizeMode:'contain'},circle:{width:35,height:35,borderRadius:18,borderColor:'#365661',borderWidth:1,backgroundColor:'#152831',alignItems:'center',justifyContent:'center'},back:{color:'#FFFFFF',fontSize:32,lineHeight:35,fontWeight:'600'},action:{color:'#FFFFFF',fontSize:12,fontWeight:'800'},title:{width:'100%',textAlign:'center',fontWeight:'900',fontSize:16,color:'#FFFFFF'},headerIcon:{width:33,height:30,resizeMode:'contain'},jewel:{...sapphire,backgroundColor:'#10CDC9',borderColor:'#008E96',borderRadius:24,minHeight:43,justifyContent:'center',alignItems:'center',paddingHorizontal:20,paddingVertical:10},jewelText:{color:'#06272C',fontWeight:'900',fontSize:15,textAlign:'center'},pill:{flex:1,minHeight:35,paddingHorizontal:8,paddingVertical:7,borderRadius:19,justifyContent:'center',alignItems:'center'},pillText:{color:palette.ink,fontSize:12,fontWeight:'800'},ring:{width:88,height:88,borderRadius:44,...sapphire,borderColor:'#20B8BE',borderWidth:2,alignItems:'center',justifyContent:'center'},ringStroke:{position:'absolute',top:3,left:3,right:3,bottom:3,borderRadius:44,borderWidth:5},ringClip:{position:'absolute',top:0,width:44,height:88,overflow:'hidden',direction:'ltr'},ringRotate:{position:'absolute',width:88,height:88},ringArc:{position:'absolute',width:44,height:88,borderWidth:5,borderTopLeftRadius:44,borderBottomLeftRadius:44,borderRightWidth:0},percent:{color:'white',fontSize:23,fontWeight:'900'},stats:{flex:1,flexDirection:'row',borderRadius:17,paddingVertical:8,alignItems:'center',minHeight:76},stat:{flex:1,minWidth:0,paddingHorizontal:3,alignItems:'center',justifyContent:'center',gap:2},statIcon:{width:30,height:30,resizeMode:'contain'},statValue:{color:palette.ink,fontSize:17,fontWeight:'900'},statLabel:{color:palette.ink,fontSize:10,textAlign:'center',width:'100%'}});

const s=baseStyles;
