import { router, Redirect } from 'expo-router';
import { Linking, Pressable, Text, View } from 'react-native';
import { AppSurface, palette } from '../components/AppSurface';
import { useLocale } from '../lib/locale';
import { useAuth } from '../lib/auth';

export default function Preferences() {
  const {locale,setLocale,t} = useLocale();
  const {session}=useAuth();
  if(!session) return <Redirect href="/sign-in"/>;
  const ar=locale==='ar';
  return <AppSurface><View style={{padding:22,gap:18}}>
    <Text style={{fontSize:28,fontWeight:'800',color:palette.forest}}>{t('settings')}</Text>
    {[{label:ar?'اللغة · العربية':'Language · English',action:()=>void setLocale(ar?'en':'ar')},
      {label:ar?'إشعارات الدراسة والصوت':'Study notifications and sound',action:()=>void Linking.openSettings()},
      {label:ar?'الملف الشخصي':'Profile',action:()=>router.push('/profile')},
      {label:ar?'الرئيسية':'Home',action:()=>router.replace('/')}].map(item=><Pressable key={item.label} onPress={item.action} style={{backgroundColor:'#F7FFFBE6',borderColor:'#FFFFFF',borderWidth:1,borderRadius:18,padding:18}}><Text style={{color:palette.ink,fontSize:17}}>{item.label}</Text></Pressable>)}
  </View></AppSurface>;
}
