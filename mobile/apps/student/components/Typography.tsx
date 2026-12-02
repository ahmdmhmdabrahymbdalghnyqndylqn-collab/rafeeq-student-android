import {forwardRef,type ComponentRef} from 'react';
import {Platform,StyleSheet,Text as NativeText,TextInput as NativeTextInput,type TextProps,type TextInputProps,type TextStyle} from 'react-native';

// Use the platform's licensed system sans-serif with Arabic glyph fallback.
// The supplied iOS reference is a visual guide only, not a bundled font.
// Preserve system font scaling and Arabic ascenders/descenders.
const base:TextStyle={fontFamily:Platform.OS==='android'?'sans-serif':undefined,fontWeight:'500'};
function comfort(style:Readonly<Partial<TextStyle>>|null|undefined):TextStyle{
  const weight=style?.fontWeight;
  if(weight==='800'||weight==='900')return {fontWeight:'700'};
  if(weight==='bold')return {fontWeight:'700'};
  return {};
}
type NativeTextRef=ComponentRef<typeof NativeText>;
export const Text=forwardRef<NativeTextRef,TextProps>(function ReadableText({style,...props},ref){
  const flattened=StyleSheet.flatten(style);
  return <NativeText {...props} ref={ref} style={[base,style,comfort(flattened)]}/>;
});
type NativeInputRef=ComponentRef<typeof NativeTextInput>;
export const TextInput=forwardRef<NativeInputRef,TextInputProps>(function ReadableInput({style,...props},ref){
  const flattened=StyleSheet.flatten(style);
  return <NativeTextInput {...props} ref={ref} style={[base,style,comfort(flattened)]}/>;
});
