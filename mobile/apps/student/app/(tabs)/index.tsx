import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  DeviceEventEmitter,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Notifications from 'expo-notifications';
import { GlassPanel, GlassPressable, sapphire, AppSurface } from '../../components/AppSurface';
import { artwork,ProgressRing,Stats } from '../../components/Premium';
import { useLocale } from '../../lib/locale';
import { useAvatar } from '../../lib/avatar';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../lib/supabase';
import { loadStudyTasks, type StudyTask } from '../../lib/study-plan';

const pages = [
  {
    path: '/teacher',
    ar: 'المعلّم الخاص',
    en: 'Private teacher',
    icon: require('../../assets/material/nav-teacher.png'),
  },
  {
    path: '/competition',
    ar: 'المنافسة',
    en: 'Competition',
    icon: require('../../assets/material/nav-competition.png'),
  },
  { path: '/planner', ar: 'مهامي', en: 'My tasks', icon: require('../../assets/material/nav-planner.png') },
  {
    path: '/library',
    ar: 'المكتبة',
    en: 'Library',
    icon: require('../../assets/material/nav-library.png'),
  },
] as const;
export default function HomeScreen() {
  const { locale } = useLocale(),
    ar = locale === 'ar';
  const avatar = useAvatar();
  const {session}=useAuth();
  const studentName=String(session?.user.user_metadata.display_name||'');
  const [menu, setMenu] = useState(false),
    [tasks, setTasks] = useState<StudyTask[]>([]),
    [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let mounted = true;
    const refresh = () => {
      void loadStudyTasks()
        .then((items) => {
          if (mounted) {
            setTasks(items);
            setFailed(false);
          }
        })
        .catch(() => {
          if (mounted) setFailed(true);
        });
    };
    refresh();
    const sub = DeviceEventEmitter.addListener('rafeeq.tasks.changed', refresh);
    const tick = setInterval(() => setNow(new Date()), 30000);
    return () => {
      mounted = false;
      sub.remove();
      clearInterval(tick);
    };
  }, []);
  const done = tasks.filter((t) => t.completed);
  const percent = tasks.length ? Math.round((done.length * 100) / tasks.length) : 0;
  const seconds = tasks.reduce(
    (n, t) =>
      n +
      (t.studiedSeconds ?? 0) +
      (t.timerStarted ? Math.max(0, (now.getTime() - Date.parse(t.timerStarted)) / 1000) : 0),
    0,
  );
  const days = new Set(done.map((t) => new Date(t.endsAt).toDateString()));
  const day = new Date(now);
  if (!days.has(day.toDateString())) day.setDate(day.getDate() - 1);
  let streak = 0;
  while (days.has(day.toDateString())) {
    streak++;
    day.setDate(day.getDate() - 1);
  }
  const today = tasks.filter((t) => new Date(t.startsAt).toDateString() === now.toDateString());
  const links = [
    { path: '/(tabs)', ar: 'الرئيسية', en: 'Home' },
    ...pages,
    { path: '/profile', ar: 'الملف الشخصي', en: 'Profile' },
    { path: '/preferences', ar: 'الإعدادات', en: 'Settings' },
  ] as const;
  return <AppSurface tabbed home><ScrollView contentContainerStyle={s.page} showsVerticalScrollIndicator={false}>
    <View style={s.header}><Pressable accessibilityRole="button" accessibilityLabel={ar?'الإشعارات':'Notifications'} onPress={()=>router.push('/preferences')} style={s.smallButton}><Image source={artwork.bell} style={{width:24,height:24,resizeMode:'contain'}}/></Pressable><View style={s.brand}><Image source={artwork.logo} style={s.logo}/><Text style={s.wordmark}>{ar?'رفيق':'Rafeeq'}</Text>{ar&&<Text style={s.english}>Rafeeq</Text>}</View><Pressable accessibilityRole="button" accessibilityLabel={ar?'الملف الشخصي':'Profile'} onPress={()=>router.push('/profile')} style={s.avatar}>{avatar?<Image source={{uri:avatar}} style={s.avatarImage}/>:<Text style={s.initial}>{studentName.slice(0,1)||'؟'}</Text>}</Pressable><Pressable accessibilityRole="button" accessibilityLabel={ar?'القائمة الجانبية':'Side menu'} onPress={()=>setMenu(true)} style={s.menu}><Text style={s.menuText}>⋮</Text></Pressable></View>
    <View style={s.greeting}><View style={s.greetCopy}><Text style={s.greetTitle}>{ar?'مرحبًا، ':'Welcome, '}{studentName.split(' ')[0]||(ar?'رفيق':'student')}</Text><Text style={s.greetSub}>{ar?'استمر في رحلتك نحو التميز':'Keep moving toward excellence'}</Text></View></View>
    <View style={s.progress}><View style={s.ringWrap}><ProgressRing percent={percent}/><Text style={s.ringLabel}>{ar?'مستوى الإنجاز':'Progress'}</Text></View><Stats done={done.length} minutes={Math.round(seconds/60)} streak={streak} ar={ar}/></View>
    <GlassPressable accessibilityRole="button" accessibilityLabel={ar?'فتح جدولي':'Open my schedule'} onPress={()=>router.navigate('/planner')} style={s.schedule}><View style={s.scheduleHead}><Text style={s.heading}>{ar?'جدولي اليوم':'Today’s schedule'}</Text><Text style={s.link}>{ar?'عرض الكل ‹':'View all ›'}</Text></View>{today.length?<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.timeline}>{today.map(t=><View key={t.id} style={s.stop}><View style={s.line}/><View style={s.dot}><Text style={s.dotText}>{t.completed?'✓':'•'}</Text></View><Text numberOfLines={1} style={s.stopSubject}>{t.subject}</Text><Text style={s.stopTime}>{new Date(t.startsAt).toLocaleTimeString(locale,{hour:'2-digit',minute:'2-digit'})}</Text></View>)}</ScrollView>:<Text style={s.empty}>{failed?(ar?'افتح جدولك لإعادة المحاولة':'Open schedule to retry'):(ar?'أضف أول موعد دراسي لهذا اليوم ‹':'Add a study session today ›')}</Text>}</GlassPressable>
    <Text style={s.sectionHeading}>{ar?'خدمات الدراسة':'Study tools'}</Text><View style={s.grid}>{pages.map(item=><GlassPressable key={item.path} accessibilityRole="button" accessibilityLabel={ar?item.ar:item.en} onPress={()=>router.navigate(item.path)} style={s.tile}><View style={s.tileArt}><Image source={item.icon} style={s.tileImage}/></View><View style={s.tileCopy}><Text style={s.tileTitle}>{ar?item.ar:item.en}</Text></View></GlassPressable>)}{([{label:ar?'جدولي':'Schedule',path:'/planner',icon:artwork.planner},{label:ar?'إحصائياتي':'Statistics',path:'/profile',icon:artwork.tasks}] as const).map(item=><GlassPressable key={item.label} accessibilityRole="button" onPress={()=>router.navigate(item.path)} style={s.tile}><Image source={item.icon} style={s.tileImage}/><Text style={s.tileTitle}>{item.label}</Text></GlassPressable>)}</View>
  </ScrollView><Modal transparent visible={menu} animationType="fade" onRequestClose={()=>setMenu(false)}><View style={s.overlay}><Pressable style={StyleSheet.absoluteFill} accessibilityLabel="إغلاق" onPress={()=>setMenu(false)}/><GlassPanel style={s.drawer}>{links.map(item=><Pressable key={item.path} style={s.entry} onPress={()=>{setMenu(false);router.navigate(item.path)}}><Text style={s.tileTitle}>{ar?item.ar:item.en}</Text></Pressable>)}<Pressable style={s.entry} onPress={async()=>{if(!supabase)return;const {error}=await supabase.auth.signOut();if(!error){await Notifications.cancelAllScheduledNotificationsAsync();setMenu(false);router.replace('/sign-in')}}}><Text>{ar?'تسجيل الخروج':'Sign out'}</Text></Pressable></GlassPanel></View></Modal></AppSurface>;
}
const s=StyleSheet.create({page:{flexGrow:1,padding:10,paddingBottom:10,gap:12},header:{flexDirection:'row',direction:'ltr',alignItems:'center',justifyContent:'space-between',height:77,gap:8},smallButton:{width:40,height:40,backgroundColor:'#F2F2F4',borderColor:'white',borderWidth:1,borderRadius:12,alignItems:'center',justifyContent:'center'},bell:{color:'#0C1735',fontSize:25},brand:{flex:1,alignItems:'center',justifyContent:'center',paddingLeft:27},logo:{width:74,height:48,resizeMode:'contain'},wordmark:{color:'#171A20',fontWeight:'900',fontSize:26,lineHeight:28,textShadowColor:'#FFFFFF',textShadowRadius:0},english:{color:'#7C5219',fontSize:11,fontWeight:'900',letterSpacing:2},avatar:{width:45,height:45,borderRadius:23,...sapphire,overflow:'hidden',justifyContent:'center',alignItems:'center'},avatarImage:{width:'100%',height:'100%'},initial:{color:'white',fontSize:19,fontWeight:'900'},greeting:{flexDirection:'row',direction:'ltr',alignItems:'center',justifyContent:'space-between',height:54,gap:7},greetCopy:{flex:1,alignItems:'center'},greetTitle:{fontSize:20,color:'#171A20',fontWeight:'900',textAlign:'center'},greetSub:{color:'#535B67',fontSize:11,textAlign:'center',marginTop:3},books:{width:113,height:83,resizeMode:'contain'},menu:{width:27,height:40,borderRadius:12,backgroundColor:'#FFFFFFBB',alignItems:'center',justifyContent:'center'},menuText:{color:'#171A20',fontWeight:'900',fontSize:26},progress:{flexDirection:'row',direction:'ltr',alignItems:'center',gap:7},ringWrap:{alignItems:'center'},ringLabel:{fontSize:10,color:'#171A20',fontWeight:'700',marginTop:3},schedule:{borderRadius:20,padding:11,gap:9},scheduleHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},heading:{color:'#0C1735',fontSize:16,fontWeight:'900'},link:{color:'#20559C',fontWeight:'700',fontSize:11},empty:{textAlign:'center',color:'#345079',fontSize:12,paddingVertical:11},timeline:{flexGrow:1,flexDirection:'row',direction:'ltr',justifyContent:'space-around'},stop:{alignItems:'center',minWidth:68,gap:3},line:{position:'absolute',height:2,backgroundColor:'#20559C',left:0,right:0,top:7},dot:{width:16,height:16,borderRadius:8,...sapphire,alignItems:'center',justifyContent:'center'},dotText:{color:'white',fontWeight:'900',fontSize:10},stopSubject:{color:'#0C1735',fontWeight:'800',fontSize:11,maxWidth:85},stopTime:{color:'#485B78',fontSize:10},sectionHeading:{fontSize:15,fontWeight:'800',color:'#171A20',marginTop:2},grid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:9},tile:{width:'31.8%',minHeight:92,borderRadius:15,padding:9,alignItems:'center',justifyContent:'center',gap:4},tileArt:{width:58,height:48,alignItems:'center',justifyContent:'center'},tileImage:{width:37,height:37,resizeMode:'contain',tintColor:'#171A20'},tileCopy:{alignItems:'center',gap:3},tileTitle:{color:'#171A20',fontWeight:'800',fontSize:13,textAlign:'center'},tileDescription:{color:'#535B67',fontSize:11},tileArrow:{fontSize:25,color:'#20559C',paddingHorizontal:4},overlay:{flex:1,backgroundColor:'#10295066',alignItems:'flex-end',direction:'ltr'},drawer:{height:'100%',width:'73%',maxWidth:320,padding:21,paddingTop:48},entry:{paddingVertical:14,borderBottomColor:'#B7CBE9',borderBottomWidth:1,alignItems:'flex-end'}});
