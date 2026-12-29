import { HomeVoice } from '../../components/HomeVoice';
import { Ring } from '../../components/Achievements';
import { summarize, fetchPoints } from '../../lib/assistant';
import { Text } from '../../components/Typography';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  DeviceEventEmitter,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import * as Notifications from 'expo-notifications';
import { GlassPanel, GlassPressable, sapphire, AppSurface } from '../../components/AppSurface';
import { AquaHeader } from '../../components/AquaHeader';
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
  const { session } = useAuth();
  return <Dashboard key={session?.user.id} />;
}
function Dashboard() {
  const [voice, setVoice] = useState(false);
  const [points, setPoints] = useState<number | null>(null);
  const [details, setDetails] = useState(false);
  const { locale } = useLocale(),
    ar = locale === 'ar';
  const { dark, toggle } = useAppearance();
  const { width, height } = useWindowDimensions();
  const scale = Math.max(0.64, Math.min(1, width / 390, height / 760));
  const s = dark ? nightStyles(baseStyles) : baseStyles;
  const headerButton = {
    width: Math.max(36, Math.round(42 * scale)),
    height: Math.max(36, Math.round(42 * scale)),
    borderRadius: 25,
  };
  const narrow = width < 300;
  const room = Math.max(0, Math.min(1, (height - 760) / 160));
  // Fill taller phones without hiding services on short screens.

  const pageGap = (narrow ? 3 : 7 + 6 * room) * scale;
  const tileHeight = Math.max(88, (110 + 20 * room) * scale),
    tileArtHeight = tileHeight - 42;

  const homeGlass = {
    backgroundColor: dark ? '#12346580' : '#F9FDFF55',
    borderTopColor: '#FFFFFFCC',
    borderColor: dark ? '#79C4FF' : '#FFFFFF',
    borderWidth: 1.5,
    shadowColor: '#066AD1',
    shadowOpacity: 0.17,
    shadowRadius: 9,
    elevation: 0,
  };
  const scheduleGlass = dark
    ? { ...homeGlass, backgroundColor: '#093561', borderTopColor: '#355F8D', shadowOpacity: 0.1 }
    : homeGlass;
  const controls = dark
    ? { backgroundColor: '#093561', borderColor: '#355F8D' }
    : { backgroundColor: '#FFFFFF60', borderColor: '#FFFFFF' };
  const headInk = dark ? '#EAF6FF' : '#141414';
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
  const subInk = dark ? '#CEE8FF' : '#275077';
  const links = [
    { path: '/(tabs)', ar: 'الرئيسية', en: 'Home' },
    ...pages,
    { path: '/profile', ar: 'الملف الشخصي', en: 'Profile' },
    { path: '/preferences', ar: 'الإعدادات', en: 'Settings' },
  ] as const;
  return (
    <AppSurface tabbed home>
      <ScrollView
        contentContainerStyle={[
          s.page,
          {
            padding: 12 * scale,
            paddingBottom: 6 * scale,
            gap: pageGap,
            backgroundColor: 'transparent',
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <AquaHeader home>
          <Pressable
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={ar ? 'الإشعارات' : 'Notifications'}
            onPress={() => router.push('/preferences')}
            style={[baseStyles.smallButton, controls, headerButton]}
          >
            <Image
              source={artwork.bell}
              style={{ width: 26 * scale, height: 26 * scale, resizeMode: 'contain' }}
            />
          </Pressable>
          <Pressable
            hitSlop={6}
            accessibilityRole="button"
            testID="home-theme-toggle"
            accessibilityLabel={
              ar ? (dark ? 'الوضع النهاري' : 'الوضع الليلي') : dark ? 'Light mode' : 'Dark mode'
            }
            accessibilityState={{ selected: dark }}
            onPress={toggle}
            style={[baseStyles.smallButton, controls, headerButton]}
          >
            <Text style={[baseStyles.menuText, { color: headInk, fontSize: 21 * scale }]}>
              {dark ? '☀︎' : '☾︎'}
            </Text>
          </Pressable>
          <View style={baseStyles.brand}>
            <Image
              testID="hero-artwork"
              source={artwork.headerCap}
              style={[baseStyles.logo, { width: 90 * scale, height: 60 }]}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={ar ? 'الملف الشخصي' : 'Profile'}
            onPress={() => router.push('/profile')}
            style={[
              baseStyles.avatar,
              controls,
              {
                width: 42 * scale,
                height: 42 * scale,
                borderRadius: 25 * scale,
                borderColor: dark ? '#B4DDFF' : '#6598CF',
                borderWidth: 2,
              },
            ]}
          >
            {avatar ? (
              <Image source={{ uri: avatar }} style={s.avatarImage} />
            ) : (
              <Text style={[s.initial, { color: headInk, fontSize: 17 * scale }]}>
                {studentName.slice(0, 1) || '؟'}
              </Text>
            )}
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={ar ? 'القائمة الجانبية' : 'Side menu'}
            onPress={() => setMenu(true)}
            style={[baseStyles.menu, controls, headerButton]}
          >
            <Text style={[baseStyles.menuText, { color: headInk, fontSize: 22 * scale }]}>⋮</Text>
          </Pressable>
        </AquaHeader>
        <View
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}
        >
          <Text
            numberOfLines={1}
            style={{ flex: 1, color: headInk, fontSize: 20 * scale, fontWeight: '800' }}
          >
            {greeting}
            {studentName ? (ar ? '، ' : ', ') + studentName.split(' ')[0] : ''}
          </Text>
          <Text style={{ color: subInk, fontSize: 13 }}>
            {now.toLocaleDateString(ar ? 'ar' : 'en', {
              weekday: 'long',
              day: 'numeric',
              month: 'short',
            })}
          </Text>
        </View>
        <GlassPanel style={{ borderRadius: 25, padding: 14 * scale, gap: 9 * scale }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={ar ? 'إنجازات اليوم' : 'Today’s achievements'}
            onPress={() => setDetails(true)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
          >
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={{ fontWeight: '700', fontSize: 16 * scale, color: headInk }}>
                {ar ? 'إنجازات اليوم' : 'Today’s achievements'}
              </Text>
              <Text style={{ fontWeight: '900', fontSize: 20 * scale, color: headInk }}>
                {failed
                  ? ar
                    ? 'تعذر تحميل المهام'
                    : 'Tasks unavailable'
                  : ar
                    ? 'أنجزت ' + done.length + ' من ' + today.length + ' مهام'
                    : done.length + ' of ' + today.length + ' done'}
              </Text>
              <Text style={{ color: subInk }}>{minutes + (ar ? ' دقيقة دراسة' : ' min studied')}</Text>
            </View>
            <Ring size={Math.round(44 * scale) * 2} value={percent} />
          </Pressable>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              borderTopWidth: 1,
              borderColor: dark ? '#FFFFFF40' : '#3764A42C',
              paddingTop: 9,
            }}
          >
            <Pressable
              hitSlop={7}
              onPress={() => router.navigate('/competition')}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
            >
              <Image
                source={require('../../assets/crystal/competition.png')}
                style={{ width: 21, height: 21, tintColor: headInk }}
              />
              <Text style={{ color: headInk, fontWeight: '700' }}>
                {points === null ? (ar ? 'نقاطي' : 'My points') : points + (ar ? ' نقطة' : ' points')}
              </Text>
            </Pressable>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Image
                source={require('../../assets/crystal/flame.png')}
                style={{ width: 21, height: 21, tintColor: headInk }}
              />
              <Text style={{ color: headInk, fontWeight: '700' }}>
                {streak + (ar ? ' أيام متتالية' : ' day streak')}
              </Text>
            </View>
          </View>
        </GlassPanel>
        <View style={[s.grid, { rowGap: 10 * scale }]}>
          {[
            {
              id: 'statistics',
              path: '/statistics' as const,
              label: ar ? 'إحصائياتي' : 'Statistics',
              icon: artwork.stats,
            },
            ...[pages[1], pages[3], pages[2]].map((item) => ({
              id: item.path.slice(1),
              path: item.path,
              label: item.path === '/planner' ? (ar ? 'جدولي' : 'Schedule') : ar ? item.ar : item.en,
              icon: item.path === '/planner' ? artwork.planner : item.icon,
            })),
          ].map((item) => (
            <GlassPressable
              key={item.id}
              testID={'home-service-' + item.id}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              onPress={() => router.navigate(item.path)}
              style={[
                s.tile,
                homeGlass,
                {
                  width: '48.7%',
                  borderRadius: 30,
                  minHeight: tileHeight,
                  padding: 4 * scale,
                  gap: 2 * scale,
                  flexDirection: 'column',
                  justifyContent: 'center',
                },
              ]}
            >
              <View style={[s.tileArt, { width: '100%', height: tileArtHeight }]}>
                <Image
                  source={item.icon}
                  style={[s.tileImage, { width: '100%', height: tileArtHeight }]}
                />
              </View>
              <Text
                numberOfLines={2}
                style={[
                  s.tileTitle,
                  {
                    fontSize: Math.max(10, 17 * scale),
                    lineHeight: Math.max(13, 23 * scale),
                    includeFontPadding: false,
                  },
                ]}
              >
                {item.label}
              </Text>
            </GlassPressable>
          ))}
        </View>
        <GlassPanel
          style={{ flexDirection: 'row', alignItems: 'center', padding: 10, borderRadius: 24 }}
        >
          <Pressable
            testID="home-service-teacher"
            accessibilityRole="button"
            onPress={() => router.navigate('/teacher')}
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <Image
              source={artwork.teacher}
              style={{ width: 62 * scale, height: 54 * scale, resizeMode: 'contain' }}
            />
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '800', fontSize: 18 * scale, color: headInk }}>
                {ar ? 'المعلّم الخاص' : 'Private teacher'}
              </Text>
              <Text style={{ color: subInk, fontSize: 12 }}>
                {ar ? 'اضغط المايك واحكي معي' : 'Tap the mic to talk'}
              </Text>
            </View>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={ar ? 'اسأل بصوتك' : 'Ask by voice'}
            onPress={() => setVoice(true)}
            style={{
              padding: 11,
              borderRadius: 27,
              backgroundColor: '#0468DB',
              borderWidth: 1,
              borderColor: '#90DBFF',
            }}
          >
            <Image
              source={require('../../assets/crystal/mic.png')}
              style={{ width: 24, height: 24, tintColor: '#FFFFFF' }}
            />
          </Pressable>
        </GlassPanel>
        <GlassPressable
          accessibilityRole="button"
          accessibilityLabel={ar ? 'فتح جدولي' : 'Open my schedule'}
          onPress={() => router.navigate('/planner')}
          style={[
            scheduleGlass,
            {
              borderRadius: 26,
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: 16,
              minHeight: 48,
              gap: 10,
            },
          ]}
        >
          <Image
            source={require('../../assets/crystal/planner.png')}
            style={{ width: 21, height: 21, tintColor: headInk }}
          />
          <Text style={{ fontWeight: '800', color: headInk }}>{ar ? 'جدول اليوم' : 'Today'}</Text>
          <Text numberOfLines={1} style={{ flex: 1, textAlign: 'center', color: headInk }}>
            {failed
              ? ar
                ? 'تعذر التحميل'
                : 'Unavailable'
              : nextTask?.subject || (ar ? 'أضف موعدًا' : 'Add session')}
          </Text>
          {nextTask && (
            <Text style={{ color: headInk }}>
              {new Date(nextTask.startsAt).toLocaleTimeString(ar ? 'ar' : 'en', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </Text>
          )}
        </GlassPressable>
      </ScrollView>
      {voice && <HomeVoice ar={ar} close={() => setVoice(false)} />}
      <Modal visible={details} transparent animationType="fade" onRequestClose={() => setDetails(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#00183580' }}>
          <Pressable style={{ flex: 1 }} onPress={() => setDetails(false)} />
          <GlassPanel
            style={{
              maxHeight: '80%',
              padding: 22,
              paddingBottom: 40,
              borderRadius: 25,
              backgroundColor: dark ? '#042148' : '#E6F5FF',
              gap: 14,
            }}
          >
            <Pressable onPress={() => setDetails(false)}>
              <Text style={{ fontSize: 20, fontWeight: '800', color: headInk }}>
                {ar ? 'إنجازات اليوم   ×' : 'Today   ×'}
              </Text>
            </Pressable>
            <Ring value={percent} />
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
        <View style={s.overlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            accessibilityLabel="إغلاق"
            onPress={() => setMenu(false)}
          />
          <GlassPanel style={s.drawer}>
            {links.map((item) => (
              <Pressable
                key={item.path}
                style={s.entry}
                onPress={() => {
                  setMenu(false);
                  router.navigate(item.path);
                }}
              >
                <Text
                  numberOfLines={2}
                  style={[
                    s.tileTitle,
                    {
                      fontSize: Math.max(11, 12 * scale),
                      lineHeight: Math.max(15, 16 * scale),
                      includeFontPadding: false,
                    },
                  ]}
                >
                  {ar ? item.ar : item.en}
                </Text>
              </Pressable>
            ))}
            <Pressable style={s.entry} onPress={toggle}>
              <Text
                numberOfLines={2}
                style={[
                  s.tileTitle,
                  {
                    fontSize: Math.max(11, 12 * scale),
                    lineHeight: Math.max(15, 16 * scale),
                    includeFontPadding: false,
                  },
                ]}
              >
                {ar ? (dark ? 'الوضع النهاري' : 'الوضع الليلي') : dark ? 'Light mode' : 'Dark mode'}
              </Text>
            </Pressable>
            <Pressable
              style={s.entry}
              onPress={async () => {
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
              <Text
                numberOfLines={2}
                style={[
                  s.tileTitle,
                  {
                    fontSize: Math.max(11, 12 * scale),
                    lineHeight: Math.max(15, 16 * scale),
                    includeFontPadding: false,
                  },
                ]}
              >
                {ar ? 'تسجيل الخروج' : 'Sign out'}
              </Text>
            </Pressable>
          </GlassPanel>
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
    backgroundColor: '#041833',
    borderColor: '#4A4A4A',
    borderWidth: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bell: { color: '#112E51', fontSize: 25 },
  brand: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingLeft: 0 },
  logo: { width: 76, height: 55, resizeMode: 'contain' },
  brandArabic: { fontSize: 17, lineHeight: 20, fontWeight: '900' },
  brandEnglish: { fontSize: 8, lineHeight: 10, fontWeight: '700', letterSpacing: 1.4 },
  wordmark: {
    color: '#171A20',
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
    borderColor: '#B4DDFF',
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
  greetSub: { color: '#53636C', fontSize: 12, textAlign: 'center', marginTop: 3 },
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
    backgroundColor: '#041833',
    borderWidth: 1,
    borderColor: '#4A4A4A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuText: { color: '#EAF6FF', fontWeight: '900', fontSize: 26 },
  progress: { flexDirection: 'row', direction: 'ltr', alignItems: 'center', gap: 7 },
  ringWrap: { alignItems: 'center' },
  ringLabel: { fontSize: 10, color: '#171A20', fontWeight: '700', marginTop: 3 },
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
  link: { color: '#175DA8', fontWeight: '700', fontSize: 11 },
  empty: { flex: 1, textAlign: 'center', color: '#454545', fontSize: 12, paddingVertical: 6 },
  timeline: { flexGrow: 1, flexDirection: 'row', direction: 'ltr', justifyContent: 'space-around' },
  stop: { alignItems: 'center', minWidth: 68, gap: 3 },
  line: { position: 'absolute', height: 2, backgroundColor: '#6598CF', left: 0, right: 0, top: 7 },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    ...sapphire,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotText: { color: 'white', fontWeight: '900', fontSize: 10 },
  stopSubject: { color: '#112E51', fontWeight: '800', fontSize: 11, maxWidth: 85 },
  stopTime: { color: '#355F8D', fontSize: 10 },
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
  tileTitle: { color: '#171A20', fontWeight: '700', fontSize: 12, textAlign: 'center' },
  tileDescription: { color: '#535B67', fontSize: 11 },
  tileArrow: { fontSize: 25, color: '#355F8D', paddingHorizontal: 4 },
  overlay: { flex: 1, backgroundColor: '#10295066', alignItems: 'flex-end', direction: 'ltr' },
  drawer: { height: '100%', width: '73%', maxWidth: 320, padding: 21, paddingTop: 48 },
  entry: {
    paddingVertical: 14,
    borderBottomColor: '#BCE9FF',
    borderBottomWidth: 1,
    alignItems: 'flex-end',
  },
});
