import {useCallback,useEffect,useRef,useState,type ComponentRef,type ReactNode} from 'react';
import {Keyboard,Platform,View,useWindowDimensions} from 'react-native';
import {keyboardInset} from '../lib/keyboard-inset';
// A root that works both when Android resizes and when a native modal overlays the keyboard.
export function KeyboardFrame({children,onKeyboard}:{children:ReactNode;onKeyboard?:(open:boolean)=>void}){
 const root=useRef<ComponentRef<typeof View>>(null);
 const top=useRef<number|null>(null);
 const [inset,setInset]=useState(0);
 const {height}=useWindowDimensions();
 const measure=useCallback(()=>{const y=top.current;if(y===null){setInset(0);return;}root.current?.measureInWindow((_x,ry,_w,rh)=>{if(top.current===y)setInset(keyboardInset(ry,rh,y));});},[]);
 useEffect(()=>{const show=Keyboard.addListener(Platform.OS==='ios'?'keyboardWillShow':'keyboardDidShow',e=>{top.current=e.endCoordinates.screenY;onKeyboard?.(true);requestAnimationFrame(measure);});const hide=Keyboard.addListener(Platform.OS==='ios'?'keyboardWillHide':'keyboardDidHide',()=>{top.current=null;setInset(0);onKeyboard?.(false);});return()=>{show.remove();hide.remove();};},[measure,onKeyboard]);
 useEffect(()=>{const frame=requestAnimationFrame(measure);return()=>cancelAnimationFrame(frame);},[height,measure]);
 return <View ref={root} collapsable={false} onLayout={measure} style={{flex:1,minHeight:0}}><View style={{flex:1,minHeight:0,paddingBottom:inset}}>{children}</View></View>;
}
