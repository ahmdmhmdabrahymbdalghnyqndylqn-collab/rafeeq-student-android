import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AdminSurface, adminPalette } from '../../components/AdminSurface';
import { getDashboardMetrics, type DashboardMetrics } from '../../lib/admin-data';

const pageNames: Record<string, string> = {
  home: 'الرئيسية',
  teacher: 'المعلم الخاص',
  competition: 'المنافسة',
  library: 'المكتبة',
  planner: 'جدولي',
  profile: 'الملف الشخصي',
  settings: 'الإعدادات',
};

export default function AnalyticsScreen() {
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    try {
      setError('');
      setMetrics(await getDashboardMetrics());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'تعذر تحميل التحليلات.');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => { void load(); }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  const pageEntries = Object.entries(metrics?.usage.page_breakdown ?? {}).sort((a, b) => b[1] - a[1]);
  const maxVisits = Math.max(1, ...pageEntries.map(([, value]) => value));

  return <AdminSurface>
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.title}>التحليلات والإحصائيات</Text>
      <Text style={styles.body}>أرقام الاستخدام الفعلية المسجلة في قاعدة بيانات رفيق، بدون بيانات تجريبية.</Text>
      {loading && !metrics ? <ActivityIndicator size="large" color={adminPalette.blue}/> : null}
      {error ? <View style={styles.error}>
        <Text style={styles.errorText}>{error}</Text>
        <Pressable accessibilityRole="button" onPress={() => { setLoading(true); void load(); }}>
          <Text style={styles.retry}>إعادة المحاولة</Text>
        </Pressable>
      </View> : null}
      {metrics ? <>
        <Text style={styles.section}>نشاط المستخدمين</Text>
        <View style={styles.grid}>
          <Insight label="إجمالي الطلاب" value={metrics.total_students}/>
          <Insight label="متصلون الآن" value={metrics.usage.online_users}/>
          <Insight label="نشطون اليوم" value={metrics.usage.active_today}/>
          <Insight label="تسجيلات جديدة آخر 24 ساعة" value={metrics.new_students_last_24h}/>
          <Insight label="زيارات صفحات اليوم" value={metrics.usage.page_visits_today}/>
          <Insight label="نشاط المكتبة اليوم" value={metrics.library_events_last_24h}/>
        </View>

        <Text style={styles.section}>استخدام صفحات التطبيق</Text>
        <View style={styles.chart}>
          {pageEntries.length ? pageEntries.map(([key, value]) =>
            <Bar key={key} label={pageNames[key] ?? key} value={value} max={maxVisits}/>
          ) : <Text style={styles.empty}>لا توجد زيارات صفحات مسجلة بعد.</Text>}
        </View>

        <Text style={styles.section}>المعلم الخاص</Text>
        <View style={styles.grid}>
          <Insight label="استخدموا المعلم اليوم" value={metrics.usage.teacher_today}/>
          <Insight label="أخطاء المعلم اليوم" value={metrics.usage.teacher_errors_today} alert={metrics.usage.teacher_errors_today > 0}/>
        </View>

        <Text style={styles.section}>المنافسة والإشعارات</Text>
        <View style={styles.grid}>
          <Insight label="متنافسون الآن" value={metrics.usage.competition_players_now}/>
          <Insight label="متنافسون اليوم" value={metrics.usage.competition_players_today}/>
          <Insight label="منافسات جارية" value={metrics.active_competitions}/>
          <Insight label="بانتظار منافس" value={metrics.waiting_competitions}/>
          <Insight label="أجهزة إشعارات مسجلة" value={metrics.competition_push.devices_last_30d}/>
          <Insight label="قبلتها Firebase خلال 24 ساعة" value={metrics.competition_push.fcm_accepted_last_24h}/>
          <Insight label="إشعارات تنتظر إعادة المحاولة" value={metrics.competition_push.awaiting_retry} alert={metrics.competition_push.awaiting_retry > 0}/>
        </View>

        <Text style={styles.section}>الأمان</Text>
        <View style={styles.grid}>
          <Insight label="تنبيهات أمنية مفتوحة" value={metrics.open_security_events} alert={metrics.open_security_events > 0}/>
        </View>
        <Text style={styles.note}>تنبيه: إحصائيات الصفحات تبدأ من النسخة التي ترسل أحداث الاستخدام. الأرقام الفارغة لا تعني عدم استخدام الصفحة قبل تفعيل التسجيل.</Text>
      </> : null}
    </ScrollView>
  </AdminSurface>;
}

function Insight({ label, value, alert = false }: { label: string; value: number; alert?: boolean }) {
  return <View style={[styles.card, alert && styles.alertCard]}>
    <Text style={[styles.value, alert && styles.alertValue]}>{value.toLocaleString('ar-EG')}</Text>
    <Text style={styles.label}>{label}</Text>
  </View>;
}

function Bar({ label, value, max }: { label: string; value: number; max: number }) {
  const width = `${Math.max(value > 0 ? 5 : 0, Math.round(value / max * 100))}%` as `${number}%`;
  return <View style={styles.barRow}>
    <View style={styles.barHead}>
      <Text style={styles.barValue}>{value.toLocaleString('ar-EG')}</Text>
      <Text style={styles.barLabel}>{label}</Text>
    </View>
    <View style={styles.track}><View style={[styles.fill, { width }]}/></View>
  </View>;
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 13, paddingBottom: 36 },
  title: { color: adminPalette.navy, fontSize: 28, fontWeight: '900', textAlign: 'right' },
  body: { color: adminPalette.muted, lineHeight: 22, textAlign: 'right' },
  section: { color: adminPalette.navy, fontSize: 18, fontWeight: '900', textAlign: 'right', marginTop: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  card: { flexGrow: 1, width: '47%', minHeight: 92, padding: 15, borderRadius: 17, backgroundColor: adminPalette.card, borderWidth: 1, borderColor: adminPalette.border, justifyContent: 'center', gap: 7 },
  value: { color: adminPalette.blue, fontWeight: '900', fontSize: 25, textAlign: 'right' },
  label: { color: adminPalette.ink, fontWeight: '800', textAlign: 'right', fontSize: 12, lineHeight: 18 },
  alertCard: { backgroundColor: '#FFF8F8', borderColor: '#F0C3C3' },
  alertValue: { color: adminPalette.danger },
  chart: { padding: 16, borderRadius: 18, borderWidth: 1, borderColor: adminPalette.border, backgroundColor: adminPalette.card, gap: 15 },
  barRow: { gap: 7 },
  barHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  barValue: { color: adminPalette.blue, fontSize: 12, fontWeight: '900' },
  barLabel: { color: adminPalette.ink, fontSize: 12, fontWeight: '800' },
  track: { height: 9, borderRadius: 6, backgroundColor: '#EDF2FA', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 6, backgroundColor: '#42A8BA', alignSelf: 'flex-end' },
  note: { color: adminPalette.muted, textAlign: 'right', fontSize: 11, lineHeight: 19, paddingVertical: 6 },
  error: { borderRadius: 14, padding: 14, backgroundColor: '#FFF3F3', gap: 8 },
  errorText: { color: adminPalette.danger, textAlign: 'right' },
  retry: { color: adminPalette.blue, fontWeight: '900', textAlign: 'right' },
  empty: { color: adminPalette.muted, textAlign: 'right', paddingVertical: 12 },
});
