import {Weekly} from '../../components/Week';
import {TapTarget as Pressable} from '../../components/TapTarget';
import {dailyHistory,dailyProgress} from '../../lib/daily-history';
import {AchievementBar} from '../../components/Pearl';
import {rewardScore,rewardsChanged} from '../../lib/rewards';
import {PearlBot} from '../../components/PearlBot';
import { Ring } from '../../components/Achievements';
import { summarize, fetchPoints } from '../../lib/assistant';
import { Text } from '../../components/Typography';
import {router,useLocalSearchParams} from 'expo-router';
import { useEffect, useState } from 'react';
import {
  DeviceEventEmitter,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import * as Notifications from 'expo-notifications';
import { GlassPanel, GlassPressable, sapphire, AppSurface } from '../../components/AppSurface';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { artwork } from '../../components/Premium';
import { useAppearance, nightStyles } from '../../lib/appearance';
import { clearCompetitionPush } from '../../lib/competition-push';
import { useLocale } from '../../lib/locale';
import { useAvatar } from '../../lib/avatar';
import { useAuth } from '../../lib/auth';
import { supabase } from '../../lib/supabase';
import { loadStudyTasks, type StudyTask } from '../../lib/study-plan';

const pages = [
  {
    path: '/teacher',
    ar: 'معلمك',
    en: 'Your tutor',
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
  const { session } = useAuth();
  return <Dashboard key={session?.user.id} />;
}
function Dashboard() {

  const [points, setPoints] = useState<number | null>(null);
  const [details, setDetails] = useState(false);
  const {tool,nonce}=useLocalSearchParams<{tool?:string;nonce?:string}>();
  useEffect(()=>{const timer=setTimeout(()=>{if(tool==='achievements')setDetails(true)},0);return ()=>clearTimeout(timer)},[tool,nonce]);
  const { locale, french, t } = useLocale(),
    ar = locale === 'ar';
  const { dark, toggle } = useAppearance();
  const { width, height } = useWindowDimensions();
  const scale = Math.max(0.64, Math.min(1, width / 390, height / 760));
  const s = dark ? nightStyles(baseStyles) : baseStyles;
  const { top, bottom } = useSafeAreaInsets();
  const usable = height - top - bottom - 98;
  const size = Math.min(width / 390, Math.max(0.71, usable / 720), 1.18);
  const tileHeight = Math.floor(129 * size);
  const tileArtHeight = tileHeight - 42 * size;
  const homeGlass = {
    backgroundColor: dark ? '#422F224D' : '#FFF8ED4A',
    borderColor: dark ? '#E7C69AAB' : '#FFFEFA',
    borderWidth: 1.4,
  };
  const button = {
    width: 40,
    height: 40,
    borderRadius: 22,
    marginHorizontal: 1,
    borderColor: dark?'#CBA36B':'#C49964',
    borderWidth: 1,
    backgroundColor: dark?'#322319DE':'#FFF9EACC',
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  };
  const headInk = dark ? '#FBF5EE' : '#141414';
  const avatar = useAvatar();
  const { session } = useAuth();
  const studentName = String(session?.user.user_metadata?.display_name || '');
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
    const refreshPoints = () => {
      void fetchPoints()
        .then((p) => {
          if (mounted) setPoints(p?.points ?? null);
        })
        .catch(() => {});
    };
    refreshPoints();
    const pointsSub = DeviceEventEmitter.addListener('rafeeq.points.changed', refreshPoints);
    const sub = DeviceEventEmitter.addListener('rafeeq.tasks.changed', refresh);
    const tick = setInterval(() => setNow(new Date()), 30000);
    return () => {
      mounted = false;
      sub.remove();
      pointsSub.remove();
      clearInterval(tick);
    };
  }, []);
  const { today, done, minutes, percent, streak } = summarize(tasks, now);
  const [score,setScore]=useState<number|null>(null);
  const [best,setBest]=useState(0);
  const user=session?.user.id;
  useEffect(()=>{
    if(!user)return;
    let seq=0;
    const refresh=()=>{
      const token=++seq;
      void dailyHistory(user).then(rows=>{if(token===seq)setBest(dailyProgress(rows).best)}).catch(()=>undefined);
      void rewardScore(user,tasks.filter(t=>t.completed).map(t=>t.id)).then(total=>{if(token===seq)setScore(total)}).catch(()=>{if(token===seq)setScore(null)});
    };
    refresh();
    const sub=DeviceEventEmitter.addListener(rewardsChanged,refresh);
    return ()=>{seq++;sub.remove()};
  },[tasks,user]);
  const nextTask =
    today.find((t) => !t.completed && Date.parse(t.endsAt) > now.getTime()) ??
    today.find((t) => !t.completed);
  const greeting = ar
    ? now.getHours() < 12
      ? 'صباح الخير'
      : 'مساء الخير'
    : now.getHours() < 12
      ? 'Good morning'
      : 'Good evening';
  const subInk = dark ? '#F5E7D8' : '#675037';
  const links = [
    { path: '/(tabs)', ar: 'الرئيسية', en: 'Home', icon:artwork.homeFilled },
    ...pages,
    { path: '/profile', ar: 'الملف الشخصي', en: 'Profile',icon:artwork.profile },
    { path: '/preferences', ar: 'الإعدادات', en: 'Settings',icon:artwork.security },
  ] as const;
  return (
    <AppSurface tabbed home>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: width * 0.046,
          paddingTop: 7,
          paddingBottom: 9,
          flexGrow: 1,
          justifyContent: 'flex-start',
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ height: 183 * size, alignItems: 'center' }}>
          <Image
            testID="hero-artwork"
            source={artwork.logo}
            resizeMode="contain"
            style={{
              marginTop: 23 * size, width: 190 * size,
              height: Math.min(158, 124 * size),
              transform: [{ scale: 1.22 }],
            }}
          />
          <Text
            style={{
              position: 'absolute',
              bottom: 0,
              fontWeight: '900',
              fontSize: 45 * size,
              color: headInk,
              lineHeight: 58 * size,
            }}
          >
            {ar ? 'رفيق' : 'Rafeeq'}
          </Text>
          <View
            style={{
              position: 'absolute',
              left: -7,
              right: -7,
              top: 0,
              flexDirection: 'row',
              direction: 'ltr',
              justifyContent: 'space-between',
            }}
          >
            <View style={{ flexDirection: 'row' }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={ar ? 'الإشعارات' : 'Notifications'}
                onPress={() => router.push('/preferences')}
                style={button}
              >
                <Image source={require('../../assets/luxury-icons/bell.png')} style={{width:48,height:48,resizeMode:'contain',tintColor:headInk}} />
              </Pressable>
              <Pressable
                testID="home-theme-toggle"
                accessibilityRole="button"
                accessibilityLabel={ar ? 'المظهر' : 'Theme'}
                accessibilityState={{ selected: dark }}
                onPress={toggle}
                style={button}
              >
                <Text style={{color:headInk,fontSize:24,fontWeight:'900'}}>{dark?'☼':'☾'}</Text>
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row' }}>
              <GlassPressable
                accessibilityLabel={ar ? 'الملف الشخصي' : 'Profile'}
                onPress={() => router.push('/profile')}
                style={{ ...button, borderRadius: 24, overflow: 'hidden' }}
              >
                {avatar ? (
                  <Image source={{ uri: avatar }} style={s.avatarImage} />
                ) : (
                  <Image
                    source={artwork.profile}
                    style={{ width: 24, height: 24, tintColor: headInk }}
                  />
                )}
              </GlassPressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={ar ? 'المزيد' : 'Menu'}
                onPress={() => setMenu(true)}
                style={button}
              >
                <Text style={{fontSize:26,color:headInk,fontWeight:'900'}}>⋮</Text>
              </Pressable>
            </View>
          </View>
        </View>
        <AchievementBar score={score} size={size} ar={ar} open={()=>setDetails(true)}/>
        <Weekly compact/>
        <View style={[s.grid, { flexGrow:1,alignContent:"stretch",rowGap: 13 * scale }]}>
          {[
            {
              id: 'statistics',
              path: '/statistics' as const,
              label: ar ? 'إحصائياتي' : french?'Statistiques':'Statistics',
              icon: artwork.stats,
            },
            ...[pages[1], pages[3], pages[2]].map((item) => ({
              id: item.path.slice(1),
              path: item.path,
              label: french?t(item.path.slice(1)):item.path === '/planner' ? (ar ? 'جدولي' : 'Schedule') : ar ? item.ar : item.en,
              icon: item.path === '/planner' ? artwork.planner : item.icon,
            })),
          ].map((item) => (
            <Pressable
              key={item.id}
              testID={'home-service-' + item.id}
              accessibilityRole="button"
              accessibilityLabel={ar && item.id === 'planner' ? 'فتح جدولي' : item.label}
              onPress={() => router.navigate(item.path)}
              style={[
                s.tile,
                {backgroundColor:dark?'#412C2040':'#FFFDFB26',borderRadius:28*size},
                {
                  width: '48.1%',
                  paddingBottom: 6 * size,

                  minHeight: tileHeight,
                  padding: 0,
                  gap: 2 * scale,
                  flexDirection: 'column',
                  justifyContent: 'center',
                },
              ]}
            >
              <Image accessible={false} source={dark?require('../../assets/pearl/night-glass.png'):require('../../assets/pearl/day-glass.png')} resizeMode="stretch" style={[StyleSheet.absoluteFill,{width:'100%',height:'100%'}]}/>
              <View style={[s.tileArt, { width: '100%', height: tileArtHeight - 8 * size }]}>
                <Image
                  source={item.icon}
                  style={[s.tileImage, { width: '100%', height: tileArtHeight + 13 * size }]}
                />
              </View>
              <Text
                numberOfLines={2}
                style={[
                  s.tileTitle,
                  {
                    fontSize: Math.max(13, 16 * size),fontWeight:"800",
                    lineHeight: Math.max(15, 30 * size),
                    includeFontPadding: false,
                  },
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          ))}
        </View>
        <GlassPanel
          testID="home-service-teacher"
          style={{
            ...homeGlass,
            marginTop: 11 * size,
            height: 76 * size,
            flexDirection: 'row',
            borderRadius: 45 * size,
            paddingHorizontal: 14 * size,
            alignItems: 'center',
          }}
        >
          <Pressable
            testID="open-teacher"
            accessibilityRole="button"
            onPress={() => router.navigate('/teacher')}
            style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}
          >
            <PearlBot best={best} size={66*size}/>
            <Text
              style={{
                flex: 1,
                textAlign: 'center',
                fontWeight: '800',
                fontSize: 23 * size,
                color: headInk,
              }}
            >
              {t('teacher')}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={ar ? 'اسأل بصوتك' : 'Ask by voice'}
            onPress={() => DeviceEventEmitter.emit('rafeeq.live.open')}
            style={{
              ...button,
              width: 44,backgroundColor:dark?"#7D4A20":"#F8D99A",
              borderRightWidth: ar ? 1 : 0,
              borderLeftWidth: ar ? 0 : 1,
              borderColor: headInk,
            }}
          >
            <Image source={artwork.mic} style={{ width: 30, height: 30, tintColor: headInk }} />
          </Pressable>
        </GlassPanel>
      </ScrollView>

      <Modal visible={details} transparent animationType="fade" onRequestClose={() => setDetails(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#2B1B0A80' }}>
          <Pressable style={{ flex: 1 }} onPress={() => setDetails(false)} />
          <GlassPanel
            style={{
              maxHeight: '80%',
              padding: 22,
              paddingBottom: 40,
              borderRadius: 25,
              backgroundColor: dark ? '#3B2711' : '#FAF3EB',
              gap: 14,
            }}
          >
            <Pressable onPress={() => setDetails(false)}>
              <Text style={{ fontSize: 20, fontWeight: '800', color: headInk }}>
                {ar ? 'إنجازات اليوم   ×' : 'Today   ×'}
              </Text>
            </Pressable>
            <Text style={{ color: headInk }}>
              {greeting} {studentName}
            </Text>
            <Text style={{color:headInk}}>{ar?'١٠ نقاط لكل مهمة و١٥ لكل امتحان مكتمل على هذا الجهاز. كل ١٠٠ نقطة ترفع مستواك.':'10 per task, 15 per exam completed on this device. Every 100 points earns a level.'}</Text>
            <Ring value={percent} />
            <Text style={{ color: headInk }}>
              {failed
                ? ar
                  ? 'تعذر تحميل الجدول'
                  : 'Schedule unavailable'
                : ar
                  ? done.length +
                    ' من ' +
                    today.length +
                    ' مهام · ' +
                    minutes +
                    ' دقيقة · ' +
                    streak +
                    ' أيام'
                  : done.length +
                    '/' +
                    today.length +
                    ' tasks · ' +
                    minutes +
                    ' min · ' +
                    streak +
                    ' days'}
            </Text>
            <Text style={{ color: headInk }}>{nextTask?.title}</Text>
            <Pressable
              onPress={() => {
                setDetails(false);
                router.navigate('/competition');
              }}
            >
              <Text style={{ color: subInk }}>
                {ar ? 'نقاطي' : 'Points'} · {points ?? '—'}
              </Text>
            </Pressable>
            <ScrollView>
              {today.map((task) => (
                <Text key={task.id} style={{ color: headInk, fontSize: 17, paddingVertical: 10 }}>
                  {task.completed ? '✓  ' : '○  '}
                  {task.subject} · {task.title}
                </Text>
              ))}
            </ScrollView>
            <Pressable
              onPress={() => {
                setDetails(false);
                router.navigate('/planner');
              }}
            >
              <Text style={{ fontSize: 18, color: subInk }}>{ar ? 'فتح الجدول' : 'View schedule'}</Text>
            </Pressable>
          </GlassPanel>
        </View>
      </Modal>
      <Modal transparent visible={menu} animationType="fade" onRequestClose={() => setMenu(false)}>
        <View style={[s.overlay,{paddingTop:top+8,paddingBottom:bottom+9,paddingHorizontal:10}]}>
          <Pressable style={StyleSheet.absoluteFill} accessibilityLabel={ar?'إغلاق':'Close'} onPress={()=>setMenu(false)}/>
          <View style={[s.drawer,{direction:ar?'rtl':'ltr',backgroundColor:dark?'#281D16':'#F9EEE2',borderColor:dark?'#CEAC80':'#FFFFFF'}]}>
            <Image accessible={false} source={dark?require('../../assets/champagne/bg0.webp'):require('../../assets/champagne/bg1.webp')} resizeMode="cover" style={[StyleSheet.absoluteFill,{width:'100%',height:'100%',opacity:.53}]}/>
            <View style={{flexDirection:'row',gap:9,alignItems:'center',padding:12}}>
              <Image source={artwork.logo} resizeMode="contain" style={{width:56,height:52}}/>
              <Text numberOfLines={1} style={{flex:1,fontWeight:'800',fontSize:21,color:headInk}}>{ar?'رفيق':'Rafeeq'}</Text>
              <GlassPressable accessibilityRole="button" accessibilityLabel={ar?'إغلاق القائمة':'Close menu'} style={button} onPress={()=>setMenu(false)}>
                <Text style={{color:headInk,fontSize:23}}>×</Text>
              </GlassPressable>
            </View>
            <ScrollView contentContainerStyle={{paddingHorizontal:12,gap:4,paddingBottom:14}}>
              <GlassPressable style={[s.entry,{borderRadius:21}]} onPress={()=>{setMenu(false);setDetails(true)}}>
                <Image source={artwork.trophy} style={s.entryIcon}/>
                <Text style={[s.entryText,{color:headInk}]}>{ar?'إنجازاتي':'Achievements'}</Text>
                <Text style={{fontWeight:'700',color:subInk}}>{score??'—'} {ar?'نقطة':'pts'}</Text>
              </GlassPressable>
              {links.map(item=><Pressable key={item.path} accessibilityRole="button" onPress={()=>{setMenu(false);router.navigate(item.path)}} style={({pressed})=>[s.entry,{backgroundColor:pressed?'#DAA76870':dark?'#FFF6E00B':'#FFFDF950'}]}>
                <Image source={item.icon} style={[s.entryIcon, (item.path==='/(tabs)'||item.path==='/profile'||item.path==='/preferences')&&{tintColor:headInk,width:22,height:22,marginHorizontal:6}]}/>
                <Text style={[s.entryText,{color:headInk}]}>{ar?item.ar:item.en}</Text>
                <Text style={{color:subInk,fontSize:18}}>{ar?'‹':'›'}</Text>
              </Pressable>)}
              <GlassPressable style={[s.entry,{marginTop:7}]} onPress={toggle}>
                <Text style={{color:headInk,fontSize:23,width:34,textAlign:'center'}}>{dark?'☼':'☾'}</Text>
                <Text style={[s.entryText,{color:headInk}]}>{ar?'الوضع الليلي':'Dark mode'}</Text>
                <View style={{borderRadius:12,padding:3,width:38,backgroundColor:dark?'#AA7231':'#AC997F',alignItems:dark?'flex-end':'flex-start'}}><View style={{width:16,height:16,borderRadius:8,backgroundColor:'#FFFAEE'}}/></View>
              </GlassPressable>
              <Pressable style={s.entry} onPress={async () => {
                if (!supabase) return;
                const { error } = await (async () => {
                  await clearCompetitionPush().catch(() => undefined);
                  return supabase!.auth.signOut();
                })();
                if (!error) {
                  await Notifications.cancelAllScheduledNotificationsAsync();
                  setMenu(false);
                  router.replace('/sign-in');
                }
              }}
            >
                <Text style={{width:'100%',textAlign:'center',fontSize:15,fontWeight:'700',color:dark?'#FFBDAB':'#8D3126'}}>{ar?'تسجيل الخروج':'Sign out'}</Text>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </AppSurface>
  );
}
const baseStyles = StyleSheet.create({
  page: { flexGrow: 1, padding: 12, paddingBottom: 12, gap: 7, backgroundColor: '#FFFFFF' },
  smallButton: {
    width: 36,
    height: 40,
    backgroundColor: '#2A1C0D',
    borderColor: '#4A4A4A',
    borderWidth: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bell: { color: '#45321D', fontSize: 25 },
  brand: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingLeft: 0 },
  logo: { width: 76, height: 55, resizeMode: 'contain' },
  brandArabic: { fontSize: 17, lineHeight: 20, fontWeight: '900' },
  brandEnglish: { fontSize: 8, lineHeight: 10, fontWeight: '700', letterSpacing: 1.4 },
  wordmark: {
    color: '#1E1C19',
    fontWeight: '900',
    fontSize: 24,
    lineHeight: 26,
    textShadowColor: '#FFFFFF',
    textShadowRadius: 0,
  },
  english: { color: '#474747', fontSize: 11, fontWeight: '900', letterSpacing: 2 },
  avatar: {
    width: 47,
    height: 47,
    borderRadius: 23,
    ...sapphire,
    borderColor: '#F0DBC3',
    borderWidth: 1,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarImage: { width: '100%', height: '100%' },
  initial: { color: 'white', fontSize: 19, fontWeight: '900' },
  greeting: {
    flexDirection: 'row',
    direction: 'ltr',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 38,
    gap: 4,
  },
  greetCopy: { flexGrow: 1, flexShrink: 1, alignItems: 'center', minWidth: 0 },
  greetTitle: { fontSize: 23, color: '#121212', fontWeight: '600', textAlign: 'center' },
  greetSub: { color: '#676058', fontSize: 12, textAlign: 'center', marginTop: 3 },
  heroFrame: {
    alignSelf: 'center',
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  books: { width: '90%', height: 158, resizeMode: 'contain', alignSelf: 'center' },
  menu: {
    width: 32,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#2A1C0D',
    borderWidth: 1,
    borderColor: '#4A4A4A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuText: { color: '#FBF5EE', fontWeight: '900', fontSize: 26 },
  progress: { flexDirection: 'row', direction: 'ltr', alignItems: 'center', gap: 7 },
  ringWrap: { alignItems: 'center' },
  ringLabel: { fontSize: 10, color: '#1E1C19', fontWeight: '700', marginTop: 3 },
  schedule: { borderRadius: 20, padding: 10, gap: 4 },
  scheduleHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  scheduleTitle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  scheduleIcon: { width: 32, height: 32, resizeMode: 'contain' },
  scheduleArt: { width: 62, height: 46, resizeMode: 'contain' },
  emptyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
  },
  heading: { color: '#121212', fontSize: 16, fontWeight: '900' },
  link: { color: '#8C6233', fontWeight: '700', fontSize: 11 },
  empty: { flex: 1, textAlign: 'center', color: '#454545', fontSize: 12, paddingVertical: 6 },
  timeline: { flexGrow: 1, flexDirection: 'row', direction: 'ltr', justifyContent: 'space-around' },
  stop: { alignItems: 'center', minWidth: 68, gap: 3 },
  line: { position: 'absolute', height: 2, backgroundColor: '#BA9C7A', left: 0, right: 0, top: 7 },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    ...sapphire,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotText: { color: 'white', fontWeight: '900', fontSize: 10 },
  stopSubject: { color: '#45321D', fontWeight: '800', fontSize: 11, maxWidth: 85 },
  stopTime: { color: '#7C6346', fontSize: 10 },
  sectionHeading: { fontSize: 15, fontWeight: '800', color: '#121212', marginTop: 3 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 9 },
  tile: {
    width: '48.8%',
    minHeight: 96,
    borderRadius: 20,
    padding: 5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  tileArt: { width: 83, height: 64, alignItems: 'center', justifyContent: 'center' },
  tileImage: { width: 83, height: 64, resizeMode: 'contain' },
  tileCopy: { width: '100%', alignItems: 'center', gap: 2 },
  tileTitle: { color: '#1E1C19', fontWeight: '700', fontSize: 12, textAlign: 'center' },
  tileDescription: { color: '#635D57', fontSize: 11 },
  tileArrow: { fontSize: 25, color: '#7C6346', paddingHorizontal: 4 },
  overlay:{flex:1,backgroundColor:'#190F08A8',alignItems:'flex-end',direction:'ltr'},
  drawer:{width:'84%',maxWidth:370,maxHeight:'100%',borderWidth:1.4,borderRadius:32,overflow:'hidden'},
  entry:{minHeight:47,borderRadius:16,paddingHorizontal:13,flexDirection:'row',alignItems:'center',gap:10},
  entryIcon:{width:34,height:34,resizeMode:'contain'},
  entryText:{fontSize:15,fontWeight:'700',flex:1,textAlign:'auto'},
});
