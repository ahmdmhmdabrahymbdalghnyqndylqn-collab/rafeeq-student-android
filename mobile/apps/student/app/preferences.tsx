import { router, Redirect } from 'expo-router';
import {useEffect,useState} from 'react';
import {configureReminders,remindersEnabled} from '../lib/study-plan';
import { Switch,Linking, Pressable, Text, View } from 'react-native';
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
  return <AppSurface><View style={{padding:22,gap:18}}>
    <TitleBar title={t('settings')} icon={artwork.planner} onBack={()=>router.back()}/>
    <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',padding:16,borderRadius:18,...pearlGlass}}>
      <Text>{ar?'تنبيه عند بدء الدراسة':'Study reminders'}</Text>
      <Switch value={enabled} disabled={busy} onValueChange={async next=>{setBusy(true);try{await configureReminders(next);setEnabled(next);setNotice('');}catch{setNotice(ar?'تحقق من إذن الإشعارات وإعدادات الهاتف':'Check the notification permission in device settings');}finally{setBusy(false);}}}/>
    </View>{notice ? <View><Text accessibilityRole="alert">{notice}</Text><Pressable onPress={()=>setNotice('')}><Text style={{color:palette.blue,fontWeight:'900'}}>OK</Text></Pressable></View>:null}
    <GlassPanel style={{padding:14,borderRadius:18,gap:10}}><Text style={{color:palette.ink,fontSize:17,fontWeight:'900'}}>{ar?'لغة التطبيق':'App language'}</Text><View style={{flexDirection:'row',gap:8}}>{(['ar','en'] as const).map(value=><Pill key={value} active={locale===value} label={value==='ar'?'العربية':'English'} onPress={()=>{void setLocale(value).then(async()=>{if(user&&supabase){const {error}=await supabase.from('profiles').update({preferred_locale:value}).eq('id',user);if(error)throw error;}}).catch(()=>setNotice(value==='ar'?'تعذر حفظ اللغة':'Could not save language'))}}/>)}</View></GlassPanel>
    {[
      {label:ar?'إشعارات الدراسة والصوت':'Study notifications and sound',action:()=>void Linking.openSettings()},
      {label:ar?'الملف الشخصي':'Profile',action:()=>router.push('/profile')},
      {label:ar?'الرئيسية':'Home',action:()=>router.replace('/')}].map(item=><GlassPressable key={item.label} onPress={item.action} style={{...pearlGlass,borderColor:'#FFFFFF',borderWidth:1,borderRadius:18,padding:18}}><Text style={{color:palette.ink,fontSize:17}}>{item.label}</Text></GlassPressable>)}
  </View></AppSurface>;
}
