import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Image, useWindowDimensions, Pressable, ScrollView, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import { router } from 'expo-router';
import { AdminSurface, adminPalette } from '../../components/AdminSurface';
import { useAdminAuth } from '../../lib/admin-auth';
import { getDashboardMetrics, type DashboardMetrics } from '../../lib/admin-data';
import { supabase } from '../../lib/supabase';

export default function OverviewScreen() {
  const { signOut } = useAdminAuth();
  const {width}=useWindowDimensions();
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const fetching = useRef(false);
  const load = useCallback(async () => {
    if (fetching.current) return;
    fetching.current = true;
    try { setError(''); setMetrics(await getDashboardMetrics()); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'تعذر تحميل المؤشرات.'); }
    finally { fetching.current = false; setLoading(false); }
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => { void load(); }, 0);
    const poll = setInterval(() => { if (AppState.currentState === 'active') void load(); }, 15000);
    const client = supabase;
    if (!client) return () => { clearTimeout(timer); clearInterval(poll); };
    const channel = client.channel('admin-overview-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => void load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'library_events' }, () => void load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'competition_rooms' }, () => void load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'security_events' }, () => void load())
      .subscribe();
    return () => { clearTimeout(timer); clearInterval(poll); void client.removeChannel(channel); };
  }, [load]);
  const leave = async () => { await signOut(); router.replace('/sign-in'); };
  const pageEntries = Object.entries(metrics?.usage.page_breakdown ?? {});
  const maxPageVisits = Math.max(1, ...pageEntries.map(([, count]) => Number(count) || 0));
  return <AdminSurface><ScrollView contentContainerStyle={styles.page}>
    <View style={styles.hero}>
      <View style={styles.heroTop}><View><Text style={styles.kicker}>RAFIQ • ADMIN V2</Text><Text style={styles.brand}>Rafeeq Admin</Text><Text style={styles.heroCaption}>لوحة رفيق</Text></View><Pressable accessibilityRole="button" onPress={() => void leave()} style={styles.exit}><Text style={styles.exitText}>خروج</Text></Pressable></View>
      <Text style={styles.heroTitle}>نظرة واضحة على التطبيق</Text>
      <Text style={styles.heroCaption}>المؤشرات تتحدث تلقائيًا كل ١٥ ثانية</Text>
      <View style={styles.heroFoot}><View style={styles.liveDot}/><Text style={styles.liveText}>{error?'تعذر التحديث':metrics?'آخر بيانات مؤكدة':'جاري التحقق'}</Text><Text style={styles.heroDate}>{new Intl.DateTimeFormat('ar-JO',{dateStyle:'full'}).format(new Date())}</Text></View>
    </View>
    {loading ? <View style={styles.center}><ActivityIndicator size="large" color={adminPalette.blue}/></View> : null}
    {error ? <View style={styles.error}><Text style={styles.errorText}>{error}</Text><Pressable accessibilityRole="button" onPress={() => { setLoading(true); void load(); }}><Text style={styles.retry}>إعادة المحاولة</Text></Pressable></View> : null}
    {metrics ? <>
      <View style={styles.sectionHead}><Text style={styles.section}>ملخص اليوم</Text><Text style={styles.sectionNote}>بيانات مباشرة</Text></View>
      <View style={[styles.grid,{maxWidth:width>=768?1150:undefined}]}>
        <Metric icon={require('../../assets/luxury-icons/profile.png')} label="إجمالي الطلاب" value={metrics.total_students}/>
        <Metric icon={require('../../assets/luxury-icons/profile.png')} label="متصلون الآن" value={metrics.usage.online_users}/>
        <Metric icon={require('../../assets/luxury-icons/stats.png')} label="نشطون اليوم" value={metrics.usage.active_today}/>
        <Metric icon={require('../../assets/luxury-icons/planner.png')} label="زيارات اليوم" value={metrics.usage.page_visits_today}/>
        <Metric icon={require('../../assets/luxury-icons/teacher.png')} label="استخدموا المعلم" value={metrics.usage.teacher_today}/>
        <Metric icon={require('../../assets/luxury-icons/security.png')} label="أخطاء المعلم" value={metrics.usage.teacher_errors_today} alert={metrics.usage.teacher_errors_today > 0}/>
        <Metric icon={require('../../assets/luxury-icons/competition.png')} label="متنافسون الآن" value={metrics.usage.competition_players_now}/>
        <Metric icon={require('../../assets/luxury-icons/competition.png')} label="متنافسون اليوم" value={metrics.usage.competition_players_today}/>
        <Metric icon={require('../../assets/luxury-icons/profile.png')} label="تسجيلات جديدة" value={metrics.new_students_last_24h}/>
        <Metric icon={require('../../assets/luxury-icons/clock.png')} label="منافسات جارية" value={metrics.active_competitions}/>
        <Metric icon={require('../../assets/luxury-icons/competition.png')} label="بانتظار منافس" value={metrics.waiting_competitions}/>
        <Metric icon={require('../../assets/luxury-icons/library.png')} label="نشاط المكتبة" value={metrics.library_events_last_24h}/>
        <Metric icon={require('../../assets/luxury-icons/security.png')} label="تنبيهات أمنية مفتوحة" value={metrics.open_security_events} alert={metrics.open_security_events > 0}/>
        <Metric icon={require('../../assets/luxury-icons/bell.png')} label="أجهزة مسجلة للإشعارات" value={metrics.competition_push.devices_last_30d}/>
        <Metric icon={require('../../assets/luxury-icons/bell.png')} label="قبلتها Firebase اليوم" value={metrics.competition_push.fcm_accepted_last_24h}/>
        <Metric icon={require('../../assets/luxury-icons/bell.png')} label="إشعارات تنتظر إعادة المحاولة" value={metrics.competition_push.awaiting_retry} alert={metrics.competition_push.awaiting_retry > 0}/>
      </View>
      <View style={styles.chartCard}>
        <View style={styles.sectionHead}><Text style={styles.section}>استخدام الأقسام</Text><Text style={styles.sectionNote}>زيارات اليوم (UTC)</Text></View>
        {pageEntries.length ? pageEntries.map(([name,count]) => <ActivityBar key={name} label={({home:'الرئيسية',teacher:'المعلم الخاص',competition:'المنافسة',library:'المكتبة',planner:'الجدول'} as Record<string,string>)[name] ?? name} value={Number(count) || 0} max={maxPageVisits}/>) : <Text style={styles.empty}>لا توجد زيارات مسجلة اليوم.</Text>}
      </View>
      <View style={styles.chartCard}><Text style={styles.section}>توزيع المنافسات</Text><ActivityBar label="جارية" value={metrics.active_competitions} max={Math.max(1,metrics.active_competitions+metrics.waiting_competitions)}/><ActivityBar label="بانتظار منافس" value={metrics.waiting_competitions} max={Math.max(1,metrics.active_competitions+metrics.waiting_competitions)}/></View>
      <Text style={styles.liveNote}>مصدر الأرقام: قاعدة بيانات رفيق. الزيارات المتكررة قد تُدمج خلال ١٠ ثوانٍ، وتبدأ إحصاءات الصفحات من تثبيت النسخة التي تسجلها.</Text>
    </> : null}
  </ScrollView></AdminSurface>;
}
function Metric({ icon, label, value, alert }: { icon: ImageSourcePropType; label: string; value: number; alert?: boolean }) {
  return <View style={[styles.card, alert && styles.alertCard]}><View style={[styles.iconWell, alert && styles.alertWell]}><Image source={icon} style={styles.icon}/></View><Text style={styles.value}>{value.toLocaleString('ar-EG')}</Text><Text style={styles.label}>{label}</Text></View>;
}
function ActivityBar({ label, value, max }: { label: string; value: number; max: number }) {
  const width = `${Math.max(value > 0 ? 5 : 0, Math.round(value / max * 100))}%` as `${number}%`;
  return <View style={styles.barRow}><View style={styles.barHead}><Text style={styles.barValue}>{value.toLocaleString('ar-EG')}</Text><Text style={styles.barLabel}>{label}</Text></View><View style={styles.barTrack}><View style={[styles.barFill,{width}]}/></View></View>;
}
const styles = StyleSheet.create({
  page:{padding:16,gap:15,paddingBottom:32},hero:{padding:18,borderRadius:24,backgroundColor:'#F6FCFD',borderWidth:1,borderColor:'#C5E0E7',gap:7,overflow:'hidden'},
  heroTop:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},kicker:{color:'#087E9E',fontSize:10,fontWeight:'900',letterSpacing:1.2,textAlign:'right'},brand:{color:'#13384B',fontSize:24,fontWeight:'900',textAlign:'right'},
  exit:{paddingHorizontal:13,paddingVertical:9,borderRadius:13,backgroundColor:'#087E9E',borderWidth:1,borderColor:'#087E9E'},exitText:{color:'#FFFFFF',fontWeight:'800'},
  heroTitle:{color:'#13384B',fontSize:20,fontWeight:'900',textAlign:'right',marginTop:8},heroCaption:{color:'#486778',textAlign:'right',fontSize:12},
  heroFoot:{flexDirection:'row',alignItems:'center',gap:6,marginTop:10,paddingTop:10,borderTopWidth:1,borderTopColor:'#FFFFFF24'},liveDot:{width:8,height:8,borderRadius:4,backgroundColor:'#55D6B2'},liveText:{color:'#13865D',fontSize:11,fontWeight:'800'},heroDate:{color:'#486778',fontSize:10,marginLeft:'auto'},
  center:{minHeight:160,justifyContent:'center',alignItems:'center'},error:{borderRadius:17,padding:14,backgroundColor:'#FFF0F0',gap:8},errorText:{color:adminPalette.danger,textAlign:'right',lineHeight:20},retry:{color:adminPalette.blue,fontWeight:'900',textAlign:'right'},
  sectionHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},section:{color:adminPalette.navy,fontSize:18,fontWeight:'900',textAlign:'right'},sectionNote:{color:adminPalette.muted,fontSize:11,fontWeight:'700'},
  grid:{flexDirection:'row',flexWrap:'wrap',gap:10},card:{width:'47%',flexGrow:1,borderWidth:1,borderColor:'rgba(161,181,222,0.55)',borderRadius:20,padding:14,backgroundColor:'rgba(255,255,255,0.88)',gap:5,shadowColor:'#0B1A40',shadowOffset:{width:0,height:4},shadowOpacity:0.05,shadowRadius:10,elevation:2},
  iconWell:{width:42,height:42,borderRadius:15,backgroundColor:'rgba(234,241,255,0.82)',borderWidth:1,borderColor:'rgba(173,121,53,0.28)',alignItems:'center',justifyContent:'center'},icon:{width:38,height:38,resizeMode:'contain'},value:{color:adminPalette.navy,fontSize:25,fontWeight:'900',textAlign:'right',marginTop:2},label:{color:adminPalette.muted,fontSize:11,fontWeight:'700',textAlign:'right',lineHeight:16},
  alertCard:{borderColor:'#F0C3C3',backgroundColor:'#FFF9F9'},alertWell:{backgroundColor:'#FFEEEE'},alertIcon:{color:adminPalette.danger},
  chartCard:{padding:17,borderRadius:22,borderWidth:1,borderColor:'#E2EAF5',backgroundColor:'#FFFFFF',gap:14,shadowColor:'#0B1A40',shadowOffset:{width:0,height:4},shadowOpacity:0.04,shadowRadius:12,elevation:2},
  barRow:{gap:7},barHead:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},barLabel:{color:adminPalette.ink,fontSize:12,fontWeight:'700'},barValue:{color:adminPalette.blue,fontSize:12,fontWeight:'900'},barTrack:{height:9,borderRadius:6,backgroundColor:'#EDF2FA',overflow:'hidden'},barFill:{height:'100%',borderRadius:6,backgroundColor:'#42A8BA',alignSelf:'flex-end'},
  empty:{color:adminPalette.muted,textAlign:'right'},liveNote:{color:adminPalette.muted,textAlign:'right',lineHeight:19,fontSize:11}
});