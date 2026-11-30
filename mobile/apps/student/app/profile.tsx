import * as Picker from 'expo-image-picker';
import {useAvatar} from '../lib/avatar';
import {useEffect,useState} from 'react';
import {router,Redirect} from 'expo-router';
import {Image,Pressable,ScrollView,Text,TextInput,View} from 'react-native';
import {AppSurface,GlassPanel,Material,palette,pearlGlass,sapphire} from '../components/AppSurface';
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
  const [country,setCountry]=useState('');
  const id=session?.user.id;
  useEffect(()=>{let active=true;if(id&&supabase)void supabase.from('profiles').select('display_name,country_code').eq('id',id).maybeSingle().then(({data})=>{if(active&&data){setName(data.display_name);setCountry(data.country_code);}});return()=>{active=false;};},[id]);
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
      const saved=await supabase.from('profiles').update({display_name:name.trim()}).eq('id',session!.user.id);
      if(saved.error)throw saved.error;
      const {error}=await supabase.auth.updateUser({data:{display_name:name.trim(),...(photo ? {avatar_revision:Date.now()} : {})}});
      if(error) throw error;
      router.replace('/');
    } catch {setMessage(ar?'تعذر حفظ التغييرات':'Could not save changes');}
    finally {setBusy(false);}
  }
  return <AppSurface><ScrollView contentContainerStyle={{padding:16,gap:14}} keyboardShouldPersistTaps="handled"><View style={{...sapphire,borderRadius:25,padding:18,alignItems:'center',gap:12}}><Material dark radius={25}/><Pressable accessibilityRole="button" onPress={()=>router.back()} style={{alignSelf:'flex-end'}}><Text style={{color:palette.white}}>{ar?'رجوع':'Back'}</Text></Pressable>
    <Text style={{color:palette.white,fontWeight:'900',fontSize:25}}>{ar?'الملف الشخصي':'Profile'}</Text>
    {(photo || savedPhoto) && <Image source={{uri:photo?.uri ?? savedPhoto}} style={{width:98,height:98,borderRadius:49,borderWidth:3,borderColor:palette.champagne}}/>}
    {!(photo||savedPhoto)&&<View style={{width:98,height:98,borderRadius:49,borderWidth:2,borderColor:palette.champagne,backgroundColor:palette.blue,alignItems:'center',justifyContent:'center'}}><Text style={{color:'white',fontSize:35,fontWeight:'900'}}>{name.slice(0,1)||'؟'}</Text></View>}
    <Text style={{color:palette.white,fontWeight:'900',fontSize:22}}>{name}</Text><Text style={{color:palette.champagne,fontWeight:'700'}}>{country==='EG'?(ar?'🇪🇬 مصر':'🇪🇬 Egypt'):country==='JO'?(ar?'🇯🇴 الأردن':'🇯🇴 Jordan'):''}</Text></View><GlassPanel style={{padding:18,gap:14,borderRadius:24}}><Text style={{color:palette.ink,fontWeight:'800'}}>{ar?'الاسم':'Name'}</Text><TextInput value={name} onChangeText={setName} maxLength={80} style={{padding:15,...pearlGlass,borderRadius:15}}/>
    <Pressable style={{...pearlGlass,borderRadius:16,padding:12,alignItems:'center'}} onPress={async()=>{try{const result=await Picker.launchImageLibraryAsync({mediaTypes:['images'],allowsEditing:true,aspect:[1,1],quality:0.45,base64:true});if(!result.canceled){const asset=result.assets[0];if(asset?.base64 && asset.base64.length < 6900000)setPhoto(asset);else setMessage(ar?'اختر صورة أصغر':'Choose a smaller photo');}}catch{setMessage(ar?'تعذر فتح الصور':'Could not open photos');}}}><Text style={{color:palette.blue,fontWeight:'800'}}>{ar?'اختيار صورة من الهاتف':'Choose a photo'}</Text></Pressable>
    <Pressable disabled={busy} onPress={()=>void save()} style={{...sapphire,padding:15,borderRadius:15}}><Material dark radius={15}/><Text style={{color:'white',textAlign:'center',fontWeight:'800'}}>{ar?'حفظ':'Save'}</Text></Pressable>
    <Text accessibilityRole="alert">{message}</Text>
  </GlassPanel></ScrollView></AppSurface>;
}
