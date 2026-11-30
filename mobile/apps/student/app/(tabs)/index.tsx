import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  DeviceEventEmitter,
  Image,
  ImageBackground,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Notifications from 'expo-notifications';
import { GlassPanel, GlassPressable, Material, pearlGlass, sapphire, AppSurface } from '../../components/AppSurface';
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
    icon: require('../../assets/blue/teacher.jpg'),
  },
  {
    path: '/competition',
    ar: 'المنافسة',
    en: 'Competition',
    icon: require('../../assets/blue/competition.jpg'),
  },
  { path: '/planner', ar: 'مهامي', en: 'My tasks', icon: require('../../assets/blue/tasks.jpg') },
  {
    path: '/library',
    ar: 'المكتبة',
    en: 'Library',
    icon: require('../../assets/blue/library.jpg'),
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
  return (
    <AppSurface>
      <ScrollView contentContainerStyle={s.page}>
        <ImageBackground
          source={require('../../assets/blue/header.jpg')}
          style={s.hero}
          resizeMode="stretch"
          accessible={false}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={ar ? 'الإشعارات' : 'Notifications'}
            onPress={() => router.push('/preferences')}
            style={s.bell}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={ar ? 'القائمة الجانبية' : 'Side menu'}
            onPress={() => setMenu(true)}
            style={s.menu}
          >
            {avatar ? (
              <Image
                source={{ uri: avatar }}
                style={{ width: '100%', height: '100%', position: 'absolute' }}
              />
            ) : null}
            <Text style={s.dots}>•••</Text>
          </Pressable>
          {studentName&&<Text style={s.heroName}>{ar?'مرحبًا، ':'Welcome, '}{studentName.split(' ')[0]}</Text>}
        </ImageBackground>
        <GlassPanel style={s.glass}>
          <View style={s.progressHeader}><Material dark radius={17}/><Text style={s.progressTitle}>{ar?'رحلة نجاحك':'Your progress'}</Text></View>
          <View style={s.row}>
            <View style={s.ring}><Material dark radius={47}/>
              {[0, 1].map((half) => {
                const angle = Math.min(180, Math.max(0, percent * 3.6 - half * 180));
                return <View key={half} pointerEvents="none" style={[s.arcClip, { left: half ? 0 : 47 }]}>
                  <View style={[s.arcRotate, { left: half ? 0 : -47, transform: [{ rotate: angle + 'deg' }] }]}>
                    <View style={[s.arc, { left: half ? 47 : 0, transform: [{ scaleX: half ? -1 : 1 }] }]} />
                  </View>
                </View>;
              })}
              <Text style={s.percent}>{percent}%</Text>
            </View>
            {([
              [done.length, ar ? 'مهام مكتملة' : 'Completed',require('../../assets/branding/glass/trophy.jpg')],
              [Math.round(seconds / 60), ar ? 'دقائق دراسة' : 'Study minutes',require('../../assets/branding/glass/clock.jpg')],
              [streak, ar ? 'أيام متتالية' : 'Day streak',null],
            ] as const).map(([v, label, statIcon]) => (
              <View style={s.stat} key={label}>
                {statIcon?<Image source={statIcon} style={s.statIcon}/>:<Text style={s.fire}>✦</Text>}
                <Text style={s.num}>{v}</Text>
                <Text style={s.caption}>{label}</Text>
              </View>
            ))}
          </View>
        </GlassPanel>
        <GlassPressable
          accessibilityRole="button"
          accessibilityLabel={ar ? 'فتح جدولي' : 'Open my schedule'}
          onPress={() => router.navigate('/planner')}
          style={s.glass}
        >
          <View style={s.row}>
            <Text style={s.link}>{ar ? 'عرض الكل ‹' : 'View all ›'}</Text>
            <Text style={s.heading}>{ar ? 'جدولي اليوم' : 'Today’s schedule'}</Text>
          </View>
          {today.length ? (
            <ScrollView horizontal contentContainerStyle={s.timeline}>
              {today.map((t) => (
                <View key={t.id} style={s.stop}>
                  <Text style={s.dot}>{t.completed ? '✓' : '●'}</Text>
                  <Text style={s.caption}>{t.subject}</Text>
                  <Text>
                    {new Date(t.startsAt).toLocaleTimeString(locale, {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </Text>
                </View>
              ))}
            </ScrollView>
          ) : (
            <Text style={s.empty}>
              {failed
                ? ar
                  ? 'افتح جدولك لإعادة المحاولة'
                  : 'Open your schedule to retry'
                : ar
                  ? 'أضف أول موعد دراسي لهذا اليوم ‹'
                  : 'Add a study session for today ›'}
            </Text>
          )}
        </GlassPressable>
        <View style={s.grid}>
          {pages.map((item) => (
            <GlassPressable
              accessibilityRole="button"
              accessibilityLabel={ar ? item.ar : item.en}
              key={item.path}
              onPress={() => router.navigate(item.path)}
              style={s.tile}
            >
              <Image source={item.icon} style={s.tileImage} />
              <Text style={s.tileTitle}>{ar ? item.ar : item.en}</Text>
              <Text style={s.tileDescription}>{ar ? ({'/teacher':'اسأل وتدرّب وراجع','/competition':'تحدَّ منافسًا','/planner':'نظّم جلساتك الدراسية','/library':'كتب ومصادر دراسية'}[item.path]) : ({'/teacher':'Ask, practise, revise','/competition':'Challenge a student','/planner':'Organize your sessions','/library':'Books and resources'}[item.path])}</Text>
            </GlassPressable>
          ))}
        </View>
      </ScrollView>
      <Modal transparent visible={menu} animationType="fade" onRequestClose={() => setMenu(false)}>
        <View style={s.overlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            accessibilityLabel="إغلاق"
            onPress={() => setMenu(false)}
          />
          <View style={s.drawer}>
            {links.map((item) => (
              <Pressable
                key={item.path}
                style={s.entry}
                onPress={() => {
                  setMenu(false);
                  router.navigate(item.path);
                }}
              >
                <Text style={s.tileTitle}>{ar ? item.ar : item.en}</Text>
              </Pressable>
            ))}
            <Pressable
              style={s.entry}
              onPress={async () => {
                if (!supabase) return;
                const { error } = await supabase.auth.signOut();
                if (!error) {
                  await Notifications.cancelAllScheduledNotificationsAsync();
                  setMenu(false);
                  router.replace('/sign-in');
                }
              }}
            >
              <Text>{ar ? 'تسجيل الخروج' : 'Sign out'}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </AppSurface>
  );
}
const s = StyleSheet.create({
  page: { backgroundColor: 'transparent', paddingBottom: 12, gap: 9 },
  hero: { width: '100%', aspectRatio: 708 / 463 },
  heroName:{position:'absolute',bottom:12,left:12,right:12,textAlign:'center',fontSize:18,fontWeight:'900',color:'#08152F',textShadowColor:'#FFFFFF',textShadowRadius:5},statIcon:{width:28,height:28,resizeMode:'contain',borderRadius:8},fire:{fontSize:25,color:'#AD7935'},
  bell: { position: 'absolute', left: '3%', top: '7%', width: '18%', height: '30%' },
  menu: {
    position: 'absolute',
    right: '3%',
    top: '7%',
    width: '18%',
    aspectRatio: 1,
    borderRadius: 80,
    borderWidth: 2,
    borderColor: '#F6F7FF',
    backgroundColor: '#243D70',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  dots: {
    fontSize: 23,
    color: 'white',
    fontWeight: '900',
    textShadowColor: '#102652',
    textShadowRadius: 4,
  },
  glass: {
    marginHorizontal: 10,
    padding: 13,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    ...pearlGlass,
    borderRadius: 24,
    elevation: 2,
  },
  progressHeader:{...sapphire,alignSelf:'flex-end',paddingVertical:5,paddingHorizontal:15,borderRadius:17,marginBottom:10},progressTitle:{color:'#FFFFFF',fontSize:15,fontWeight:'900'},
  heading: { textAlign: 'right', fontSize: 18, color: '#0C1735', fontWeight: '900' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    direction: 'ltr',
  },
  ring: {
    width: 94,
    height: 94,
    borderRadius: 47,
    overflow: 'hidden',
    ...sapphire,
    justifyContent: 'center',
    alignItems: 'center',
  },
  arcClip: { position: 'absolute', top: 0, width: 47, height: 94, overflow: 'hidden', direction: 'ltr' },
  arcRotate: { position: 'absolute', width: 94, height: 94 },
  arc: { position: 'absolute', width: 47, height: 94, borderColor: '#38CBFF', borderWidth: 6, borderTopLeftRadius: 47, borderBottomLeftRadius: 47, borderRightWidth: 0 },
  percent: { color: 'white', fontSize: 21, fontWeight: '900' },
  stat: { flex: 1, alignItems: 'center',gap:3 },
  num: { color: '#182D55', fontSize: 21, fontWeight: '900' },
  caption: { color: '#304466', fontSize: 12, textAlign: 'center' },
  link: { color: '#214879', fontWeight: '700' },
  empty: { paddingVertical: 14, textAlign: 'right', color: '#40557A' },
  timeline: { flexDirection: 'row', gap: 14 },
  stop: { alignItems: 'center' },
  dot: { color: '#2964A6' },
  grid: {
    marginHorizontal: 10,
    flexDirection: 'row-reverse',
    direction: 'ltr',
    flexWrap: 'wrap',
    gap: 8,
  },
  tile: {
    width: '48%',
    borderRadius: 19,
    borderWidth: 1,
    borderColor: 'white',
    alignItems: 'center',
    ...pearlGlass,
    paddingTop:4,
    paddingBottom: 10,
    overflow: 'hidden',
  },
  tileImage: { width: '94%', aspectRatio: 2.7, resizeMode: 'contain', borderRadius: 15 },
  tileDescription: {fontSize:11,color:'#485B78',textAlign:'center',paddingHorizontal:5,marginTop:2},
  tileTitle: { fontSize: 15, fontWeight: '800', color: '#152F58' },
  overlay: { flex: 1, backgroundColor: '#10295066', alignItems: 'flex-end', direction: 'ltr' },
  drawer: {
    height: '100%',
    width: '73%',
    maxWidth: 320,
    backgroundColor: '#EDF3FF',
    padding: 21,
    paddingTop: 48,
  },
  entry: {
    paddingVertical: 14,
    borderBottomColor: '#CED9EA',
    borderBottomWidth: 1,
    alignItems: 'flex-end',
  },
});
