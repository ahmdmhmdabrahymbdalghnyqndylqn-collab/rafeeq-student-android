import {Text, TextInput} from '../components/Typography';
import {useAppearance,nightStyles} from '../lib/appearance';
import {clearCompetitionPush} from '../lib/competition-push';
import * as Picker from 'expo-image-picker';
import {useAvatar} from '../lib/avatar';
import {useEffect,useState} from 'react';
import * as Notifications from 'expo-notifications';
import {artwork,TitleBar,Stats,JewelButton} from '../components/Premium';
import {loadStudyTasks,type StudyTask} from '../lib/study-plan';
import {router,Redirect} from 'expo-router';
import {Image, Modal, Pressable, ScrollView, StyleSheet, View} from 'react-native';
import {AppSurface,GlassPanel,GlassPressable,Material,palette,pearlGlass,sapphire} from '../components/AppSurface';
import {useAuth} from '../lib/auth';
import {supabase} from '../lib/supabase';
import {useLocale} from '../lib/locale';

export default function Profile(){
  const {dark}=useAppearance();
  const s=dark?nightStyles(baseAppearanceStyles):baseAppearanceStyles;
  const {session}=useAuth();
  const {locale}=useLocale();
  const ar=locale==='ar';
  const savedPhoto=useAvatar();
  const [photo,setPhoto]=useState<Picker.ImagePickerAsset>();
  const [name,setName]=useState(String(session?.user.user_metadata.display_name ?? ''));
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const [country,setCountry]=useState('');
  const [tasks,setTasks]=useState<StudyTask[]>([]);
  const [edit,setEdit]=useState(false);
  useEffect(()=>{let active=true;void loadStudyTasks().then(rows=>{if(active)setTasks(rows)}).catch(()=>undefined);return()=>{active=false}},[]);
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
      setEdit(false);setPhoto(undefined);setMessage('');
    } catch {setMessage(ar?'تعذر حفظ التغييرات':'Could not save changes');}
    finally {setBusy(false);}
  }
  const completed=tasks.filter(task=>task.completed);const percent=Math.round(completed.length/Math.max(tasks.length,1)*100);const minutes=Math.round(tasks.reduce((sum,task)=>sum+(task.studiedSeconds??0),0)/60);
  const days=new Set(completed.map(task=>new Date(task.endsAt).toDateString()));const day=new Date();if(!days.has(day.toDateString()))day.setDate(day.getDate()-1);let streak=0;while(days.has(day.toDateString())){streak++;day.setDate(day.getDate()-1);}
  return <AppSurface><ScrollView contentContainerStyle={s.page} showsVerticalScrollIndicator={false}>
   <TitleBar title={ar?'ملفي الشخصي':'My profile'} onBack={()=>router.back()} onAction={()=>router.push('/preferences')} actionLabel="⚙︎"/>
   <View style={s.hero}><Pressable accessibilityRole="button" accessibilityLabel={ar?'تعديل الملف الشخصي':'Edit profile'} onPress={()=>setEdit(true)} style={s.avatar}>{photo||savedPhoto?<Image source={{uri:photo?.uri??savedPhoto}} style={s.avatarImage}/>:<Text style={s.initial}>{name.slice(0,1)||'؟'}</Text>}</Pressable><Text style={s.name}>{name}</Text><View style={s.country}><Material dark radius={15}/><Text style={s.countryText}>{country==='EG'?(ar?'🇪🇬 مصر':'🇪🇬 Egypt'):country==='JO'?(ar?'🇯🇴 الأردن':'🇯🇴 Jordan'):(ar?'طالب رفيق':'Rafeeq student')}</Text></View></View>
   <Stats done={completed.length} minutes={minutes} streak={streak} ar={ar}/>
   <GlassPanel style={s.progress}><View style={s.row}><Text style={s.label}>{ar?'مستوى الإنجاز':'Study progress'}</Text><Text style={s.label}>{percent}%</Text></View><View style={s.track}><View style={[s.fill,{width:percent+'%'}]}>{percent>0&&<Material dark radius={8}/>}</View></View></GlassPanel>
   {([{label:ar?'تعديل الملف الشخصي':'Edit profile',icon:artwork.logo,action:()=>setEdit(true)},{label:ar?'إنجازاتي وجدولي':'My achievements and plan',icon:artwork.competition,action:()=>router.navigate('/planner')},{label:ar?'إحصائيات الدراسة':'Study statistics',icon:artwork.tasks,action:()=>router.navigate('/(tabs)')},{label:ar?'الإعدادات':'Settings',icon:artwork.planner,action:()=>router.push('/preferences')},{label:ar?'تسجيل الخروج':'Sign out',icon:undefined,action:async()=>{if(!supabase)return;const {error}=await (async()=>{await clearCompetitionPush().catch(()=>undefined);return supabase!.auth.signOut();})();if(!error){await Notifications.cancelAllScheduledNotificationsAsync();router.replace('/sign-in')}}}]).map(item=><GlassPressable key={item.label} onPress={()=>void item.action()} accessibilityRole="button" style={s.menuItem}>{item.icon?<Image source={item.icon} style={s.menuIcon}/>:<Text style={{color:'#A03D3D',fontSize:19}}>↪︎</Text>}<Text style={s.menuText}>{item.label}</Text><Text style={s.chevron}>‹</Text></GlassPressable>)}
  </ScrollView><Modal transparent visible={edit} onRequestClose={()=>setEdit(false)} animationType="slide"><View style={s.overlay}><GlassPanel style={s.edit}><Pressable accessibilityRole="button" onPress={()=>{setEdit(false);setPhoto(undefined)}} style={{alignSelf:'flex-end'}}><Text style={{color:palette.blue,fontWeight:'900'}}>OK</Text></Pressable><Text style={s.label}>{ar?'الاسم':'Name'}</Text><TextInput value={name} onChangeText={setName} maxLength={80} style={{padding:12,...pearlGlass,borderRadius:15,color:palette.ink}}/>    <Pressable style={{...pearlGlass,borderRadius:16,padding:12,alignItems:'center'}} onPress={async()=>{try{const result=await Picker.launchImageLibraryAsync({mediaTypes:['images'],allowsEditing:true,aspect:[1,1],quality:0.45,base64:true});if(!result.canceled){const asset=result.assets[0];if(asset?.base64 && asset.base64.length < 6900000)setPhoto(asset);else setMessage(ar?'اختر صورة أصغر':'Choose a smaller photo');}}catch{setMessage(ar?'تعذر فتح الصور':'Could not open photos');}}}><Text style={{color:palette.blue,fontWeight:'800'}}>{ar?'اختيار صورة من الهاتف':'Choose a photo'}</Text></Pressable>
