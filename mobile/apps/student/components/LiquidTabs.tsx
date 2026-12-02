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
 const dragging=useRef(false),origin=useRef(0);
 const current=useRef({selected,cell,state,entries});
 useEffect(()=>{current.current={selected,cell,state,entries};},[selected,cell,state,entries]);
 const move=useCallback((index:number)=>{const d=current.current;const target=d.state.routes.find(r=>r.name===d.entries[index]?.[0]);if(!target)return;if(d.state.routes[d.state.index]?.key!==target.key)router.navigate((target.name==='index'?'/(tabs)':'/(tabs)/'+target.name) as Href);},[]);
 const settle=useCallback((x:number)=>{Animated.parallel([Animated.spring(position,{toValue:x,useNativeDriver:true,tension:110,friction:15}),Animated.spring(stretch,{toValue:1,useNativeDriver:true,tension:110,friction:9}),Animated.spring(squash,{toValue:1,useNativeDriver:true,tension:110,friction:9})]).start();},[position,stretch,squash]);
 useEffect(()=>{if(!dragging.current)settle(selected*cell);},[selected,cell,settle]);
 useEffect(()=>{const a=Keyboard.addListener('keyboardDidShow',()=>setHidden(true));const b=Keyboard.addListener('keyboardDidHide',()=>setHidden(false));return()=>{a.remove();b.remove();};},[]);
 const [gesture,setGesture]=useState<ReturnType<typeof PanResponder.create>|null>(null);
 useEffect(()=>{
 const responder=PanResponder.create({
  onMoveShouldSetPanResponderCapture:(_,g)=>Math.abs(g.dx)>9&&Math.abs(g.dx)>Math.abs(g.dy)*1.4,
  onPanResponderGrant:()=>{dragging.current=true;position.stopAnimation();origin.current=current.current.selected*current.current.cell;},
  onPanResponderMove:(_,g)=>{const d=current.current;position.setValue(Math.max(0,Math.min((d.entries.length-1)*d.cell,origin.current+g.dx)));const deformation=Math.min(.82,Math.abs(g.dx)/(Math.max(d.cell,1)*1.7)+Math.abs(g.vx)*.08);stretch.setValue(1+deformation);squash.setValue(1-deformation*.32);},
  onPanResponderRelease:(_,g)=>{dragging.current=false;const d=current.current;const i=d.cell?Math.max(0,Math.min(d.entries.length-1,Math.round((origin.current+g.dx)/d.cell))):d.selected;move(i);settle(i*d.cell);},
  onPanResponderTerminate:()=>{dragging.current=false;settle(current.current.selected*current.current.cell);},
 });
 const setup=setTimeout(()=>setGesture(responder),0);return()=>clearTimeout(setup);
 },[move,settle,position,stretch,squash]);
 if(hidden)return null;
 return <View testID="liquid-tab-bar" style={[s.safe,{backgroundColor:dark?'#070D10':'#FFFFFF',paddingBottom:Math.max(3,bottom)}]}><View style={[s.bar,{height:Math.max(windowWidth<300?53:57,62*densityScale),backgroundColor:dark?'#0B2024':'#FFFFFF',borderColor:dark?'#27454B':'#DCE8E9'}]} onLayout={e=>setWidth(e.nativeEvent.layout.width)} {...gesture?.panHandlers}>
 <View pointerEvents="none" style={[s.gloss,{backgroundColor:dark?'#FFFFFF08':'#EAF7F833'}]}/>
 {cell>0&&<Animated.View pointerEvents="none" testID="elastic-drop" style={[s.drop,{width:cell-8,top:2*densityScale,bottom:2*densityScale,transform:[{translateX:position},{scaleX:stretch},{scaleY:squash}]}]}><Image source={require('../assets/aqua/liquid-drop.png')} style={s.dropArtwork} resizeMode="stretch" accessible={false}/></Animated.View>}
 {entries.map(([name,label,icon],i)=><Pressable key={name} testID={'liquid-tab-'+name} style={s.item} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{selected:i===selected}} onPress={()=>move(i)}><Image source={icon} style={[s.icon,{width:21*densityScale,height:21*densityScale,tintColor:i===selected?'#FFFFFF':dark?'#D7F1F1':'#12323A'}]}/><Text numberOfLines={2} style={[s.label,{color:dark?'#D7F1F1':'#12323A',fontSize:Math.max(9,10.5*densityScale),lineHeight:Math.max(11,12*densityScale),includeFontPadding:false},i===selected&&s.selected]}>{name==='teacher'?label.replace(' ','\n'):label}</Text></Pressable>)}
 </View></View>;
}
const s=StyleSheet.create({safe:{backgroundColor:'#081318',paddingHorizontal:7,paddingTop:4},bar:{height:62,borderRadius:28,backgroundColor:'#0B1920',borderWidth:1,borderColor:'#31535D',flexDirection:'row',direction:'ltr',overflow:'hidden'},gloss:{position:'absolute',left:5,right:5,top:2,height:18,borderRadius:22,backgroundColor:'#FFFFFF0B'},drop:{position:'absolute',left:4,top:1,bottom:1,borderRadius:23,backgroundColor:'transparent',overflow:'visible',shadowColor:'#18DCD4',shadowOffset:{width:0,height:1},shadowOpacity:.45,shadowRadius:8},dropArtwork:{width:'100%',height:'100%'},item:{flex:1,minWidth:0,alignItems:'center',justifyContent:'center',gap:1,paddingHorizontal:2},icon:{width:26,height:26,resizeMode:'contain'},label:{color:'#C2C4C9',fontSize:11,fontWeight:'500',textAlign:'center',width:'100%',paddingHorizontal:0},selected:{color:'#FFFFFF',fontWeight:'600'}});
