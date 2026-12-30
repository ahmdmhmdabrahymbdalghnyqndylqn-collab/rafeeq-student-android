import {TapTarget as Pressable} from './TapTarget';
import {Text} from './Typography';
import {Image, StyleSheet, View, type ImageSourcePropType, type ViewStyle} from 'react-native';
import {useAppearance,nightStyles} from '../lib/appearance';
import {AquaHeader,brandImage} from './AquaHeader';
import {router} from 'expo-router';
import {GlassPanel,GlassSheen,Material,palette,pearlGlass,sapphire} from './AppSurface';
export const artwork={
 logo:brandImage,
 headerCap:brandImage,
 nightBooks:require('../assets/champagne/0.webp'),
 books:require('../assets/luxury-icons/teacher.png'),
 teacher:require('../assets/pearl/bot.png'),
 competition:require('../assets/champagne/1.webp'),
 library:require('../assets/champagne/4.webp'),
 planner:require('../assets/champagne/3.webp'),
 clock:require('../assets/luxury-icons/clock.png'),
 tasks:require('../assets/champagne/3.webp'),
 stats:require('../assets/champagne/2.webp'),
 trophy:require('../assets/champagne/1.webp'),
 navActive:require('../assets/reference/blue.png'),
 homeFilled:require('../assets/crystal/index.png'),
 duel:require('../assets/champagne/1.webp'),
 flame:require('../assets/luxury-icons/flame.png'),
 bell:require('../assets/luxury-icons/bell.png'),
 mic:require('../assets/crystal/mic.png'),
 back:require('../assets/reference/back.png'),
 classroom:require('../assets/luxury-icons/teacher.png'),
 camera:require('../assets/crystal/camera.png'),
 pdf:require('../assets/crystal/pdf.png'),
 profile:require('../assets/crystal/profile.png'),
 security:require('../assets/crystal/security.png'),
};
export function TitleBar({title,icon,onBack,onAction,actionLabel}:{title:string;icon?:ImageSourcePropType;onBack?:()=>void;onAction?:()=>void;actionLabel?:string}){
 const {dark,toggle}=useAppearance();const headInk=dark?'#FBF5EE':'#141414';const control={backgroundColor:dark?'#583D1EAA':'#FFFFFF60',borderColor:dark?'#E7C49D':'#FFFFFF',borderRadius:24,width:44,height:44};
 return <AquaHeader><Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack??(()=>router.navigate('/(tabs)'))} style={[s.circle,control]}><Text style={[s.back,{color:headInk}]}>‹</Text></Pressable><View style={s.titleGroup}><Image accessible={false} source={brandImage} style={{width:45,height:22,resizeMode:"contain"}}/><Text numberOfLines={1} style={[s.title,{color:headInk}]}>{title}</Text></View>{onAction?<Pressable accessibilityRole="button" onPress={onAction} style={[s.circle,control]}><Text style={[s.action,{color:headInk}]}>{actionLabel??'•••'}</Text></Pressable>:icon?<Image source={icon} style={s.headerIcon}/>:<View style={{width:36}}/>}<Pressable accessibilityRole="button" accessibilityLabel="تغيير الوضع" accessibilityState={{selected:dark}} onPress={toggle} style={[s.circle,control]}><Text style={[s.action,{color:headInk,fontSize:19}]}>{dark?'☼':'☾︎'}</Text></Pressable></AquaHeader>;
}
export function JewelButton({label,onPress,disabled=false,style}:{label:string;onPress:()=>void;disabled?:boolean;style?:ViewStyle}){return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[s.jewel,style,disabled&&{opacity:.45}]}><Material gold radius={24}/><GlassSheen gold radius={24}/><Text style={s.jewelText}>{label}</Text></Pressable>}
export function Pill({label,active,onPress}:{label:string;active:boolean;onPress:()=>void}){const {dark}=useAppearance();const s=dark?nightStyles(baseStyles):baseStyles;return <Pressable accessibilityRole="button" accessibilityState={{selected:active}} onPress={onPress} style={[s.pill,active?{...sapphire,backgroundColor:'#F0DBC3'}:dark?{backgroundColor:'#292929',borderWidth:1,borderColor:'#4B4B4B'}:pearlGlass]}><Material gold={active} radius={19}/><GlassSheen dark={dark} gold={active} radius={19}/><Text numberOfLines={1} style={[s.pillText,active&&{color:'#45321D'}]}>{label}</Text></Pressable>}
export function ProgressRing({percent,scale=1,home=false}:{percent:number;scale?:number;home?:boolean}){const {dark}=useAppearance();return <View style={{width:88*scale,height:88*scale,alignItems:'center',justifyContent:'center'}}><View style={[s.ring,{backgroundColor:dark?'#7C6346':'#FBF5EE'},home&&{shadowColor:dark?'#F0DBC3':'#BA9C7A',shadowOpacity:dark?.28:.20,shadowRadius:9}, {transform:[{scale}]}]}><GlassSheen dark={dark} radius={44}/><View pointerEvents="none" style={[s.ringStroke,{borderColor:dark?'#7C6346':'#F0DBC3'}]}/>{[0,1].map(half=>{const degrees=Math.max(0,Math.min(180,percent*3.6-half*180));return degrees>0?<View key={half} pointerEvents="none" style={[s.ringClip,{left:half?0:44}]}><View style={[s.ringRotate,{left:half?0:-44,transform:[{rotate:degrees+'deg'}]}]}><View style={[s.ringArc,{left:half?44:0,borderColor:half?'#F0DBC3':'#F0DBC3',transform:[{scaleX:half?-1:1}]}]}/></View></View>:null})}<Text style={[s.percent,{color:dark?'#FBF5EE':'#45321D'}]}>{percent}%</Text></View></View>}
export function Stats({done,minutes,streak,ar,scale=1,home=false,style}:{done:number;minutes:number;streak:number;ar:boolean;scale?:number;home?:boolean;style?:ViewStyle}){const {dark}=useAppearance();const s=dark?nightStyles(baseStyles):baseStyles;return <GlassPanel style={[s.stats,{minHeight:(home?78:68)*scale,paddingVertical:(home?6:4)*scale,alignItems:'stretch'},style]}>{([{value:done,ar:'مهام\nمكتملة',en:'Completed',source:artwork.trophy},{value:minutes>=60?Math.round(minutes/6)/10+'h':minutes+'m',ar:'وقت\nالدراسة',en:'Study\ntime',source:artwork.clock},{value:streak,ar:'أيام\nمتتالية',en:'Day\nstreak',source:artwork.flame}]).map((v,i)=><View key={v.en} style={[s.stat,i!==0&&{borderStartWidth:1,borderStartColor:dark?'#7C6346':'#F1DCC4'}]}><Image source={v.source} style={[s.statIcon,{width:24*scale,height:24*scale}]}/><Text style={[s.statValue,{fontSize:Math.max(13,15*scale),lineHeight:Math.max(17,19*scale),includeFontPadding:false},home&&dark&&{color:'#FFFFFF'}]}>{v.value}</Text><Text numberOfLines={home?2:undefined} style={[s.statLabel,{fontSize:home?Math.max(9,10*scale):Math.max(10,11*scale),lineHeight:Math.max(13,14*scale),includeFontPadding:false},home&&{color:dark?'#FBF5EE':'#515151'}]}>{home?(ar?v.ar:v.en).replace(/\n/g,' '):(ar?v.ar:v.en)}</Text></View>)}</GlassPanel>}
const baseStyles=StyleSheet.create({titleGroup:{flex:1,alignItems:'center',gap:3},miniBrand:{width:58,height:39,resizeMode:'contain'},circle:{width:35,height:35,borderRadius:12,borderColor:'#4A4A4A',borderWidth:1,backgroundColor:'#2A1C0D',alignItems:'center',justifyContent:'center'},back:{color:'#FFFFFF',fontSize:32,lineHeight:35,fontWeight:'600'},action:{color:'#FFFFFF',fontSize:12,fontWeight:'800'},title:{width:'100%',textAlign:'center',fontWeight:'900',fontSize:18,color:'#372613'},headerIcon:{width:33,height:30,resizeMode:'contain'},jewel:{...sapphire,backgroundColor:'#F0DBC3',borderColor:'#816444',borderRadius:24,minHeight:43,justifyContent:'center',alignItems:'center',paddingHorizontal:20,paddingVertical:10},jewelText:{color:'#45321D',fontWeight:'900',fontSize:15,textAlign:'center'},pill:{flex:1,minHeight:35,paddingHorizontal:8,paddingVertical:7,borderRadius:19,justifyContent:'center',alignItems:'center'},pillText:{color:palette.ink,fontSize:12,fontWeight:'800'},ring:{width:88,height:88,borderRadius:44,...sapphire,borderColor:'#BA9C7A',borderWidth:2,alignItems:'center',justifyContent:'center'},ringStroke:{position:'absolute',top:0,left:0,right:0,bottom:0,borderRadius:44,borderWidth:8},ringClip:{position:'absolute',top:0,width:44,height:88,overflow:'hidden',direction:'ltr'},ringRotate:{position:'absolute',width:88,height:88},ringArc:{position:'absolute',width:44,height:88,borderWidth:8,borderTopLeftRadius:44,borderBottomLeftRadius:44,borderRightWidth:0},percent:{color:'white',fontSize:23,fontWeight:'900'},stats:{flex:1,flexDirection:'row',borderRadius:20,paddingVertical:8,alignItems:'center',minHeight:76},stat:{flex:1,minWidth:0,paddingHorizontal:3,alignItems:'center',justifyContent:'center',gap:2},statIcon:{width:30,height:30,resizeMode:'contain'},statValue:{color:'#372613',fontSize:17,fontWeight:'900'},statLabel:{color:'#372613',fontSize:10,textAlign:'center',width:'100%'}});

const s=baseStyles;
