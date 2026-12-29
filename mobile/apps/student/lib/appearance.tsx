import {createContext,useContext,useEffect,useState,type ReactNode} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {StyleSheet,type ViewStyle,type TextStyle,type ImageStyle} from 'react-native';

type Mode='light'|'dark';
const ThemeContext=createContext<{dark:boolean;toggle:()=>void}>({dark:false,toggle:()=>{}});
const storageKey='rafeeq.appearance';
export function AppearanceProvider({children}:{children:ReactNode}){
 const [mode,setMode]=useState<Mode|null>(null);
 useEffect(()=>{let active=true;void AsyncStorage.getItem(storageKey).then(value=>{if(active&&(value==='light'||value==='dark'))setMode(current=>current??value);}).catch(()=>undefined);return()=>{active=false;};},[]);
 const dark=(mode??'light')==='dark';
 useEffect(()=>{if(mode!==null)void AsyncStorage.setItem(storageKey,mode).catch(()=>undefined);},[mode]);
 const toggle=()=>setMode(current=>current==='dark'?'light':'dark');
 return <ThemeContext.Provider value={{dark,toggle}}>{children}</ThemeContext.Provider>;
}
export const useAppearance=()=>useContext(ThemeContext);
const isHex=(v:unknown):v is string=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
function luminance(v:string){return .2126*parseInt(v.slice(1,3),16)+.7152*parseInt(v.slice(3,5),16)+.0722*parseInt(v.slice(5,7),16);}
export function nightStyle<T extends ViewStyle|TextStyle|ImageStyle>(style:T):T{
 const result={...style} as Record<string,unknown>;
 for(const key of Object.keys(result)){
  const value=result[key];if(!isHex(value))continue;const light=luminance(value);
  if(key==='color'||key==='placeholderTextColor'||key==='tintColor'){
   if(light<175){const [r,g,b]=[parseInt(value.slice(1,3),16),parseInt(value.slice(3,5),16),parseInt(value.slice(5,7),16)];result[key]=g>r*1.4&&b>r*1.4?'#EFF8FF':r>g*1.4?'#FF9696':g>r*1.4?'#79E8AA':light<85?'#EAF6FF':'#EAF6FF';}
  }else if(key==='backgroundColor'&&light>200){const r=parseInt(value.slice(1,3),16),g=parseInt(value.slice(3,5),16),b=parseInt(value.slice(5,7),16);result[key]=r>g+15?'#43262B':g>r+15&&g>b+10?'#21483A':'#123960';}
  else if(key.startsWith('border')&&key.endsWith('Color')&&light>175)result[key]=key==='borderTopColor'?'#99DFFF':key==='borderBottomColor'?'#337AB9':'#528CC2';
 }
 if(result.experimental_backgroundImage){
   result.experimental_backgroundImage='linear-gradient(152deg, #1F578999, #03274BD9, #012043DA, #104A7D99)';
   result.backgroundColor='#031D40CB';
   result.borderColor='#8BCEFF';
   result.borderTopColor='#E4FAFF';
 }
 return result as T;
}
export function nightStyles<T extends Record<string,ViewStyle|TextStyle|ImageStyle>>(styles:T):T{
 return Object.fromEntries(Object.entries(styles).map(([key,style])=>[key,nightStyle(StyleSheet.flatten(style)??{})])) as T;
}
