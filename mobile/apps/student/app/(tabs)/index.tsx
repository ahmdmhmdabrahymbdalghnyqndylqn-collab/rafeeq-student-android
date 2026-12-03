import {Text} from '../../components/Typography';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {DeviceEventEmitter, Image, Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions} from 'react-native';
import * as Notifications from 'expo-notifications';
import { GlassPanel, GlassPressable, sapphire, AppSurface } from '../../components/AppSurface';
import {AquaHeader} from '../../components/AquaHeader';
import { artwork,ProgressRing,Stats } from '../../components/Premium';
import { useAppearance,nightStyles } from '../../lib/appearance';
import {clearCompetitionPush} from '../../lib/competition-push';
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
    icon: artwork.teacher,
  },
  {
    path: '/competition',
    ar: 'المنافسة',
    en: 'Competition',
    icon: artwork.competition,
  },
  { path: '/planner', ar: 'مهامي', en: 'My tasks', icon: artwork.tasks },
  {
    path: '/library',
    ar: 'المكتبة',
    en: 'Library',
    icon: artwork.library,
  },
] as const;
export default function HomeScreen() {
  const { locale } = useLocale(),
    ar = locale === 'ar';
  const {dark,toggle}=useAppearance();
  const {width,height}=useWindowDimensions();
  const scale=Math.max(.64,Math.min(1,width/390,height/760));
  const s=dark?nightStyles(baseStyles):baseStyles;
  const headerButton={width:Math.max(28,Math.round(34*scale)),height:Math.max(28,Math.round(34*scale)),borderRadius:12*scale};
  const narrow=width<300;
  const room=Math.max(0,Math.min(1,(height-760)/160));
  // Fill taller phones without hiding services on short screens.
  const breathingRoom=width<320?0:Math.max(0,Math.min(1,(height-640)/100));
  const pageGap=(narrow?3:6+room)*scale;
  const tileHeight=narrow?50:Math.max(58,Math.round((73+5*room)*scale)),tileArtHeight=narrow?24:Math.max(34,Math.round((45+5*room)*scale));
  const compact=width<320||height<640;
  const heroHeight=narrow?56:Math.min(158,Math.max(56,Math.round((compact?80:110+8*room)*scale)));
  const homeGlass=dark?{backgroundColor:'#383736',borderColor:'#625D54',borderTopColor:'#827766',borderBottomColor:'#4B4740',shadowColor:'#E1C58D',shadowOpacity:.10,shadowRadius:8,elevation:2}:{backgroundColor:'#FFFFFF',borderColor:'#EAE6DF',borderTopColor:'#F6F3ED',borderBottomColor:'#DCD6CB',shadowColor:'#605341',shadowOpacity:.08,shadowRadius:10,elevation:2};
  const scheduleGlass=dark?{...homeGlass,backgroundColor:'#383736',borderTopColor:'#827766',shadowOpacity:.10}:homeGlass;
  const controls=dark?{backgroundColor:'#343434',borderColor:'#696969'}:{backgroundColor:'#292929',borderColor:'#A38B59'};const headInk='#FFFFFF';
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
  return <AppSurface tabbed home><ScrollView contentContainerStyle={[s.page,{padding:12*scale,paddingBottom:6*scale,gap:pageGap,backgroundColor:dark?'#242424':'#FFFFFF'}]} showsVerticalScrollIndicator={false}>
    <AquaHeader home><Pressable hitSlop={6} accessibilityRole="button" accessibilityLabel={ar?'الإشعارات':'Notifications'} onPress={()=>router.push('/preferences')} style={[baseStyles.smallButton,controls,headerButton]}><Image source={artwork.bell} style={{width:20*scale,height:20*scale,resizeMode:'contain',tintColor:headInk}}/></Pressable><Pressable hitSlop={6} accessibilityRole="button" testID="home-theme-toggle" accessibilityLabel={ar?(dark?'الوضع النهاري':'الوضع الليلي'):(dark?'Light mode':'Dark mode')} accessibilityState={{selected:dark}} onPress={toggle} style={[baseStyles.smallButton,controls,headerButton]}><Text style={[baseStyles.menuText,{color:headInk,fontSize:21*scale}]}>{dark?'☀︎':'☾︎'}</Text></Pressable><View style={baseStyles.brand}><Image source={artwork.logo} style={[baseStyles.logo,{width:83*scale,height:49*scale}]}/><Text style={[baseStyles.brandArabic,{color:headInk,fontSize:17*scale,lineHeight:19*scale}]}>رفيق</Text><Text style={[baseStyles.brandEnglish,{color:headInk,fontSize:8*scale,lineHeight:10*scale}]}>Rafeeq</Text></View><Pressable accessibilityRole="button" accessibilityLabel={ar?'الملف الشخصي':'Profile'} onPress={()=>router.push('/profile')} style={[baseStyles.avatar,controls,headerButton,{borderRadius:12*scale}]}>{avatar?<Image source={{uri:avatar}} style={s.avatarImage}/>:<Text style={[s.initial,{color:headInk,fontSize:17*scale}]}>{studentName.slice(0,1)||'؟'}</Text>}</Pressable><Pressable accessibilityRole="button" accessibilityLabel={ar?'القائمة الجانبية':'Side menu'} onPress={()=>setMenu(true)} style={[baseStyles.menu,controls,headerButton]}><Text style={[baseStyles.menuText,{color:headInk,fontSize:22*scale}]}>⋮</Text></Pressable></AquaHeader>
    <View style={[s.greeting,{minHeight:36*scale,flexDirection:'row-reverse',gap:5*scale,backgroundColor:dark?'#3A3731':'#181818',borderRadius:24,borderWidth:1,borderColor:'#B59B65',padding:9*scale}]}><View pointerEvents="none" style={[StyleSheet.absoluteFill,{borderRadius:24,borderTopWidth:1,borderTopColor:'#E7CE97',opacity:.65}]}/><View style={s.greetCopy}><Text style={[s.greetTitle,{color:'#FFFFFF',fontSize:Math.max(17,23*scale),lineHeight:Math.max(23,28*scale),includeFontPadding:false}]}>{ar?'تعلّم بذكاء\nوتفوّق بثقة':'Learn smart\nExcel with confidence'}</Text><Text style={[s.greetSub,{color:'#F0DDB8',fontSize:Math.max(11,13*scale),lineHeight:Math.max(16,18*scale),marginTop:3,includeFontPadding:false}]}>{ar?'مرحبًا، ':'Welcome, '}{studentName.split(' ')[0]||(ar?'رفيق':'student')}</Text></View>
    <View style={[baseStyles.heroFrame,{width:compact?'38%':'48%',height:heroHeight}]}>
      <Image source={artwork.books} accessible={false} blurRadius={dark?18:12} style={[StyleSheet.absoluteFill,{width:'100%',height:'100%',resizeMode:'contain',tintColor:'#E7C779',opacity:dark?.24:.12}]} />
      <Image source={artwork.books} accessible={false} style={[s.books,{width:'100%',height:heroHeight}]} testID="hero-artwork"/>
    </View></View>
    <View style={{flexDirection:'row',alignItems:'center',gap:7*scale,marginTop:1*scale}}><View style={{width:3,height:16*scale,borderRadius:3,backgroundColor:dark?'#E2C88D':'#9D7B40'}}/><Text style={[s.sectionHeading,{fontSize:Math.max(14,17*scale),lineHeight:Math.max(19,22*scale),includeFontPadding:false,marginTop:0}]}>{ar?'خدمات الدراسة':'Study tools'}</Text><View style={{flex:1,height:StyleSheet.hairlineWidth,backgroundColor:dark?'#696052':'#E5DFD2'}}/></View><View style={[s.grid,{rowGap:(narrow?4:6+2*breathingRoom)*scale}]}>{pages.map(item=><GlassPressable key={item.path} testID={'home-service-'+item.path.slice(1)} accessibilityRole="button" accessibilityLabel={ar?item.ar:item.en} onPress={()=>router.navigate(item.path)} style={[s.tile,homeGlass,{minHeight:tileHeight,padding:(narrow?3:7)*scale,gap:(narrow?2:5)*scale,flexDirection:narrow?'column':'row',justifyContent:'center'}]}><View style={[s.tileArt,{width:narrow?'100%':'37%',height:tileArtHeight}]}><Image source={item.icon} style={[s.tileImage,{width:'100%',height:tileArtHeight}]}/></View><View style={[s.tileCopy,!narrow&&{flex:1,width:undefined,minWidth:0,alignItems:'center'}]}><Text numberOfLines={2} style={[s.tileTitle,{fontSize:Math.max(11,12*scale),lineHeight:Math.max(15,16*scale),includeFontPadding:false}]}>{ar?item.ar:item.en}</Text>{!narrow&&<Text numberOfLines={1} style={{fontSize:Math.max(9,10*scale),color:dark?'#E8E4DB':'#5E5E5E'}}>{item.path==='/teacher'?(ar?'شرح وأسئلة واختبارات':'Lessons and quizzes'):item.path==='/competition'?(ar?'تحدّ زملاءك':'Challenge peers'):item.path==='/library'?(ar?'كتبك الدراسية':'Study books'):(ar?'نظّم وقتك':'Plan your time')}</Text>}</View></GlassPressable>)}</View>
    <View style={[s.progress,{gap:8*scale}]}><View style={s.ringWrap}><ProgressRing percent={percent} scale={scale*(.83+.07*breathingRoom)} home/><Text style={[s.ringLabel,{fontSize:Math.max(10,11*scale),lineHeight:Math.max(14,15*scale),includeFontPadding:false}]}>{ar?'مستوى الإنجاز':'Progress'}</Text></View><Stats done={done.length} minutes={Math.round(seconds/60)} streak={streak} ar={ar} scale={scale*.93} home style={homeGlass}/></View>
    <GlassPressable accessibilityRole="button" accessibilityLabel={ar?'فتح جدولي':'Open my schedule'} onPress={()=>router.navigate('/planner')} style={[s.schedule,scheduleGlass,{padding:(narrow?5:8)*scale,gap:(narrow?2:4)*scale}]}><View style={s.scheduleHead}><View style={s.scheduleTitle}><Image source={artwork.planner} style={[s.scheduleIcon,{width:22*scale,height:22*scale}]}/><Text style={[s.heading,{fontSize:Math.max(12,15*scale),lineHeight:Math.max(16,19*scale),includeFontPadding:false}]}>{ar?'جدولي اليوم':'Today’s schedule'}</Text></View><Text style={[s.link,{fontSize:Math.max(11,12*scale),lineHeight:Math.max(15,16*scale),includeFontPadding:false}]}>{ar?'عرض الكل ‹':'View all ›'}</Text></View>{today.length?<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.timeline}>{today.map(t=><View key={t.id} style={s.stop}><View style={s.line}/><View style={s.dot}><Text style={s.dotText}>{t.completed?'✓':'•'}</Text></View><Text numberOfLines={1} style={s.stopSubject}>{t.subject}</Text><Text style={s.stopTime}>{new Date(t.startsAt).toLocaleTimeString(locale,{hour:'2-digit',minute:'2-digit'})}</Text></View>)}</ScrollView>:<View style={[s.emptyRow,{backgroundColor:'transparent',minHeight:(narrow?20:36+6*room+6*breathingRoom)*scale}]}><Image source={artwork.planner} accessible={false} style={[s.scheduleArt,{width:(narrow?27:69)*scale,height:(narrow?20:36+6*room+6*breathingRoom)*scale}]}/><Text style={[s.empty,{fontSize:Math.max(11,12*scale),paddingVertical:2*scale,color:dark?'#DDDDDD':'#454F54'}]}>{failed?(ar?'افتح جدولك لإعادة المحاولة':'Open schedule to retry'):(ar?'أضف أول موعد دراسي لهذا اليوم ‹':'Add your first study session today ›')}</Text></View>}</GlassPressable>
