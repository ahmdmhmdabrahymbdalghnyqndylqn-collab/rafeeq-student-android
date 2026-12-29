import { Redirect, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { AppSurface, GlassPanel } from '../components/AppSurface';
import { TitleBar, Pill, artwork } from '../components/Premium';
import { Text } from '../components/Typography';
import { useAppearance } from '../lib/appearance';
import { useAuth } from '../lib/auth';
import { useLocale } from '../lib/locale';
import { loadStudyTasks, type StudyTask } from '../lib/study-plan';

export default function Statistics() {
  const { session, ready } = useAuth();
  const userId = session?.user.id;
  const { locale } = useLocale();
  const { dark } = useAppearance();
  const ar = locale === 'ar';
  const [period, setPeriod] = useState(0);
  const [all, setTasks] = useState<StudyTask[]>();
  const [failed, setFailed] = useState(false);
  const [asOf, setAsOf] = useState(0);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setTasks(undefined);
      setFailed(false);
      setAsOf(Date.now());
      if (userId)
        void loadStudyTasks()
          .then((data) => {
            if (active) setTasks(data);
          })
          .catch(() => {
            if (active) setFailed(true);
          });
      return () => {
        active = false;
      };
    }, [userId]),
  );
  if (ready && !session) return <Redirect href="/sign-in" />;
  const since = new Date(asOf);
  since.setHours(0, 0, 0, 0);
  since.setDate(since.getDate() - period + 1);
  const until = new Date(asOf);
  until.setHours(23, 59, 59, 999);
  const tasks = period
    ? all?.filter((t) => Date.parse(t.startsAt) >= +since && Date.parse(t.startsAt) <= +until)
    : all;
  const completed = tasks?.filter((task) => task.completed).length ?? 0;
  const seconds =
    tasks?.reduce(
      (total, t) =>
        total +
        (t.studiedSeconds ?? 0) +
        (t.timerStarted ? Math.max(0, (asOf - Date.parse(t.timerStarted)) / 1000) : 0),
      0,
    ) ?? 0;
  const rows = tasks?.length
    ? [
        [ar ? 'الجلسات المجدولة' : 'Scheduled sessions', tasks.length],
        [ar ? 'الجلسات المكتملة' : 'Completed sessions', completed],
        [ar ? 'دقائق الدراسة' : 'Study minutes', Math.floor(seconds / 60)],
        [ar ? 'نسبة الإنجاز' : 'Completion', Math.round((100 * completed) / tasks.length) + '%'],
      ]
    : [];
  const week = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(asOf);
    day.setDate(day.getDate() - 6 + i);
    const scheduled =
      all?.filter((t) => new Date(t.startsAt).toDateString() === day.toDateString()) ?? [];
    return {
      label: day.toLocaleDateString(ar ? 'ar' : 'en', { weekday: 'short' }),
      total: scheduled.length,
      done: scheduled.filter((t) => t.completed).length,
    };
  });
  const peak = Math.max(1, ...week.map((day) => day.total));
  const ink = dark ? '#FFFFFF' : '#093671';
  return (
    <AppSurface>
      <TitleBar title={ar ? 'إحصائياتي' : 'My statistics'} icon={artwork.stats} />
      <ScrollView contentContainerStyle={{ padding: 18, gap: 12 }}>
        {!tasks && !failed && <ActivityIndicator />}
        {failed && (
          <Text style={{ color: ink }}>
            {ar ? 'تعذّر تحميل الإحصائيات.' : 'Statistics could not be loaded.'}
          </Text>
        )}
        {tasks && (
          <GlassPanel style={{ padding: 16, gap: 14 }}>
            <Text style={{ color: ink, fontSize: 19, fontWeight: '800' }}>
              {ar ? 'آخر سبعة أيام' : 'Last seven days'}
            </Text>
            <Text style={{ color: ink }}>
              {ar ? 'المكتمل من الجلسات المجدولة' : 'Completed / scheduled sessions'}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
              {week.map((day) => (
                <View key={day.label} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
                  <Text style={{ color: ink, fontSize: 12 }}>
                    {day.done}/{day.total}
                  </Text>
                  <View
                    style={{
                      height: Math.max(2, (100 * day.total) / peak),
                      width: 20,
                      backgroundColor: '#71B4FC66',
                      borderRadius: 6,
                      justifyContent: 'flex-end',
                    }}
                  >
                    <View
                      style={{
                        height: (100 * day.done) / peak,
                        backgroundColor: dark ? '#52DCF9' : '#075CD0',
                        borderRadius: 6,
                      }}
                    />
                  </View>
                  <Text adjustsFontSizeToFit numberOfLines={1} style={{ color: ink, fontSize: 11 }}>
                    {day.label}
                  </Text>
                </View>
              ))}
            </View>
          </GlassPanel>
        )}
        <View style={{ flexDirection: ar ? 'row-reverse' : 'row', gap: 6 }}>
          {[1, 7, 30, 0].map((n, i) => (
            <View style={{ flex: 1 }} key={n}>
              <Pill
                label={
                  (ar ? ['اليوم', '٧ أيام', '٣٠ يوم', 'الكل'] : ['Today', '7 days', '30 days', 'All'])[i]
                }
                active={period === n}
                onPress={() => setPeriod(n)}
              />
            </View>
          ))}
        </View>
        {tasks?.length === 0 && (
          <Text style={{ color: ink }}>
            {ar ? 'لا توجد جلسات في هذه الفترة' : 'No sessions in this period'}
          </Text>
        )}
        {rows.map(([label, value]) => (
          <GlassPanel key={label} style={{ padding: 16 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: ink }}>{label}</Text>
              <Text style={{ color: ink, fontWeight: '800' }}>{value}</Text>
            </View>
          </GlassPanel>
        ))}
      </ScrollView>
    </AppSurface>
  );
}
