import { router, Redirect } from 'expo-router';
import {useEffect,useState} from 'react';
import {configureReminders,remindersEnabled} from '../lib/study-plan';
import { Switch,Linking, Pressable, Text, View, ScrollView, Image } from 'react-native';
import { GlassPanel, GlassPressable, pearlGlass, AppSurface, palette } from '../components/AppSurface';
import {TitleBar,artwork,Pill} from '../components/Premium';
import { useLocale } from '../lib/locale';
import {supabase} from '../lib/supabase';
import { useAuth } from '../lib/auth';

export default function Preferences() {
  const {locale,setLocale,t} = useLocale();
  const {session}=useAuth();
  const [enabled,setEnabled]=useState(true);
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const user=session?.user.id;
  useEffect(()=>{if(user) void remindersEnabled(user).then(setEnabled);},[user]);
  if(!session) return <Redirect href="/sign-in"/>;
  const ar=locale==='ar';
  return <AppSurface><ScrollView contentContainerStyle={{padding:14,gap:12,paddingBottom:24}}>
    <TitleBar title={t('settings')} onBack={()=>router.back()}/>
    <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',padding:16,borderRadius:18,...pearlGlass}}>
      <View style={{flexDirection:'row',alignItems:'center',gap:9,flex:1}}><Image source={artwork.bell} style={{width:24,height:24,resizeMode:'contain'}}/><Text style={{color:palette.ink,fontWeight:'800',flex:1}}>{ar?'تنبيه عند بدء الدراسة':'Study reminders'}</Text></View>
      <Switch trackColor={{false:'#D8D8D8',true:'#C28B25'}} thumbColor='#FFFFFF' value={enabled} disabled={busy} onValueChange={async next=>{setBusy(true);try{await configureReminders(next);setEnabled(next);setNotice('');}catch{setNotice(ar?'تحقق من إذن الإشعارات وإعدادات الهاتف':'Check the notification permission in device settings');}finally{setBusy(false);}}}/>
    </View>{notice ? <View><Text accessibilityRole="alert">{notice}</Text><Pressable onPress={()=>setNotice('')}><Text style={{color:palette.blue,fontWeight:'900'}}>OK</Text></Pressable></View>:null}
    <GlassPanel style={{padding:14,borderRadius:18,gap:10}}><Text style={{color:palette.ink,fontSize:17,fontWeight:'900'}}>{ar?'لغة التطبيق':'App language'}</Text><View style={{flexDirection:'row',gap:8}}>{(['ar','en'] as const).map(value=><Pill key={value} active={locale===value} label={value==='ar'?'العربية':'English'} onPress={()=>{void setLocale(value).then(async()=>{if(user&&supabase){const {error}=await supabase.from('profiles').update({preferred_locale:value}).eq('id',user);if(error)throw error;}}).catch(()=>setNotice(value==='ar'?'تعذر حفظ اللغة':'Could not save language'))}}/>)}</View></GlassPanel>
    {[
      {label:ar?'إشعارات الدراسة والصوت':'Study notifications and sound',icon:artwork.bell,action:()=>void Linking.openSettings()},
      {label:ar?'الملف الشخصي':'Profile',icon:artwork.teacher,action:()=>router.push('/profile')},
      {label:ar?'الرئيسية':'Home',icon:artwork.homeFilled,action:()=>router.replace('/')}].map(item=><GlassPressable key={item.label} onPress={item.action} style={{...pearlGlass,borderRadius:15,padding:15,flexDirection:'row',alignItems:'center',gap:12}}><Image source={item.icon} style={{width:29,height:29,resizeMode:'contain'}}/><Text style={{color:palette.ink,fontSize:15,fontWeight:'800',flex:1}}>{item.label}</Text><Text style={{color:palette.muted,fontSize:23}}>‹</Text></GlassPressable>)}
  </ScrollView></AppSurface>;
}