<View style={[s.grid,{rowGap:4*scale}]}>{([{label:ar?'جدولي':'Schedule',path:'/planner',icon:artwork.planner},{label:ar?'إحصائياتي':'Statistics',path:'/profile',icon:artwork.stats}] as const).map(item=><GlassPressable key={item.label} testID={'home-service-'+(item.path==='/profile'?'statistics':'schedule')} accessibilityLabel={item.label} accessibilityRole="button" onPress={()=>router.navigate(item.path)} style={[s.tile,homeGlass,{minHeight:34*scale,padding:4*scale,gap:5*scale,flexDirection:'row'}]}><Image source={item.icon} style={[s.tileImage,{width:23*scale,height:23*scale}]}/><Text numberOfLines={2} style={[s.tileTitle,{fontSize:Math.max(11,12*scale),lineHeight:Math.max(15,16*scale),includeFontPadding:false}]}>{item.label}</Text></GlassPressable>)}</View>
  </ScrollView><Modal transparent visible={menu} animationType="fade" onRequestClose={()=>setMenu(false)}><View style={s.overlay}><Pressable style={StyleSheet.absoluteFill} accessibilityLabel="إغلاق" onPress={()=>setMenu(false)}/><GlassPanel style={s.drawer}>{links.map(item=><Pressable key={item.path} style={s.entry} onPress={()=>{setMenu(false);router.navigate(item.path)}}><Text numberOfLines={2} style={[s.tileTitle,{fontSize:Math.max(11,12*scale),lineHeight:Math.max(15,16*scale),includeFontPadding:false}]}>{ar?item.ar:item.en}</Text></Pressable>)}<Pressable style={s.entry} onPress={toggle}><Text numberOfLines={2} style={[s.tileTitle,{fontSize:Math.max(11,12*scale),lineHeight:Math.max(15,16*scale),includeFontPadding:false}]}>{ar?(dark?'الوضع النهاري':'الوضع الليلي'):(dark?'Light mode':'Dark mode')}</Text></Pressable><Pressable style={s.entry} onPress={async()=>{if(!supabase)return;const {error}=await (async()=>{await clearCompetitionPush().catch(()=>undefined);return supabase!.auth.signOut();})();if(!error){await Notifications.cancelAllScheduledNotificationsAsync();setMenu(false);router.replace('/sign-in')}}}><Text numberOfLines={2} style={[s.tileTitle,{fontSize:Math.max(11,12*scale),lineHeight:Math.max(15,16*scale),includeFontPadding:false}]}>{ar?'تسجيل الخروج':'Sign out'}</Text></Pressable></GlassPanel></View></Modal></AppSurface>;
}
const baseStyles=StyleSheet.create({page:{flexGrow:1,padding:12,paddingBottom:12,gap:7,backgroundColor:'#FFFFFF'},smallButton:{width:36,height:40,backgroundColor:'#242424',borderColor:'#4A4A4A',borderWidth:1,borderRadius:12,alignItems:'center',justifyContent:'center'},bell:{color:'#0C1735',fontSize:25},brand:{flex:1,alignItems:'center',justifyContent:'center',paddingLeft:0},logo:{width:76,height:55,resizeMode:'contain'},brandArabic:{fontSize:17,lineHeight:20,fontWeight:'900'},brandEnglish:{fontSize:8,lineHeight:10,fontWeight:'700',letterSpacing:1.4},wordmark:{color:'#171A20',fontWeight:'900',fontSize:24,lineHeight:26,textShadowColor:'#FFFFFF',textShadowRadius:0},english:{color:'#474747',fontSize:11,fontWeight:'900',letterSpacing:2},avatar:{width:47,height:47,borderRadius:23,...sapphire,borderColor:'#D6B568',borderWidth:1,overflow:'hidden',justifyContent:'center',alignItems:'center'},avatarImage:{width:'100%',height:'100%'},initial:{color:'white',fontSize:19,fontWeight:'900'},greeting:{flexDirection:'row',direction:'ltr',alignItems:'center',justifyContent:'space-between',minHeight:38,gap:4},greetCopy:{flexGrow:1,flexShrink:1,alignItems:'center',minWidth:0},greetTitle:{fontSize:23,color:'#121212',fontWeight:'600',textAlign:'center'},greetSub:{color:'#53636C',fontSize:12,textAlign:'center',marginTop:3},heroFrame:{alignSelf:'center',position:'relative',justifyContent:'center',alignItems:'center',flexShrink:0},books:{width:'90%',height:158,resizeMode:'contain',alignSelf:'center'},menu:{width:32,height:40,borderRadius:12,backgroundColor:'#242424',borderWidth:1,borderColor:'#4A4A4A',alignItems:'center',justifyContent:'center'},menuText:{color:'#E8FFFF',fontWeight:'900',fontSize:26},progress:{flexDirection:'row',direction:'ltr',alignItems:'center',gap:7},ringWrap:{alignItems:'center'},ringLabel:{fontSize:10,color:'#171A20',fontWeight:'700',marginTop:3},schedule:{borderRadius:20,padding:10,gap:4},scheduleHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},scheduleTitle:{flexDirection:'row',alignItems:'center',gap:6},scheduleIcon:{width:32,height:32,resizeMode:'contain'},scheduleArt:{width:62,height:46,resizeMode:'contain'},emptyRow:{flexDirection:'row',alignItems:'center',gap:6,backgroundColor:'#FFFFFF',borderRadius:12},heading:{color:'#121212',fontSize:16,fontWeight:'900'},link:{color:'#80612A',fontWeight:'700',fontSize:11},empty:{flex:1,textAlign:'center',color:'#454545',fontSize:12,paddingVertical:6},timeline:{flexGrow:1,flexDirection:'row',direction:'ltr',justifyContent:'space-around'},stop:{alignItems:'center',minWidth:68,gap:3},line:{position:'absolute',height:2,backgroundColor:'#C4A365',left:0,right:0,top:7},dot:{width:16,height:16,borderRadius:8,...sapphire,alignItems:'center',justifyContent:'center'},dotText:{color:'white',fontWeight:'900',fontSize:10},stopSubject:{color:'#0C1735',fontWeight:'800',fontSize:11,maxWidth:85},stopTime:{color:'#485B78',fontSize:10},sectionHeading:{fontSize:15,fontWeight:'800',color:'#121212',marginTop:3},grid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:9},tile:{width:'48.8%',minHeight:96,borderRadius:20,padding:5,alignItems:'center',justifyContent:'center',gap:4},tileArt:{width:83,height:64,alignItems:'center',justifyContent:'center'},tileImage:{width:83,height:64,resizeMode:'contain'},tileCopy:{width:'100%',alignItems:'center',gap:2},tileTitle:{color:'#171A20',fontWeight:'700',fontSize:12,textAlign:'center'},tileDescription:{color:'#535B67',fontSize:11},tileArrow:{fontSize:25,color:'#20559C',paddingHorizontal:4},overlay:{flex:1,backgroundColor:'#10295066',alignItems:'flex-end',direction:'ltr'},drawer:{height:'100%',width:'73%',maxWidth:320,padding:21,paddingTop:48},entry:{paddingVertical:14,borderBottomColor:'#B7CBE9',borderBottomWidth:1,alignItems:'flex-end'}});
