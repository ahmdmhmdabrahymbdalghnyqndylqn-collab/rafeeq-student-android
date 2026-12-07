import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { AdminSurface, adminPalette } from '../../components/AdminSurface';
import { useAdminAuth } from '../../lib/admin-auth';
import { getDashboardMetrics, type DashboardMetrics } from '../../lib/admin-data';
import { supabase } from '../../lib/supabase';

export default function OverviewScreen() {
  const { session, signOut } = useAdminAuth();
  const { width } = useWindowDimensions();
  const wide = width >= 800;
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { setError(''); setMetrics(await getDashboardMetrics()); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'تعذر تحميل المؤشرات.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => { void load(); }, 0);
    const client = supabase;
    if (!client) return () => clearTimeout(timer);
    const channel = client.channel('admin-overview-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => void load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'library_events' }, () => void load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'competition_rooms' }, () => void load())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'security_events' }, () => void load())
      .subscribe();
    return () => { clearTimeout(timer); void client.removeChannel(channel); };
  }, [load]);
  const leave = async () => { await signOut(); router.replace('/sign-in'); };
  return <AdminSurface><ScrollView contentContainerStyle={styles.page}><View style={styles.header}><View><Text style={styles.brand}>Rafeeq Admin</Text><Text style={styles.caption}>مركز إدارة رفيق · V2</Text></View><Pressable accessibilityRole="button" onPress={() => void leave()} style={styles.exit}><Text style={styles.exitText}>خروج</Text></Pressable></View><Text style={styles.email}>{session?.user.email}</Text>{loading ? <View style={styles.center}><ActivityIndicator size="large" color={adminPalette.blue}/></View> : null}{error ? <View style={styles.error}><Text style={styles.errorText}>{error}</Text><Pressable accessibilityRole="button" onPress={() => { setLoading(true); void load(); }}><Text style={styles.retry}>إعادة المحاولة</Text></Pressable></View> : null}{metrics ? <><View style={styles.sectionRow}><Pressable accessibilityRole="button" style={styles.refresh} onPress={() => { setLoading(true); void load(); }}><Text style={styles.refreshText}>تحديث البيانات</Text></Pressable><Text style={styles.section}>نظرة عامة</Text></View><View style={styles.grid}><Metric icon="◉" label="إجمالي الطلاب" value={metrics.total_students}/><Metric icon="↗" label="مسجّلون خلال 24 ساعة" value={metrics.new_students_last_24h}/><Metric icon="⚔" label="منافسات جارية" value={metrics.active_competitions}/><Metric icon="◷" label="بانتظار منافس" value={metrics.waiting_competitions}/><Metric icon="▣" label="قراءات وتنزيلات اليوم" value={metrics.library_events_last_24h}/><Metric icon="!" label="تنبيهات أمنية مفتوحة" value={metrics.open_security_events} alert={metrics.open_security_events > 0}/></View><View style={[styles.panels, wide && {flexDirection:"row"}]}><View style={styles.panel}><Text style={styles.section}>نشاط المنافسة</Text><Text style={styles.liveNote}>مقارنة عدد الغرف حسب الحالة الحالية</Text><Bar label="جارية" value={metrics.active_competitions} total={metrics.active_competitions + metrics.waiting_competitions}/><Bar label="بانتظار منافس" value={metrics.waiting_competitions} total={metrics.active_competitions + metrics.waiting_competitions}/></View><View style={styles.panel}><Text style={styles.section}>المستخدمون الجدد</Text><Text style={styles.liveNote}>نسبة المسجلين خلال 24 ساعة من إجمالي الطلاب</Text><View style={styles.ring}><Text style={styles.value}>{metrics.total_students > 0 ? Math.min(100, Math.round(metrics.new_students_last_24h / metrics.total_students * 100)) + "%" : "—"}</Text></View><Bar label="حسابات جديدة" value={metrics.new_students_last_24h} total={metrics.total_students}/></View></View><Text style={styles.liveNote}>مصدر المؤشرات: قاعدة بيانات رفيق. تتحدث عند وصول أحداث جديدة.</Text></> : null}</ScrollView></AdminSurface>;
}
function Metric({ icon, label, value, alert }: { icon: string; label: string; value: number; alert?: boolean }) { return <View style={[styles.card, alert && styles.alertCard]}><Text style={[styles.icon, alert && styles.alertIcon]}>{icon}</Text><Text style={styles.value}>{value.toLocaleString('ar-EG')}</Text><Text style={styles.label}>{label}</Text></View>; }
function Bar({label,value,total}:{label:string;value:number;total:number}) {
  const percent = Math.max(0, Math.min(100, total > 0 ? value / total * 100 : 0));
  const barWidth = (percent + '%') as `${number}%`;
  return <View style={styles.barRow}><View style={styles.barLabels}><Text style={styles.label}>{value.toLocaleString('ar-EG')}</Text><Text style={styles.label}>{label}</Text></View><View style={styles.track}><View style={[styles.fill,{width:barWidth}]}/></View></View>;
}
const styles = StyleSheet.create({ sectionRow: {flexDirection:'row',alignItems:'center',justifyContent:'space-between'}, refresh:{backgroundColor:adminPalette.navy,paddingHorizontal:14,paddingVertical:10,borderRadius:13},refreshText:{color:'#FFFFFF',fontSize:12,fontWeight:'800'},panels:{gap:12},panel:{flex:1,padding:17,borderRadius:20,backgroundColor:adminPalette.card,borderWidth:1,borderColor:adminPalette.border,gap:12},barRow:{gap:6},barLabels:{flexDirection:'row',justifyContent:'space-between'},track:{height:12,borderRadius:6,overflow:'hidden',backgroundColor:'#DCECF1'},fill:{height:12,borderRadius:6,backgroundColor:'#24ACC3'},ring:{alignSelf:'center',width:114,height:114,borderRadius:57,borderWidth:10,borderColor:'#D3E9EF',alignItems:'center',justifyContent:'center'}, page: { padding: 20, gap: 15, paddingBottom: 36 }, header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, brand: { color: adminPalette.navy, fontSize: 25, fontWeight: '900' }, caption: { color: adminPalette.muted, marginTop: 2 }, email: { color: adminPalette.muted, textAlign: 'right', fontSize: 12, marginTop: -10 }, exit: { paddingHorizontal: 13, paddingVertical: 9, borderRadius: 12, backgroundColor: '#FFF4F4' }, exitText: { color: adminPalette.danger, fontWeight: '800' }, center: { minHeight: 180, justifyContent: 'center', alignItems: 'center' }, error: { borderRadius: 16, padding: 14, backgroundColor: '#FFF3F3', gap: 8 }, errorText: { color: adminPalette.danger, textAlign: 'right', lineHeight: 20 }, retry: { color: adminPalette.blue, fontWeight: '900', textAlign: 'right' }, section: { color: adminPalette.ink, fontSize: 19, fontWeight: '900', textAlign: 'right' }, grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 }, card: { flexBasis: '46%', flexGrow: 1, borderWidth: 1, borderColor: adminPalette.border, borderRadius: 19, padding: 15, backgroundColor: adminPalette.card, gap: 4 }, alertCard: { borderColor: '#F1BBBB', backgroundColor: '#FFF9F9' }, icon: { color: adminPalette.blue, fontSize: 21, textAlign: 'right' }, alertIcon: { color: adminPalette.danger }, value: { color: adminPalette.navy, fontSize: 25, fontWeight: '900', textAlign: 'right' }, label: { color: adminPalette.muted, fontSize: 12, textAlign: 'right', lineHeight: 17 }, liveNote: { color: adminPalette.muted, textAlign: 'right', lineHeight: 20, fontSize: 12 } });
