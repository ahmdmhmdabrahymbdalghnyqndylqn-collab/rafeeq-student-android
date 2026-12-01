import {useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {AdminSurface,adminPalette as p} from '../../components/AdminSurface';
import {useAdminAuth} from '../../lib/admin-auth';
import {supabase} from '../../lib/supabase';

export default function AdminSettings(){
 const {session}=useAdminAuth();
 const [oldPassword,setOld]=useState(''),[password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 async function change(){
  const client=supabase;const email=session?.user.email;if(!client||!email||busy)return;
  if(password.length<12||password!==confirm||password===oldPassword){setNotice('استخدم كلمة مرور جديدة من 12 حرفًا على الأقل وتأكد من تطابق التأكيد.');return;}
  setBusy(true);setNotice('');
  try{const {data,error}=await client.auth.signInWithPassword({email,password:oldPassword});if(error||data.user?.id!==session?.user.id)throw Error('verification');
   const authorized=await client.rpc('is_admin');if(authorized.error||authorized.data!==true)throw Error('authorization');
   const changed=await client.auth.updateUser({password});if(changed.error)throw changed.error;
   setOld('');setPassword('');setConfirm('');setNotice('تم تغيير كلمة المرور بنجاح.');
  }catch{setNotice('تعذر تغيير كلمة المرور. تحقق من كلمة المرور الحالية وحاول مجددًا.');}finally{setBusy(false);}
 }
 return <AdminSurface><ScrollView contentContainerStyle={s.page}><Text style={s.title}>إعدادات الإدارة</Text><View style={s.panel}><Text style={s.heading}>حساب المالك</Text><Text style={s.text}>{session?.user.email}</Text><Text style={s.text}>صلاحية الإدارة تُتحقق منها على الخادم.</Text></View><View style={s.panel}><Text style={s.heading}>تغيير كلمة المرور</Text>{([{label:'كلمة المرور الحالية',value:oldPassword,set:setOld},{label:'كلمة المرور الجديدة',value:password,set:setPassword},{label:'تأكيد كلمة المرور الجديدة',value:confirm,set:setConfirm}]).map(f=><TextInput key={f.label} accessibilityLabel={f.label} placeholder={f.label} placeholderTextColor={p.muted} value={f.value} onChangeText={f.set} secureTextEntry autoCapitalize="none" style={s.input}/>)}<Pressable accessibilityRole="button" disabled={busy} onPress={()=>void change()} style={s.button}><Text style={s.buttonText}>{busy?'جارٍ التحقق…':'حفظ كلمة المرور'}</Text></Pressable>{notice?<Text accessibilityRole="alert" style={s.text}>{notice}</Text>:null}</View></ScrollView></AdminSurface>;
}
const s=StyleSheet.create({page:{padding:20,gap:16},title:{fontSize:28,fontWeight:'900',color:p.ink,textAlign:'right'},panel:{padding:16,gap:12,borderRadius:18,borderWidth:1,borderColor:p.border,backgroundColor:p.card},heading:{fontSize:18,fontWeight:'800',color:p.ink,textAlign:'right'},text:{color:p.muted,textAlign:'right'},input:{padding:12,minHeight:48,borderWidth:1,borderColor:p.border,borderRadius:12,color:p.ink,textAlign:'right'},button:{backgroundColor:p.navy,padding:14,borderRadius:13,alignItems:'center'},buttonText:{color:'#FFFFFF',fontWeight:'800'}});
