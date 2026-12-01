import {useCallback,useEffect,useRef,useState,type ComponentProps} from 'react';
import {Animated,Image,Keyboard,PanResponder,Pressable,StyleSheet,Text,View,type ImageSourcePropType} from 'react-native';
import {Tabs,router,type Href} from 'expo-router';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
type TabProps=Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];
type Entry=readonly [string,string,ImageSourcePropType];
export function LiquidTabs({state,entries}:TabProps&{entries:readonly Entry[]}){
 const {bottom}=useSafeAreaInsets();
 const [width,setWidth]=useState(0),[hidden,setHidden]=useState(false);
 const selected=Math.max(0,entries.findIndex(e=>e[0]===state.routes[state.index]?.name));
 const cell=width/entries.length;
 const [position]=useState(()=>new Animated.Value(0));const [stretch]=useState(()=>new Animated.Value(1));
 const dragging=useRef(false),origin=useRef(0);
 const current=useRef({selected,cell,state,entries});
 useEffect(()=>{current.current={selected,cell,state,entries};},[selected,cell,state,entries]);
 const move=useCallback((index:number)=>{const d=current.current;const target=d.state.routes.find(r=>r.name===d.entries[index]?.[0]);if(!target)return;if(d.state.routes[d.state.index]?.key!==target.key)router.navigate((target.name==='index'?'/(tabs)':'/(tabs)/'+target.name) as Href);},[]);
 const settle=useCallback((x:number)=>{Animated.parallel([Animated.spring(position,{toValue:x,useNativeDriver:true,tension:110,friction:15}),Animated.spring(stretch,{toValue:1,useNativeDriver:true,tension:140,friction:12})]).start();},[position,stretch]);
 useEffect(()=>{if(!dragging.current)settle(selected*cell);},[selected,cell,settle]);
 useEffect(()=>{const a=Keyboard.addListener('keyboardDidShow',()=>setHidden(true));const b=Keyboard.addListener('keyboardDidHide',()=>setHidden(false));return()=>{a.remove();b.remove();};},[]);
 const [gesture,setGesture]=useState<ReturnType<typeof PanResponder.create>|null>(null);
 useEffect(()=>{
 const responder=PanResponder.create({
  onMoveShouldSetPanResponderCapture:(_,g)=>Math.abs(g.dx)>9&&Math.abs(g.dx)>Math.abs(g.dy)*1.4,
  onPanResponderGrant:()=>{dragging.current=true;position.stopAnimation();origin.current=current.current.selected*current.current.cell;},
  onPanResponderMove:(_,g)=>{const d=current.current;position.setValue(Math.max(0,Math.min((d.entries.length-1)*d.cell,origin.current+g.dx)));stretch.setValue(1+Math.min(.18,Math.abs(g.vx)*.055));},
  onPanResponderRelease:(_,g)=>{dragging.current=false;const d=current.current;const i=d.cell?Math.max(0,Math.min(d.entries.length-1,Math.round((origin.current+g.dx)/d.cell))):d.selected;move(i);settle(i*d.cell);},
  onPanResponderTerminate:()=>{dragging.current=false;settle(current.current.selected*current.current.cell);},
 });
 const setup=setTimeout(()=>setGesture(responder),0);return()=>clearTimeout(setup);
 },[move,settle,position,stretch]);
 if(hidden)return null;
 return <View style={[s.safe,{paddingBottom:Math.max(5,bottom)}]}><View style={s.bar} onLayout={e=>setWidth(e.nativeEvent.layout.width)} {...gesture?.panHandlers}>
 <View pointerEvents="none" style={s.gloss}/>
 {cell>0&&<Animated.View pointerEvents="none" style={[s.drop,{width:cell-6,transform:[{translateX:position},{scaleX:stretch}]}]}><View style={s.reflection}/><View style={s.rim}/></Animated.View>}
 {entries.map(([name,label,icon],i)=><Pressable key={name} style={s.item} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{selected:i===selected}} onPress={()=>move(i)}><Image source={icon} style={[s.icon,{tintColor:i===selected?'#FFFFFF':'#C2C4C9'}]}/><Text numberOfLines={1} style={[s.label,i===selected&&s.selected]}>{label}</Text></Pressable>)}
 </View></View>;
}
const s=StyleSheet.create({safe:{backgroundColor:'#101113',paddingHorizontal:9,paddingTop:4},bar:{height:65,borderRadius:29,backgroundColor:'#17191D',borderWidth:1,borderColor:'#42454B',flexDirection:'row',direction:'ltr',overflow:'hidden'},gloss:{position:'absolute',left:5,right:5,top:2,height:18,borderRadius:22,backgroundColor:'#FFFFFF0B'},drop:{position:'absolute',left:3,top:3,bottom:3,borderRadius:26,backgroundColor:'#DDE7F32E',borderColor:'#E9F3FF91',borderWidth:1.3,overflow:'hidden'},reflection:{position:'absolute',top:1,left:5,right:5,height:15,borderRadius:17,backgroundColor:'#FFFFFF38'},rim:{position:'absolute',left:3,right:3,bottom:1,height:7,borderRadius:15,backgroundColor:'#101C3038'},item:{flex:1,alignItems:'center',justifyContent:'center',gap:3},icon:{width:26,height:26,resizeMode:'contain'},label:{color:'#C2C4C9',fontSize:10,fontWeight:'600'},selected:{color:'#FFFFFF',fontWeight:'800'}});
