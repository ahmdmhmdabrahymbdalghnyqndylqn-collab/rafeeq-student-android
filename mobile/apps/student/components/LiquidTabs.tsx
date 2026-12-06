import {Text} from './Typography';
import {useCallback,useEffect,useRef,useState,type ComponentProps} from 'react';
import {Animated, Image, Keyboard, PanResponder, Pressable, StyleSheet, View, useWindowDimensions, type ImageSourcePropType} from 'react-native';
import {Tabs,router,type Href} from 'expo-router';
import {useAppearance} from '../lib/appearance';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
type TabProps=Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];
type Entry=readonly [string,string,ImageSourcePropType];
export function LiquidTabs({state,entries}:TabProps&{entries:readonly Entry[]}){
 const {bottom}=useSafeAreaInsets();const {width:windowWidth}=useWindowDimensions();const densityScale=Math.max(.68,Math.min(1,windowWidth/390));const {dark}=useAppearance();
 const [width,setWidth]=useState(0),[hidden,setHidden]=useState(false);
 const selected=Math.max(0,entries.findIndex(e=>e[0]===state.routes[state.index]?.name));
 const cell=width/entries.length;
 const [position]=useState(()=>new Animated.Value(0));const [stretch]=useState(()=>new Animated.Value(1));const [squash]=useState(()=>new Animated.Value(1));
 const dragging=useRef(false),origin=useRef(0),lastSelected=useRef(selected);
 const current=useRef({selected,cell,state,entries});
 useEffect(()=>{current.current={selected,cell,state,entries};},[selected,cell,state,entries]);
 const move=useCallback((index:number)=>{const d=current.current;const target=d.state.routes.find(r=>r.name===d.entries[index]?.[0]);if(!target)return;if(d.state.routes[d.state.index]?.key!==target.key)router.navigate((target.name==='index'?'/(tabs)':'/(tabs)/'+target.name) as Href);},[]);
 const settle=useCallback((x:number)=>{Animated.parallel([Animated.spring(position,{toValue:x,useNativeDriver:true,tension:120,friction:11}),Animated.spring(stretch,{toValue:1,useNativeDriver:true,tension:110,friction:9}),Animated.spring(squash,{toValue:1,useNativeDriver:true,tension:110,friction:9})]).start();},[position,stretch,squash]);
 useEffect(()=>{if(dragging.current)return;if(cell>0&&lastSelected.current!==selected){stretch.setValue(1.28);squash.setValue(.89);}lastSelected.current=selected;settle(selected*cell);},[selected,cell,settle,stretch,squash]);
 useEffect(()=>{const a=Keyboard.addListener('keyboardDidShow',()=>setHidden(true));const b=Keyboard.addListener('keyboardDidHide',()=>setHidden(false));return()=>{a.remove();b.remove();};},[]);
 const [gesture,setGesture]=useState<ReturnType<typeof PanResponder.create>|null>(null);
 useEffect(()=>{
 const responder=PanResponder.create({
  onMoveShouldSetPanResponderCapture:(_,g)=>Math.abs(g.dx)>9&&Math.abs(g.dx)>Math.abs(g.dy)*1.4,
  onPanResponderGrant:()=>{dragging.current=true;position.stopAnimation();stretch.stopAnimation();squash.stopAnimation();origin.current=current.current.selected*current.current.cell;},
  onPanResponderMove:(_,g)=>{const d=current.current;position.setValue(Math.max(0,Math.min((d.entries.length-1)*d.cell,origin.current+g.dx)));const deformation=Math.min(.72,Math.abs(g.dx)/(Math.max(d.cell,1)*1.65)+Math.abs(g.vx)*.12);stretch.setValue(1+deformation);squash.setValue(1-deformation*.37);},
  onPanResponderRelease:(_,g)=>{dragging.current=false;const d=current.current;const i=d.cell?Math.max(0,Math.min(d.entries.length-1,Math.round((origin.current+g.dx)/d.cell))):d.selected;move(i);settle(i*d.cell);},
  onPanResponderTerminate:()=>{dragging.current=false;settle(current.current.selected*current.current.cell);},
 });
 const setup=setTimeout(()=>setGesture(responder),0);return()=>clearTimeout(setup);
 },[move,settle,position,stretch,squash]);
 if(hidden)return null;
 return <View testID="liquid-tab-bar" style={[s.safe,{backgroundColor:dark?'#242424':'#FFFFFF',paddingBottom:Math.max(3,bottom)}]}><View style={[s.bar,{height:Math.max(windowWidth<300?53:57,62*densityScale),backgroundColor:dark?'#171615':'#F7F6EF',borderColor:dark?'#86775C':'#E5DED1'}]} onLayout={e=>setWidth(e.nativeEvent.layout.width)} {...gesture?.panHandlers}>
 <View pointerEvents="none" style={[s.gloss,{backgroundColor:dark?'#FFFFFF0C':'#FFFFFFBB'}]}/>
 {cell>0&&<Animated.View pointerEvents="none" testID="elastic-drop" style={[s.drop,{width:cell-8,top:2*densityScale,bottom:2*densityScale,shadowOpacity:dark?.65:.35,transform:[{translateX:position},{scaleX:stretch},{scaleY:squash}]}]}><View style={[s.outerHalo,{borderColor:dark?'#FFF39438':'#FFF29B35'}]}/><View style={[s.nearHalo,{borderColor:dark?'#FFF5A8B0':'#F9ECA48A'}]}/><View style={[s.clearGlass,{backgroundColor:dark?'rgba(255,255,255,0.10)':'rgba(224,177,66,0.17)',borderColor:dark?'#FFF3AE':'#E5CC7B',experimental_backgroundImage:'linear-gradient(140deg, #FFE7A530 0%, #C7891822 38%, #08070400 58%, #EAB84438 95%)',borderTopColor:'#FFF3C3',borderBottomColor:'#EDBA52'}]}><View style={[s.innerRim,{borderColor:dark?'#FFF8D94D':'#FFFFFFE6'}]}/><View style={[s.dropHighlight,{borderTopColor:dark?'#FFFFFFBD':'#FFFFFF',borderLeftColor:dark?'#FFFFFF65':'#FFFFFFCC'}]}/><View style={[s.lowerReflection,{borderBottomColor:dark?'#F6E6A282':'#E9D99696'}]}/></View></Animated.View>}
 {entries.map(([name,label,icon],i)=><Pressable key={name} testID={'liquid-tab-'+name} style={s.item} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{selected:i===selected}} onPress={()=>move(i)}><Image source={icon} style={[s.icon,{width:21*densityScale,height:21*densityScale,tintColor:dark?(i===selected?'#FFDC81':'#F0EEE9'):(i===selected?'#50482D':'#56574F')}]}/><Text numberOfLines={2} style={[s.label,{color:dark?'#F0EEE9':'#56574F',fontSize:Math.max(9,10.5*densityScale),lineHeight:Math.max(11,12*densityScale),includeFontPadding:false},i===selected&&[s.selected,{color:dark?'#FFDC81':'#50482D'}]]}>{name==='teacher'?label.replace(' ','\n'):label}</Text></Pressable>)}
 </View></View>;
}
const s=StyleSheet.create({safe:{backgroundColor:'#081318',paddingHorizontal:7,paddingTop:4},bar:{height:62,borderRadius:28,backgroundColor:'#0B1920',borderWidth:1,borderColor:'#494949',flexDirection:'row',direction:'ltr',overflow:'hidden'},gloss:{position:'absolute',left:5,right:5,top:2,height:18,borderRadius:22,backgroundColor:'#FFFFFF0B'},drop:{position:'absolute',left:4,top:1,bottom:1,borderRadius:23,backgroundColor:'transparent',overflow:'visible',shadowColor:'#F9E995',shadowOffset:{width:0,height:0},shadowOpacity:.27,shadowRadius:9},outerHalo:{position:'absolute',top:-3,bottom:-3,left:-3,right:-3,borderRadius:27,borderWidth:2},nearHalo:{position:'absolute',top:-1,bottom:-1,left:-1,right:-1,borderRadius:24,borderWidth:2},clearGlass:{flex:1,borderRadius:23,borderWidth:1.5,overflow:'hidden'},innerRim:{position:'absolute',top:2,bottom:2,left:2,right:2,borderRadius:20,borderWidth:1},dropHighlight:{position:'absolute',top:3,left:6,right:8,height:16,borderTopLeftRadius:17,borderTopRightRadius:15,borderTopWidth:2,borderLeftWidth:1},lowerReflection:{position:'absolute',bottom:2,left:10,right:6,height:12,borderBottomLeftRadius:12,borderBottomRightRadius:14,borderBottomWidth:1.5},item:{flex:1,minWidth:0,alignItems:'center',justifyContent:'center',gap:1,paddingHorizontal:2},icon:{width:26,height:26,resizeMode:'contain'},label:{color:'#C2C4C9',fontSize:11,fontWeight:'500',textAlign:'center',width:'100%',paddingHorizontal:0},selected:{color:'#FFFFFF',fontWeight:'600'}});
