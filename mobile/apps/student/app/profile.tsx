import {useState} from 'react';
import {router,Redirect} from 'expo-router';
import {Image,Pressable,Text,TextInput,View} from 'react-native';
import {AppSurface,palette} from '../components/AppSurface';
import {useAuth} from '../lib/auth';
import {supabase} from '../lib/supabase';
import {useLocale} from '../lib/locale';

export default function Profile(){
  const {session}=useAuth();
  const {locale}=useLocale();
  const ar=locale==='ar';
  const [photo,setPhoto]=useState(String(session?.user.user_metadata.avatar_url ?? ''));
  const [name,setName]=useState(String(session?.user.user_metadata.display_name ?? ''));
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  if(!session) return <Redirect href="/sign-in"/>;
  async function save(){
    if(!supabase || busy) return;
    if(!name.trim() || (photo.trim() && !/^https:\/\//i.test(photo.trim()))){setMessage(ar?'أدخل الاسم ورابط صورة صالحًا':'Enter a name and valid photo URL');return;}
    setBusy(true);
    try {
      const {error}=await supabase.auth.updateUser({data:{display_name:name.trim(),avatar_url:photo.trim()}});
      if(error) throw error;
      router.replace('/');
    } catch {setMessage(ar?'تعذر حفظ التغييرات':'Could not save changes');}
    finally {setBusy(false);}
  }
  return <AppSurface><View style={{padding:24,gap:18}}>
    <Text style={{color:palette.forest,fontWeight:'900',fontSize:28}}>{ar?'الملف الشخصي':'Profile'}</Text>
    {photo.startsWith('https://') && <Image source={{uri:photo}} style={{width:80,height:80,borderRadius:40}}/>}
    <Text>{ar?'الاسم':'Name'}</Text><TextInput value={name} onChangeText={setName} maxLength={80} style={{padding:15,backgroundColor:'white',borderRadius:15}}/>
    <Text>{ar?'رابط الصورة الشخصية':'Profile photo URL'}</Text><TextInput value={photo} onChangeText={setPhoto} autoCapitalize="none" placeholder="https://" style={{padding:15,backgroundColor:'white',borderRadius:15}}/>
    <Pressable disabled={busy} onPress={()=>void save()} style={{backgroundColor:palette.forest,padding:15,borderRadius:15}}><Text style={{color:'white',textAlign:'center'}}>{ar?'حفظ':'Save'}</Text></Pressable>
    <Text accessibilityRole="alert">{message}</Text>
  </View></AppSurface>;
}