<JewelButton label={ar?'حفظ':'Save'} disabled={busy} onPress={()=>void save()}/><Text accessibilityRole="alert">{message}</Text></GlassPanel></View></Modal></AppSurface>;
}
const baseAppearanceStyles = StyleSheet.create({page:{padding:13,gap:10,paddingBottom:24},hero:{alignItems:'center',gap:5,paddingVertical:6},avatar:{width:98,height:98,borderRadius:49,...sapphire,borderWidth:3,borderColor:palette.champagne,alignItems:'center',justifyContent:'center',overflow:'hidden'},avatarImage:{width:'100%',height:'100%'},initial:{fontSize:35,fontWeight:'900',color:'white'},name:{color:palette.ink,fontWeight:'900',fontSize:23},country:{...sapphire,borderRadius:15,paddingHorizontal:14,paddingVertical:4},countryText:{color:'white',fontWeight:'700',fontSize:12},progress:{padding:12,borderRadius:18,gap:8},row:{flexDirection:'row',justifyContent:'space-between'},label:{color:palette.ink,fontWeight:'900',fontSize:15},track:{height:13,backgroundColor:'#EEEEEE',borderRadius:9,borderWidth:1,borderColor:'#FFFFFF',overflow:'hidden'},fill:{height:'100%',backgroundColor:'#F2DFC9',borderRadius:8},menuItem:{flexDirection:'row',alignItems:'center',borderRadius:14,paddingHorizontal:12,minHeight:42,gap:10},menuIcon:{width:27,height:27,resizeMode:'contain',borderRadius:6},menuText:{flex:1,color:palette.ink,fontWeight:'800',fontSize:14},chevron:{color:palette.blue,fontSize:23},overlay:{flex:1,justifyContent:'flex-end',backgroundColor:'#00000088',padding:12},edit:{padding:18,gap:13,borderRadius:24}});

