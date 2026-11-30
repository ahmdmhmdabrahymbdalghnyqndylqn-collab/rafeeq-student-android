import * as Picker from 'expo-image-picker';
import {useAvatar} from '../lib/avatar';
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
  const savedPhoto=useAvatar();
  const [photo,setPhoto]=useState<Picker.ImagePickerAsset>();
  const [name,setName]=useState(String(session?.user.user_metadata.display_name ?? ''));
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  if(!session) return <Redirect href="/sign-in"/>;
  async function save(){
    if(!supabase || busy) return;
    if(name.trim().length<2){setMessage(ar?'أدخل اسمًا من حرفين على الأقل':'Enter at least two characters');return;}
    setBusy(true);
    try {
      if(photo?.base64 && session) {
        const bytes=Uint8Array.from(atob(photo.base64),char=>char.charCodeAt(0));
        const result=await supabase.storage.from('rafeeq-avatars').upload(session.user.id+'.jpg',bytes.buffer,{contentType:'image/jpeg',upsert:true});
        if(result.error) throw result.error;
      }
      const {error}=await supabase.auth.updateUser({data:{display_name:name.trim(),...(photo ? {avatar_revision:Date.now()} : {})}});
      if(error) throw error;
      router.replace('/');
    } catch {setMessage(ar?'تعذر حفظ التغييرات':'Could not save changes');}
    finally {setBusy(false);}
  }
  return <AppSurface><View style={{padding:24,gap:18}}>
    <Text style={{color:palette.forest,fontWeight:'900',fontSize:28}}>{ar?'الملف الشخصي':'Profile'}</Text>
    {(photo || savedPhoto) && <Image source={{uri:photo?.uri ?? savedPhoto}} style={{width:80,height:80,borderRadius:40}}/>}
    <Text>{ar?'الاسم':'Name'}</Text><TextInput value={name} onChangeText={setName} maxLength={80} style={{padding:15,backgroundColor:'white',borderRadius:15}}/>
    <Pressable onPress={async()=>{try{const result=await Picker.launchImageLibraryAsync({mediaTypes:['images'],allowsEditing:true,aspect:[1,1],quality:0.45,base64:true});if(!result.canceled){const asset=result.assets[0];if(asset?.base64 && asset.base64.length < 6900000)setPhoto(asset);else setMessage(ar?'اختر صورة أصغر':'Choose a smaller photo');}}catch{setMessage(ar?'تعذر فتح الصور':'Could not open photos');}}}><Text>{ar?'اختيار صورة من الهاتف':'Choose a photo'}</Text></Pressable>
    <Pressable disabled={busy} onPress={()=>void save()} style={{backgroundColor:palette.forest,padding:15,borderRadius:15}}><Text style={{color:'white',textAlign:'center'}}>{ar?'حفظ':'Save'}</Text></Pressable>
    <Text accessibilityRole="alert">{message}</Text>
  </View></AppSurface>;
}
