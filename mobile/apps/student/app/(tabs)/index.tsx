import {useAvatar} from '../../lib/avatar';
import { router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { DeviceEventEmitter, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppSurface, palette } from '../../components/AppSurface';
import { useAuth } from '../../lib/auth';
import { useLocale } from '../../lib/locale';
import { loadStudyTasks, type StudyTask } from '../../lib/study-plan';
import { supabase } from '../../lib/supabase';

const art = {
  planner: require('../../assets/branding/glass/planner.jpg'),
  teacher: require('../../assets/branding/glass/teacher.jpg'),
  competition: require('../../assets/branding/glass/competition.jpg'),
  library: require('../../assets/branding/glass/library.jpg'),
};
function taskTime(value: string, locale: 'ar' | 'en') {
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', {
    weekday: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}

function nameFrom(
  user:
    | { email?: string | null; phone?: string | null; user_metadata?: Record<string, unknown> }
    | undefined,
) {
  const profileName =
    typeof user?.user_metadata?.display_name === 'string'
      ? user.user_metadata.display_name.trim()
      : '';
  if (profileName) return profileName;
  const value =
    user?.email
      ?.split('@')[0]
      ?.replace(/[._-]+/g, ' ')
      .trim() ??
    user?.phone ??
    '';
  return value ? `${value[0].toUpperCase()}${value.slice(1)}` : '';
}

export default function HomeScreen() {
  const { direction, locale, setLocale, t } = useLocale();
  const { session } = useAuth();
  const [now,setNow]=useState(Date.now);
  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const isArabic = locale === 'ar';
  const textAlign = direction === 'rtl' ? 'right' : 'left';
  const avatar=useAvatar();
  const name = nameFrom(session?.user);

  const refresh = useCallback(async () => {setNow(Date.now());setTasks(await loadStudyTasks().catch(() => []));}, []);
  useEffect(() => {
    const timer = setTimeout(() => {
      void refresh();
    }, 0);
    const sub=DeviceEventEmitter.addListener('rafeeq.tasks.changed',refresh);
    return () => {clearTimeout(timer);sub.remove();};
  }, [refresh]);

  const upcoming = useMemo(
    () =>
      tasks
        .filter((task) => !task.completed && Date.parse(task.endsAt) > now)
        .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())[0],
    [tasks,now],
  );
  const todayTasks=tasks.filter(task=>new Date(task.startsAt).toDateString()===new Date(now).toDateString());
  const completed=todayTasks.filter(task=>task.completed).length;
  const progress = Math.round((completed / Math.max(todayTasks.length, 1)) * 100);
  const reverse = direction === 'rtl' ? 'row-reverse' : 'row';

  const signOut = useCallback(async () => {
    if (!supabase || signingOut) return;
    setSigningOut(true);
    const {error}=await supabase.auth.signOut();
    if(error){setSigningOut(false);return;}
    await Notifications.cancelAllScheduledNotificationsAsync().catch(()=>undefined);
    setSigningOut(false);
    router.replace('/sign-in');
  }, [signingOut]);

  const actions = [
    {
      key: 'planner',
      mark: '▦',
      label: isArabic ? 'جدولي' : 'My plan',
      path: '/planner' as const,
    },
    {
      key: 'teacher',
      mark: '✎',
      label: isArabic ? 'المعلم الخاص' : 'Private teacher',
      path: '/teacher' as const,
    },
    {
      key: 'library',
      mark: '▤',
      label: isArabic ? 'المكتبة' : 'Library',
      path: '/library' as const,
    },
    {
      key: 'competition',
      mark: '🏆',
      label: isArabic ? 'المنافسة' : 'Competition',
      path: '/competition' as const,
    },
  ] as const;

  return (
    <AppSurface>
      <Image blurRadius={18} source={require('../../assets/branding/v2/rafeeq-hero-v2.png')} style={{position:'absolute',width:'100%',height:'100%',opacity:0.38}}/><ScrollView
        contentContainerStyle={styles.page}
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
        onScrollBeginDrag={() => setMenuOpen(false)}
      >
        <View style={[styles.topBar, { flexDirection: reverse }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isArabic ? 'الإشعارات' : 'Notifications'}
            onPress={() => router.push('/preferences')} style={styles.notification}
          >
            <View style={styles.notificationDot} />
            <Text style={styles.notificationBell}>🔔</Text>
          </Pressable>
          <View style={styles.brandLockup}>
            <Image
              source={require('../../assets/branding/v2/rafeeq-green-logo-v3.png')}
              style={styles.brandMark}
            />
            <View>
              <Text style={styles.wordmark}>{isArabic ? 'رفيق' : 'Rafeeq'}</Text>
              <Text style={styles.tagline}>
                {isArabic ? 'رفيقك في طريق النجاح' : 'Your path to success'}
              </Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isArabic ? 'القائمة والإعدادات' : 'Menu and settings'}
            onPress={() => setMenuOpen((open) => !open)}
            style={styles.menuButton}
          >
             {avatar ? <Image source={{uri:avatar}} style={{width:43,height:43,borderRadius:22}}/> : null}<Text style={[styles.menuDots,avatar ? {position:'absolute',bottom:0,backgroundColor:palette.forest,borderRadius:6}:null]}>•••</Text>
          </Pressable>
        </View>

        {menuOpen ? (
          <View style={styles.menuPanel}>
            <View style={[styles.menuHeading, { flexDirection: reverse }]}>
              <Text style={[styles.menuTitle, { textAlign }]}>{t('settings')}</Text>
              <Text style={styles.profileInitial}>{name ? name[0] : 'R'}</Text>
            </View>
            {session ? (
              <Text style={[styles.account, { textAlign }]}>
                {session.user.phone ?? session.user.email}
              </Text>
            ) : null}
            {([{ label: t('home'), path: '/' }, ...actions.filter(item => item.key !== 'planner'), {label: t('settings'), path: '/preferences'}, {label: isArabic ? 'الملف الشخصي' : 'Profile', path: '/profile'}] as const).map(item => <Pressable key={item.path} style={styles.menuRow} onPress={() => {setMenuOpen(false); router.navigate(item.path);}}><Text style={styles.menuLabel}>{item.label}</Text></Pressable>)}
            <View style={[styles.menuRow, { flexDirection: reverse }]}>
              <Text style={styles.menuLabel}>{isArabic ? 'اللغة' : 'Language'}</Text>
              <View style={styles.languageActions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: locale === 'ar' }}
                  onPress={() => void setLocale('ar')}
                  style={[styles.language, locale === 'ar' && styles.languageActive]}
                >
                  <Text style={[styles.languageText, locale === 'ar' && styles.languageTextActive]}>
                    العربية
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: locale === 'en' }}
                  onPress={() => void setLocale('en')}
                  style={[styles.language, locale === 'en' && styles.languageActive]}
                >
                  <Text style={[styles.languageText, locale === 'en' && styles.languageTextActive]}>
                    English
                  </Text>
                </Pressable>
              </View>
            </View>
            {session ? (
              <Pressable
                accessibilityRole="button"
                disabled={signingOut}
                onPress={() => void signOut()}
                style={styles.signOut}
              >
                <Text style={styles.signOutText}>{t('logout')}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        <View style={styles.hero}>
          <Image source={require('../../assets/branding/glass/hero-books.jpg')} resizeMode="cover" style={styles.heroBooks}/>
          <View style={styles.heroText}>
            <Text numberOfLines={2} style={styles.greeting}>{isArabic ? `مساء الخير${name ? '، '+name : ''}` : `Welcome${name ? ', '+name : ''}`}</Text>
            <Text style={styles.heroTitle}>{isArabic ? 'مع رفيق ..' : 'With Rafeeq'}</Text>
            <Text style={styles.heroSub}>{isArabic ? 'نحو مستقبل أفضل' : 'Towards a brighter future'}</Text>
          </View>
        </View>

        <View style={[styles.progressCard, { flexDirection: reverse }]}>
          <View style={styles.progressRing}>
            <View style={styles.progressRingInner}>
              <Text style={styles.progressValue}>{progress}%</Text>
            </View>
          </View>
          <View
            style={[
              styles.progressDetails,
              { alignItems: direction === 'rtl' ? 'flex-end' : 'flex-start' },
            ]}
          >
            <View style={styles.topBadge}>
              <Image source={require('../../assets/branding/glass/trophy.jpg')} style={{width:47,height:36,borderRadius:9}}/>
            </View>
            <Text style={[styles.progressTitle, { textAlign }]}>
              {isArabic ? 'أنت في طريق التفوق' : 'You are on the path to excellence'}
            </Text>
            <Text style={[styles.progressHint, { textAlign }]}>
              {isArabic ? 'استمر في مجهودك الرائع' : 'Keep up your brilliant effort'}
            </Text>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${progress}%` }]} />
            </View>
          </View>
        </View>

        <View style={[styles.shortcuts, { flexDirection: reverse }]}>
          {actions.map((action) => (
            <Pressable
              key={action.key}
              accessibilityRole="button"
              onPress={() => router.navigate(action.path)}
              style={styles.shortcut}
            >
              <View style={styles.shortcutMark}>
                <Image source={art[action.key]} style={{width:52,height:44,borderRadius:10}}/>
              </View>
              <Text style={styles.shortcutText} numberOfLines={2}>
                {action.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={[styles.sectionHeading, { flexDirection: reverse }]}>
          <Text style={[styles.sectionTitle, { textAlign }]}>
            {isArabic ? 'مواعيدك القادمة' : 'Your upcoming schedule'}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.navigate('/planner')}
            style={styles.showAll}
          >
            <Text style={styles.showAllText}>{isArabic ? 'عرض الكل' : 'View all'}</Text>
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.navigate('/planner')}
          style={[styles.upcomingCard, { flexDirection: reverse }]}
        >
          <View style={styles.clockPanel}>
            <Image source={require('../../assets/branding/glass/clock.jpg')} style={{width:77,height:60,borderRadius:14}}/>
          </View>
          <View
            style={[
              styles.taskCopy,
              { alignItems: direction === 'rtl' ? 'flex-end' : 'flex-start' },
            ]}
          >
            <Text style={[styles.taskTitle, { textAlign }]}>
              {upcoming?.title ?? (isArabic ? 'ابدأ جدولك الدراسي' : 'Start your study plan')}
            </Text>
            <Text style={[styles.taskMeta, { textAlign }]}>
              {upcoming
                ? `${upcoming.subject} · ${taskTime(upcoming.startsAt, locale)}`
                : isArabic
                  ? 'اختر المواد والمواعيد التي تناسبك'
                  : 'Choose subjects and times that suit you'}
            </Text>
          </View>
          <View style={styles.taskAccent} />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => router.navigate('/teacher')}
          style={styles.teacherBanner}
        >
          <Image
            source={require('../../assets/branding/v2/private-teacher-banner-v2.png')}
            style={styles.teacherImage}
          />
          <View style={styles.teacherShade} />
          <View
            style={[
              styles.teacherCopy,
              { alignItems: direction === 'rtl' ? 'flex-end' : 'flex-start' },
            ]}
          >
            <Text style={[styles.teacherTitle, { textAlign }]}>
              {isArabic ? 'المعلم الخاص' : 'Private teacher'}
            </Text>
            <Text style={[styles.teacherHint, { textAlign }]}>
              {isArabic ? 'اسأل الآن واحصل على إجابة فورية' : 'Ask now and get an instant answer'}
            </Text>
            <View style={styles.teacherCta}>
              <Text style={styles.teacherCtaText}>{isArabic ? 'ابدأ المحادثة' : 'Start chat'}</Text>
            </View>
          </View>
        </Pressable>
      </ScrollView>
    </AppSurface>
  );
}

const styles = StyleSheet.create({
  page: {
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 38,
    gap: 12,
    backgroundColor: 'transparent',
  },
  topBar: { backgroundColor:'#06443C', marginHorizontal:-18,paddingHorizontal:18, marginTop:-8,marginBottom:-12,minHeight: 74, alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  notification: {
    width: 47,
    height: 47,
    borderRadius: 23,
    backgroundColor: 'rgba(249,255,253,0.81)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E7F2EE',
  },
  notificationBell: { color: palette.forest, fontSize: 18 },
  notificationDot: {
    position: 'absolute',
    top: 10,
    right: 11,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: palette.mint,
    zIndex: 1,
  },
  brandLockup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
    justifyContent: 'center',
  },
  brandMark: { width: 45, height: 45, borderRadius: 13 },
  wordmark: { color: palette.white, fontWeight: '900', fontSize: 21, letterSpacing: -0.5 },
  tagline: { color: '#D1F4DF', fontSize: 10, fontWeight: '700', marginTop: -2 },
  menuButton: {
    width: 47,
    height: 47,
    borderRadius: 23,
    backgroundColor: palette.forest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuDots: { color: palette.white, fontWeight: '900', letterSpacing: 2, marginTop: -6 },
  menuPanel: {
    backgroundColor: 'rgba(249,255,253,0.81)',
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 22,
    padding: 15,
    gap: 12,
  },
  menuHeading: { justifyContent: 'space-between', alignItems: 'center' },
  menuTitle: { color: palette.ink, fontSize: 17, fontWeight: '900' },
  profileInitial: {
    width: 30,
    height: 30,
    borderRadius: 15,
    textAlign: 'center',
    paddingTop: 5,
    backgroundColor: palette.forest,
    color: palette.white,
    fontWeight: '900',
  },
  account: { color: palette.muted, fontSize: 12 },
  menuRow: { justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  menuLabel: { color: palette.ink, fontWeight: '800' },
  languageActions: { flexDirection: 'row', gap: 6 },
  language: {
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 7,
    backgroundColor: palette.ice,
  },
  languageActive: { backgroundColor: palette.forest },
  languageText: { color: palette.ink, fontSize: 12, fontWeight: '800' },
  languageTextActive: { color: palette.white },
  signOut: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#F0D7D7',
    paddingVertical: 9,
    alignItems: 'center',
    backgroundColor: '#FFF9F9',
  },
  signOutText: { color: '#A34242', fontWeight: '900' },
  hero: { marginHorizontal:-18, minHeight: 152, borderRadius: 0, overflow: 'hidden', backgroundColor: '#0B3436' },
  heroBooks:{position:'absolute',left:0,bottom:0,width:'54%',height:'100%'},
  heroText:{position:'absolute',right:12,top:12,bottom:10,width:'47%',justifyContent:'center',gap:3},
  heroSub:{fontSize:18,color:'#DDF8ED',fontWeight:'700',textAlign:'right'},
  heroImage: { position: 'absolute', width: '100%', height: '100%' },
  heroShade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0, 33, 29, 0.20)' },
  heroCopy: { flex: 1, justifyContent: 'center', padding: 23, paddingTop: 33, maxWidth: '76%' },
  greeting: { color: '#E8FFF7', fontSize: 15, fontWeight: '800', marginBottom: 9 },
  heroTitle: { color: palette.white, fontSize: 28, fontWeight: '900', lineHeight: 37 },
  heroCta: {
    marginTop: 19,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(249,255,253,0.81)',
    borderRadius: 18,
    paddingHorizontal: 15,
    paddingVertical: 11,
  },
  heroCtaText: { color: palette.forest, fontWeight: '900', fontSize: 13 },
  heroCtaArrow: { color: palette.mint, fontSize: 24, lineHeight: 18, fontWeight: '900' },
  progressCard: {
    backgroundColor: 'rgba(249,255,253,0.81)',
    borderRadius: 28,
    minHeight: 125,
    padding: 18,
    alignItems: 'center',
    gap: 18,
    borderWidth: 1,
    borderColor: '#E6F3EE',
  },
  progressRing: {
    width: 111,
    height: 111,
    borderRadius: 56,
    backgroundColor: '#C8F3E6',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 10,
    borderColor: palette.mint,
  },
  progressRingInner: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: 'rgba(249,255,253,0.81)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressValue: {
    color: palette.forest,
    fontWeight: '900',
    fontSize: 27,
    fontVariant: ['tabular-nums'],
  },
  progressDetails: { flex: 1, gap: 4 },
  topBadge: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#FFF1C9',
  },
  topBadgeText: { color: '#A56800', fontSize: 10, fontWeight: '900' },
  progressTitle: { color: palette.ink, fontSize: 17, fontWeight: '900' },
  progressHint: { color: palette.muted, fontSize: 12 },
  progressTrack: {
    width: '100%',
    height: 8,
    borderRadius: 8,
    marginTop: 6,
    backgroundColor: '#E6F1ED',
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: 8, backgroundColor: palette.mint },
  shortcuts: { gap: 10 },
  shortcut: {
    backgroundColor: 'rgba(249,255,253,0.81)',
    borderRadius: 21,
    flex: 1,
    minHeight: 83,
    paddingVertical: 13,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: '#E7F2EE',
  },
  shortcutMark: {
    minWidth: 39,
    height: 39,
    borderRadius: 14,
    paddingHorizontal: 5,
    backgroundColor: palette.ice,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shortcutMarkText: { color: palette.blue, fontSize: 13, fontWeight: '900' },
  shortcutText: {
    color: palette.ink,
    fontWeight: '900',
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 16,
  },
  sectionHeading: { justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { color: palette.ink, fontSize: 20, fontWeight: '900' },
  showAll: {
    backgroundColor: palette.ice,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  showAllText: { color: palette.blue, fontWeight: '900', fontSize: 12 },
  upcomingCard: {
    minHeight: 128,
    backgroundColor: 'rgba(249,255,253,0.81)',
    borderRadius: 25,
    padding: 15,
    alignItems: 'center',
    gap: 13,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E6F3EE',
  },
  clockPanel: {
    width: 82,
    height: 82,
    borderRadius: 20,
    backgroundColor: '#D7F8ED',
    alignItems: 'center',
    justifyContent: 'center',
  },
  clockGlyph: { color: palette.forest, fontSize: 23, fontWeight: '900' },
  taskCopy: { flex: 1, gap: 6 },
  taskTitle: { color: palette.ink, fontSize: 18, fontWeight: '900', lineHeight: 25 },
  taskMeta: { color: palette.muted, fontSize: 13, lineHeight: 19 },
  taskAccent: { width: 4, height: 58, borderRadius: 2, backgroundColor: palette.mint },
  teacherBanner: {
    minHeight: 122,
    borderRadius: 27,
    overflow: 'hidden',
    backgroundColor: palette.forest,
  },
  teacherImage: { position: 'absolute', width: '100%', height: '100%' },
  teacherShade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0, 34, 30, 0.05)' },
  teacherCopy: { minHeight: 122, marginLeft: '38%', justifyContent: 'center', padding: 18, gap: 6 },
  teacherTitle: { color: palette.white, fontSize: 21, fontWeight: '900' },
  teacherHint: { color: '#D5FFF0', fontSize: 12, lineHeight: 18 },
  teacherCta: {
    alignSelf: 'flex-end',
    backgroundColor: 'rgba(249,255,253,0.81)',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginTop: 5,
  },
  teacherCtaText: { color: palette.forest, fontWeight: '900', fontSize: 12 },
});

