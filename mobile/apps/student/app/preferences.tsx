import { ensureChatPush } from '../lib/competition-push';
import { Text } from '../components/Typography';
import { router, Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { configureReminders, remindersEnabled } from '../lib/study-plan';
import { Alert, Switch, Linking, Pressable, View, ScrollView, Image } from 'react-native';
import { GlassPanel, GlassPressable, AppSurface, palette } from '../components/AppSurface';
import { TitleBar, artwork, Pill } from '../components/Premium';
import { useAppearance } from '../lib/appearance';
import { useLocale } from '../lib/locale';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';

export default function Preferences() {
  const { dark, toggle } = useAppearance();
  const ink = dark ? '#F5F5F5' : palette.ink;
  const { locale, setLocale, t } = useLocale();
  const { session } = useAuth();
  const [enabled, setEnabled] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const user = session?.user.id;
  useEffect(() => {
    if (user) void remindersEnabled(user).then(setEnabled);
  }, [user]);
  if (!session) return <Redirect href="/sign-in" />;
  const ar = locale === 'ar';
  return (
    <AppSurface>
      <ScrollView contentContainerStyle={{ padding: 14, gap: 12, paddingBottom: 24 }}>
        <TitleBar title={t('settings')} onBack={() => router.back()} />
        <GlassPanel
          style={{
            padding: 16,
            borderRadius: 18,
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <Text style={{ color: ink, fontWeight: '800' }}>{ar ? 'الوضع الليلي' : 'Dark mode'}</Text>
          <Switch
            trackColor={{ false: '#8BA1BA', true: '#147AE6' }}
            accessibilityLabel={ar ? 'الوضع الليلي' : 'Dark mode'}
            value={dark}
            onValueChange={toggle}
          />
        </GlassPanel>
        <GlassPanel
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: 16,
            borderRadius: 18,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, flex: 1 }}>
            <Image source={artwork.bell} style={{ width: 24, height: 24, resizeMode: 'contain' }} />
            <Text style={{ color: ink, fontWeight: '800', flex: 1 }}>
              {ar ? 'تنبيه عند بدء الدراسة' : 'Study reminders'}
            </Text>
          </View>
          <Switch
            trackColor={{ false: '#D8D8D8', true: '#355F8D' }}
            thumbColor="#FFFFFF"
            value={enabled}
            disabled={busy}
            onValueChange={async (next) => {
              setBusy(true);
              try {
                await configureReminders(next);
                setEnabled(next);
                setNotice('');
              } catch {
                setNotice(
                  ar
                    ? 'تحقق من إذن الإشعارات وإعدادات الهاتف'
                    : 'Check the notification permission in device settings',
                );
              } finally {
                setBusy(false);
              }
            }}
          />
        </GlassPanel>
        {notice ? (
          <View>
            <Text accessibilityRole="alert" style={{ color: ink }}>
              {notice}
            </Text>
            <Pressable onPress={() => setNotice('')}>
              <Text style={{ color: palette.blue, fontWeight: '900' }}>OK</Text>
            </Pressable>
          </View>
        ) : null}
        <GlassPanel style={{ padding: 14, borderRadius: 18, gap: 10 }}>
          <Text style={{ color: ink, fontSize: 17, fontWeight: '900' }}>
            {ar ? 'لغة التطبيق' : 'App language'}
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['ar', 'en'] as const).map((value) => (
              <Pill
                key={value}
                active={locale === value}
                label={value === 'ar' ? 'العربية' : 'English'}
                onPress={() => {
                  void setLocale(value)
                    .then(async () => {
                      if (user && supabase) {
                        const { error } = await supabase
                          .from('profiles')
                          .update({ preferred_locale: value })
                          .eq('id', user);
                        if (error) throw error;
                      }
                    })
                    .catch(() =>
                      setNotice(value === 'ar' ? 'تعذر حفظ اللغة' : 'Could not save language'),
                    );
                }}
              />
            ))}
          </View>
        </GlassPanel>
        <GlassPressable
          disabled={busy}
          accessibilityRole="button"
          style={{ padding: 16, borderRadius: 18 }}
          onPress={async () => {
            if (!user || busy) return;
            setBusy(true);
            const status = await ensureChatPush(user);
            setBusy(false);
            if (status === 'blocked')
              Alert.alert(ar ? 'فعّل إشعارات رسائل المنافسة' : 'Enable chat notifications', '', [
                { text: ar ? 'إلغاء' : 'Cancel' },
                { text: ar ? 'الإعدادات' : 'Settings', onPress: () => void Linking.openSettings() },
              ]);
            else
              Alert.alert(
                status === 'ready'
                  ? ar
                    ? 'الإذن متاح والجهاز مسجّل لإشعارات المنافسة'
                    : 'Permission granted and device registered'
                  : ar
                    ? 'تعذر تسجيل الجهاز. تحقق من الاتصال وخدمات Google.'
                    : 'Check connection and Google Play services.',
              );
          }}
        >
          <Text style={{ color: ink, fontWeight: '800' }}>
            {ar ? 'فحص إشعارات رسائل المنافسة' : 'Check chat notifications'}
          </Text>
        </GlassPressable>
        {[
          {
            label: ar ? 'إشعارات الدراسة والصوت' : 'Study notifications and sound',
            icon: artwork.bell,
            action: () => void Linking.openSettings(),
          },
          {
            label: ar ? 'الملف الشخصي' : 'Profile',
            icon: artwork.profile,
            action: () => router.push('/profile'),
          },
          {
            label: ar ? 'الرئيسية' : 'Home',
            icon: artwork.homeFilled,
            action: () => router.replace('/'),
          },
        ].map((item) => (
          <GlassPressable
            key={item.label}
            onPress={item.action}
            style={{
              borderRadius: 15,
              padding: 15,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <Image
              source={item.icon}
              style={{
                width: 29,
                height: 29,
                resizeMode: 'contain',
                tintColor: item.icon === artwork.bell ? undefined : ink,
              }}
            />
            <Text style={{ color: ink, fontSize: 15, fontWeight: '800', flex: 1 }}>{item.label}</Text>
            <Text style={{ color: palette.muted, fontSize: 23 }}>‹</Text>
          </GlassPressable>
        ))}
        <GlassPressable
          accessibilityRole="button"
          style={{ padding: 16, borderRadius: 18 }}
          onPress={() =>
            Alert.alert(
              ar ? 'مسح ذاكرة المعلّم؟' : 'Clear tutor memory?',
              ar
                ? 'سيُحذف آخر عشرة طلبات محفوظة من حسابك. يبقى سجل المحادثة المحلي منفصلًا.'
                : 'Remove saved requests across devices. Local chat stays separate.',
              [
                { text: ar ? 'إلغاء' : 'Cancel', style: 'cancel' },
                {
                  text: ar ? 'مسح' : 'Clear',
                  style: 'destructive',
                  onPress: async () => {
                    if (!user || !supabase) return;
                    const { error } = await supabase
                      .from('rafeeq_tutor_memory')
                      .delete()
                      .eq('user_id', user);
                    Alert.alert(
                      error
                        ? ar
                          ? 'تعذر المسح'
                          : 'Could not clear'
                        : ar
                          ? 'تم مسح الذاكرة'
                          : 'Memory cleared',
                    );
                  },
                },
              ],
            )
          }
        >
          <Text style={{ color: ink, fontSize: 16 }}>
            {ar ? 'مسح ذاكرة المعلّم' : 'Clear tutor memory'}
          </Text>
        </GlassPressable>
      </ScrollView>
    </AppSurface>
  );
}
