import { useCallback, useEffect,  useState } from 'react';
import { Pressable, ScrollView, View, Switch, AppState } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Text, TextInput } from './Typography';
import { GlassPanel, AppSurface } from './AppSurface';
import { useAppearance } from '../lib/appearance';
import { useAuth } from '../lib/auth';
import { useProtected } from '../lib/protected';
import { supabase } from '../lib/supabase';

type Leader = { name: string; id: string; week: string };
type Week = {
  week: string;
  state: string;
  seconds: number;
  points: number;
  listed: boolean;
  numbers?: number[];
  leaders: Leader[];
};
export function Weekly({ compact = false }: { compact?: boolean }) {
  const { session, ready } = useAuth();
  const user = session?.user.id;
  return <WeekContent key={user ?? 'guest'} user={user} ready={ready} compact={compact} />;
}
function WeekContent({user,ready,compact}:{user?:string; ready:boolean; compact:boolean}) {
  const { dark } = useAppearance();

  const [week, set] = useState<Week>();
  const [error, fail] = useState(false);
  const [publish, allow] = useState(false);
  const [answer, write] = useState('');
  const [busy] = useState(() => new Set<string>());
  const [until, end] = useState(0);
  const [now, tick] = useState(Date.now);
  const [hidden, hide] = useState(false);
  const active = !compact && week?.state === 'active';
  useProtected(active);
  const request = useCallback(
    async (action = 'view', peer?: string, value?: number, listed = false) => {
      if (!user || !supabase || busy.size) return;
      busy.add(action);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      try {
        const { data, error } = await supabase.rpc('rafeeq_week', {
          action,
          peer: peer ?? null,
          answer: value ?? null,
          publish: listed,
        }).abortSignal(controller.signal);
        if (error || !data) throw Error();
        set(data);
        fail(false);
        end(Date.now() + 1000 * data.seconds);
        tick(Date.now());
        if (peer)
          router.push({
            pathname: '/competition',
            params: { peer, notification: String(Date.now()) },
          });
      } catch {
        fail(true);
      } finally {
        clearTimeout(timeout);
        busy.clear();
      }
    },
    [busy,user],
  );
  useFocusEffect(
    useCallback(() => {
      void request();
      const timer = setInterval(() => {
        if (AppState.currentState === 'active') void request();
      }, 30000);
      const listener = AppState.addEventListener('change', (s) => {
        hide(s !== 'active');
        if (s === 'active') void request();
      });
      return () => {
        clearInterval(timer);
        listener.remove();
      };
    }, [request]),
  );
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  const ink = dark ? '#FFF2DB' : '#442909';
  const body = { color: ink, fontSize: 17, textAlign: 'right' as const };
  const button = (label: string, fn: () => void) => (
    <Pressable
      accessibilityRole="button"
      onPress={fn}
      style={{
        minHeight: 46,
        borderRadius: 24,
        backgroundColor: dark ? '#674521' : '#805222',
        justifyContent: 'center',
      }}
    >
      <Text style={{ color: '#fff', fontSize: 17, textAlign: 'center' }}>{label}</Text>
    </Pressable>
  );
  const leaders = week?.leaders.filter((l) => l.week === week.week) ?? [];
  if (compact)
    return (
      <Pressable accessibilityRole="button" onPress={() => router.push('/weekly')}>
        <GlassPanel
          style={{
            borderRadius: 24,
            paddingHorizontal: 17,
            paddingVertical: 10,
            marginVertical: 6,
          }}
        >
          <Text style={{ ...body, fontWeight: '700' }}>سؤال الأسبوع · ١٠٠ نقطة ‹</Text>
          {!!leaders.length && (
            <Text numberOfLines={1} style={{ ...body, fontSize: 14 }}>
              أبطال الأسبوع ·{' '}
              {leaders
                .slice(0, 3)
                .map((x) => x.name)
                .join('، ')}
            </Text>
          )}
        </GlassPanel>
      </Pressable>
    );
  const [n, m, z] = week?.numbers ?? [];
  const seconds = Math.max(0, Math.ceil((until - now) / 1000));
  const value = answer.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632));
  return (
    <AppSurface>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 100 }}>
        <Pressable onPress={() => router.back()}>
          <Text style={{ ...body, fontSize: 24, fontWeight: '700' }}>سؤال الأسبوع ›</Text>
        </Pressable>
        {!week && (
          <GlassPanel style={{ borderRadius: 26, padding: 18, gap: 14 }}>
            <Text style={body}>سؤال جديد كل إثنين · ١٠٠ نقطة</Text>
            <Text style={body}>لك محاولة واحدة مدتها ٥ دقائق تبدأ عند الضغط على «ابدأ التحدّي».</Text>
            {!supabase ? <Text style={body}>خدمة التحدّي غير متاحة حاليًا.</Text>
              : !user && ready ? <>
                  <Text style={body}>سجّل دخولك لحفظ محاولتك ونقاطك، ثم ارجع لسؤال الأسبوع.</Text>
                  {button('تسجيل الدخول', () => router.push('/sign-in'))}
                </> : !error && <Text style={body}>جارٍ تحميل التحدّي…</Text>}
          </GlassPanel>
        )}
        {error && button('تعذّر الاتصال · تحديث', () => void request())}
        {week && (
          <GlassPanel style={{ borderRadius: 26, padding: 18, gap: 14 }}>
            <Text style={body}>رصيد التحديات · {week.points} نقطة</Text>
            {week.state === 'new' ? (
              <>
                <Text style={body}>
                  مسألة استنتاج واحدة كل إثنين. عند البدء لديك خمس دقائق ومحاولة واحدة. ينتهي التحدي
                  مع بداية الأسبوع التالي بتوقيت UTC.
                </Text>
                {button('ابدأ التحدّي', () => void request('start'))}
              </>
            ) : active && seconds > 0 ? (
              hidden ? null : (
                <>
                  <Text style={body}>
                    باقي {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
                  </Text>
                  <Text style={{ ...body, fontSize: 20 }}>
                    بطاقات مرقمة من ١ إلى {n}. بكم طريقة تختار ثلاث بطاقات مختلفة دون اعتبار
                    الترتيب، إذا لم يكن أي عددين مختارين متتاليين وكان باقي قسمة مجموع الأعداد على{' '}
                    {m} يساوي {z}؟
                  </Text>
                  <TextInput
                    keyboardType="number-pad"
                    maxLength={5}
                    value={answer}
                    onChangeText={write}
                    placeholder="عدد الطرق"
                    placeholderTextColor={ink}
                    style={{
                      ...body,
                      borderWidth: 1,
                      borderColor: '#BE995D',
                      padding: 12,
                      borderRadius: 18,
                    }}
                  />
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <Switch value={publish} onValueChange={allow} />
                    <Text style={{ ...body, flex: 1, fontSize: 14 }}>
                      إذا فزت، أظهر اسمي واسمح للطلاب بمراسلتي
                    </Text>
                  </View>
                  {/^[0-9]+$/.test(value) &&
                    button(
                      'تأكيد الإجابة النهائية',
                      () => void request('submit', undefined, Number(value), publish),
                    )}
                </>
              )
            ) : (
              <Text style={body}>
                {week.state === 'won'
                  ? 'أحسنت! ربحت ١٠٠ نقطة'
                  : week.state === 'lost'
                    ? 'لم تصب هذه المرة. نلتقي الإثنين القادم.'
                    : 'انتهى الوقت'}
              </Text>
            )}
            {week.listed && button('إخفاء اسمي من اللوحات', () => void request('hide'))}
          </GlassPanel>
        )}
        {!!leaders.length && <Text style={body}>أبطال الأسبوع</Text>}
        {leaders.map((l) => (
          <Pressable key={l.id} disabled={l.id === user} onPress={() => void request('chat', l.id)}>
            <GlassPanel style={{ borderRadius: 22, padding: 14 }}>
              <Text style={body}>
                {l.name} · {l.id === user ? 'أنت' : 'مراسلة'}
              </Text>
            </GlassPanel>
          </Pressable>
        ))}
        {week?.leaders
          .filter((l) => l.week !== week.week)
          .map((l) => (
            <Text key={l.week + l.id} style={body}>
              {l.week} · {l.name}
            </Text>
          ))}
      </ScrollView>
    </AppSurface>
  );
}
