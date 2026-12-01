import {createContext,useContext,useEffect,useState,type ReactNode} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {useColorScheme,StyleSheet,type ViewStyle,type TextStyle,type ImageStyle} from 'react-native';

type Mode='light'|'dark';
const ThemeContext=createContext<{dark:boolean;toggle:()=>void}>({dark:false,toggle:()=>{}});
const storageKey='rafeeq.appearance';
export function AppearanceProvider({children}:{children:ReactNode}){
 const system=useColorScheme();
 const [mode,setMode]=useState<Mode|null>(null);
 useEffect(()=>{let active=true;void AsyncStorage.getItem(storageKey).then(value=>{if(active&&(value==='light'||value==='dark'))setMode(current=>current??value);}).catch(()=>undefined);return()=>{active=false;};},[]);
 const dark=(mode??(system==='dark'?'dark':'light'))==='dark';
 const toggle=()=>{const next=dark?'light':'dark';setMode(next);void AsyncStorage.setItem(storageKey,next).catch(()=>undefined);};
 return <ThemeContext.Provider value={{dark,toggle}}>{children}</ThemeContext.Provider>;
}
export const useAppearance=()=>useContext(ThemeContext);
const isHex=(v:unknown):v is string=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
function luminance(v:string){return .2126*parseInt(v.slice(1,3),16)+.7152*parseInt(v.slice(3,5),16)+.0722*parseInt(v.slice(5,7),16);}
export function nightStyle<T extends ViewStyle|TextStyle|ImageStyle>(style:T):T{
 const result={...style} as Record<string,unknown>;
 for(const key of Object.keys(result)){
  const value=result[key];if(!isHex(value))continue;const light=luminance(value);
  if(key==='color'||key==='placeholderTextColor'){
   if(light<155)result[key]=light<85?'#F5F5F5':'#BFC2C8';
  }else if(key==='backgroundColor'&&light>215)result[key]='#202226';
  else if(key.startsWith('border')&&key.endsWith('Color')&&light>175)result[key]='#3B3D43';
 }
 return result as T;
}
export function nightStyles<T extends Record<string,ViewStyle|TextStyle|ImageStyle>>(styles:T):T{
 return Object.fromEntries(Object.entries(styles).map(([key,style])=>[key,nightStyle(StyleSheet.flatten(style)??{})])) as T;
}
