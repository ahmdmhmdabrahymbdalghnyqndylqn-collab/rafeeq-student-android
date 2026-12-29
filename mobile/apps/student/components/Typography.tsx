import {forwardRef,type ComponentRef} from 'react';
import {Platform,StyleSheet,Text as NativeText,TextInput as NativeTextInput,type TextProps,type TextInputProps,type TextStyle} from 'react-native';

// Licensed, bundled IBM Plex Sans Arabic supplies consistent Latin and Arabic glyphs.
// Keep accessibility scaling enabled; do not force a fixed text height.
const base:TextStyle={fontWeight:'500'};
function comfort(style:Readonly<Partial<TextStyle>>|null|undefined):TextStyle{
  const weight=style?.fontWeight;
  const bold=weight==='bold'||weight==='600'||weight==='700'||weight==='800'||weight==='900';
  if(Platform.OS==='android'&&!style?.fontFamily){
    const name=bold?'SemiBold':weight==='normal'||weight==='400'||weight==='300'||weight==='200'||weight==='100'?'Regular':'Medium';
    return {fontFamily:'IBMPlexSansArabic-'+name,fontWeight:'normal'};
  }
  return bold?{fontWeight:'600'}:{};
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
