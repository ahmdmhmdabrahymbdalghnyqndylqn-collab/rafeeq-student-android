import { useCallback, useMemo, useState, type ComponentProps } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { AppSurface, palette } from '../components/AppSurface';
import { useLocale } from '../lib/locale';
import { normalizeStudentPhone, type SupportedCountry } from '../lib/profile-input';
import { supabase } from '../lib/supabase';

type Country = SupportedCountry;
type Track = 'scientific' | 'literary' | 'math';
type Mode = 'sign-in' | 'sign-up';

const countryCopy: Record<Country, { ar: string; en: string }> = {
  EG: { ar: 'مصر', en: 'Egypt' },
  JO: { ar: 'الأردن', en: 'Jordan' },
};

const trackCopy: Record<Track, { ar: string; en: string }> = {
  scientific: { ar: 'علمي', en: 'Scientific' },
  literary: { ar: 'أدبي', en: 'Literary' },
  math: { ar: 'رياضي', en: 'Mathematics' },
};

export default function SignInScreen() {
  const { direction, locale } = useLocale();
  const [mode, setMode] = useState<Mode>('sign-in');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [country, setCountry] = useState<Country>('EG');
  const [track, setTrack] = useState<Track>('scientific');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const textAlign = direction === 'rtl' ? 'right' : 'left';
  const copy = useMemo(
    () =>
      locale === 'ar'
        ? {
            signIn: 'تسجيل الدخول',
            signUp: 'إنشاء حساب الطالب',
            password: 'كلمة المرور',
            name: 'اسم الطالب',
            phone: 'رقم الهاتف',
            country: 'البلد',
            track: 'المسار الدراسي',
            continue: 'متابعة',
            account: 'ليس لديك حساب؟',
            haveAccount: 'لديك حساب بالفعل؟',
            create: 'أنشئ حسابًا',
            login: 'سجّل الدخول',
            phoneHint: country === 'EG' ? '01XXXXXXXXX' : '07XXXXXXXX',
            unavailable: 'الخدمة غير متاحة مؤقتًا. أعد المحاولة بعد قليل.',
            invalid: 'تحقق من الاسم ورقم الهاتف وكلمة المرور. كلمة المرور 8 أحرف على الأقل.',
            confirmationNeeded: 'هذا الرقم يحتاج تأكيدًا قبل أول دخول. أكمل التحقق ثم سجّل الدخول.',
            failure: 'تعذر إتمام العملية. تحقق من البيانات وحاول مجددًا.',
            privacy: 'بياناتك محفوظة بأمان، وتبقى خطتك وتقدمك معك على أي هاتف.',
          }
        : {
            signIn: 'Sign in',
            signUp: 'Create student account',
            password: 'Password',
            name: 'Student name',
            phone: 'Phone number',
            country: 'Country',
            track: 'Study track',
            continue: 'Continue',
            account: 'New to Rafeeq?',
            haveAccount: 'Already have an account?',
            create: 'Create an account',
            login: 'Sign in',
            phoneHint: country === 'EG' ? '01XXXXXXXXX' : '07XXXXXXXX',
            unavailable: 'The service is temporarily unavailable. Please try again shortly.',
            invalid:
              'Check your name, phone number, and password. Passwords need at least 8 characters.',
            confirmationNeeded:
              'This phone number needs confirmation before the first sign-in. Complete verification, then sign in.',
            failure: 'We could not complete that request. Check your details and try again.',
            privacy:
              'Your details are stored securely, so your plan and progress stay with you on every phone.',
          },
    [country, locale],
  );

  const submitPhone = useCallback(async () => {
    const client = supabase;
    const phoneE164 = normalizeStudentPhone(country, phone);
    if (!client || busy) {
      setMessage(copy.unavailable);
      return;
    }
    if (!phoneE164 || password.length < 8 || (mode === 'sign-up' && name.trim().length < 2)) {
      setMessage(copy.invalid);
      return;
    }

    setBusy(true);
    setMessage('');
    try {
      if (mode === 'sign-in') {
        const { error } = await client.auth.signInWithPassword({ phone: phoneE164, password });
        if (error) throw error;
        router.replace('/');
        return;
      }

      const { data, error } = await client.auth.signUp({
        phone: phoneE164,
        password,
        options: {
          data: {
            display_name: name.trim(),
            country_code: country,
            study_track: track,
            phone_e164: phoneE164,
            preferred_locale: locale,
          },
        },
      });
      if (error) throw error;
      if (data.session) {
        router.replace('/');
      } else {
        setMode('sign-in');
        setMessage(copy.confirmationNeeded);
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message.toLowerCase() : '';
      if (detail.includes('invalid login credentials')) {
        setMessage(
          locale === 'ar'
            ? 'رقم الهاتف أو كلمة المرور غير صحيحة. إن لم تنشئ حسابًا بعد، اختر «أنشئ حسابًا». '
            : 'The phone number or password is incorrect. Create an account first if you are new to Rafeeq.',
        );
      } else if (detail.includes('already registered')) {
        setMessage(
          locale === 'ar'
            ? 'هذا الرقم لديه حساب بالفعل. سجّل الدخول بكلمة المرور نفسها.'
            : 'This phone number already has an account. Sign in with the same password.',
        );
      } else if (detail.includes('phone provider') || detail.includes('phone signup')) {
        setMessage(
          locale === 'ar'
            ? 'التسجيل برقم الهاتف قيد التجهيز للحظات. أعد المحاولة قريبًا.'
            : 'Phone registration is being prepared. Please try again shortly.',
        );
      } else {
        setMessage(copy.failure);
      }
    } finally {
      setBusy(false);
    }
  }, [busy, copy, country, locale, mode, name, password, phone, track]);

  return (
    <AppSurface>
      <KeyboardAvoidingView
        behavior={Platform.select({ ios: 'padding', android: 'height' })}
        style={styles.flex}
      >
        <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
          <View style={styles.authHero}>
            <Image
              source={require('../assets/branding/v2/rafeeq-hero-v2.png')}
              style={styles.heroImage}
            />
            <View style={styles.heroShade} />
            <View style={styles.heroContent}>
              <View style={styles.brand}>
                <Image
                  source={require('../assets/branding/v2/rafeeq-green-logo-v3.png')}
                  style={styles.logo}
                />
                <View>
                  <Text style={styles.wordmark}>Rafeeq</Text>
                  <Text style={styles.brandTagline}>
                    {locale === 'ar' ? 'رفيقك في طريق النجاح' : 'Your path to success'}
                  </Text>
                </View>
              </View>
              <Text style={[styles.heroTitle, { textAlign }]}>
                {locale === 'ar' ? 'خطوتك القادمة نحو التفوق' : 'Your next step toward excellence'}
              </Text>
              <Text style={[styles.heroSubtitle, { textAlign }]}>
                {locale === 'ar'
                  ? 'خطط، تعلّم، وتابع إنجازك بثقة.'
                  : 'Plan, learn, and follow your progress with confidence.'}
              </Text>
            </View>
          </View>

          <View style={styles.formCard}>
            <View style={styles.heading}>
              <Text style={[styles.title, { textAlign }]}>
                {mode === 'sign-in' ? copy.signIn : copy.signUp}
              </Text>
              <Text style={[styles.subtitle, { textAlign }]}>
                {locale === 'ar'
                  ? 'رقمك وكلمة مرورك يحفظان خطتك وتقدمك على أي هاتف.'
                  : 'Your phone number and password keep your plan and progress on every phone.'}
              </Text>
            </View>

            {mode === 'sign-up' ? (
              <>
                <Field
                  label={copy.name}
                  value={name}
                  onChangeText={setName}
                  textAlign={textAlign}
                  autoComplete="name"
                />
                <Text style={[styles.label, { textAlign }]}>{copy.country}</Text>
                <View style={styles.choiceRow}>
                  {(['EG', 'JO'] as const).map((value) => (
                    <Choice
                      key={value}
                      active={country === value}
                      label={countryCopy[value][locale]}
                      onPress={() => setCountry(value)}
                    />
                  ))}
                </View>
                <Text style={[styles.label, { textAlign }]}>{copy.track}</Text>
                <View style={styles.choiceRow}>
                  {(['scientific', 'literary', 'math'] as const).map((value) => (
                    <Choice
                      key={value}
                      active={track === value}
                      label={trackCopy[value][locale]}
                      onPress={() => setTrack(value)}
                    />
                  ))}
                </View>
              </>
            ) : null}

            <Field
              label={copy.phone}
              value={phone}
              onChangeText={setPhone}
              textAlign="left"
              autoComplete="tel"
              keyboardType="phone-pad"
              placeholder={copy.phoneHint}
            />
            {mode === 'sign-up' ? (
              <Text style={[styles.privacy, { textAlign }]}>{copy.privacy}</Text>
            ) : null}
            <Field
              label={copy.password}
              value={password}
              onChangeText={setPassword}
              textAlign="left"
              autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
              secureTextEntry
              placeholder={locale === 'ar' ? '8 أحرف أو أكثر' : '8 characters or more'}
            />
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => void submitPhone()}
              style={[styles.primary, busy && styles.disabled]}
            >
              {busy ? (
                <ActivityIndicator color={palette.white} />
              ) : (
                <Text style={styles.primaryText}>{copy.continue}</Text>
              )}
            </Pressable>
            {message ? (
              <Text accessibilityRole="alert" style={[styles.message, { textAlign }]}>
                {message}
              </Text>
            ) : null}
            <View style={styles.switchRow}>
              <Text style={styles.switchText}>
                {mode === 'sign-in' ? copy.account : copy.haveAccount}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setMessage('');
                  setMode((current) => (current === 'sign-in' ? 'sign-up' : 'sign-in'));
                }}
              >
                <Text style={styles.switchAction}>
                  {mode === 'sign-in' ? copy.create : copy.login}
                </Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </AppSurface>
  );
}

function Field({
  label,
  textAlign,
  ...props
}: { label: string; textAlign: 'left' | 'right' } & ComponentProps<typeof TextInput>) {
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { textAlign }]}>{label}</Text>
      <TextInput
        {...props}
        accessibilityLabel={label}
        placeholderTextColor={palette.muted}
        style={[styles.input, { textAlign }]}
      />
    </View>
  );
}

function Choice({
  active,
  label,
  onPress,
}: {
  active: boolean;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.choice, active && styles.choiceActive]}
    >
      <Text style={[styles.choiceText, active && styles.choiceTextActive]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  page: { padding: 18, paddingBottom: 40, gap: 18 },
  authHero: {
    minHeight: 218,
    borderRadius: 30,
    overflow: 'hidden',
    backgroundColor: palette.forest,
    shadowColor: palette.forest,
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 6,
  },
  heroImage: { position: 'absolute', width: '100%', height: '100%' },
  heroShade: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0, 36, 31, 0.26)',
  },
  heroContent: { flex: 1, justifyContent: 'space-between', padding: 21 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 49, height: 49, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.94)' },
  wordmark: { fontSize: 25, color: palette.white, fontWeight: '900', letterSpacing: -0.4 },
  brandTagline: { color: '#D4FFF0', fontSize: 11, fontWeight: '700', marginTop: -2 },
  heroTitle: {
    color: palette.white,
    fontSize: 27,
    fontWeight: '900',
    lineHeight: 35,
    maxWidth: '78%',
  },
  heroSubtitle: { color: '#D4FFF0', fontSize: 13, lineHeight: 20, maxWidth: '75%' },
  formCard: {
    backgroundColor: palette.white,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: '#E4F1EB',
    padding: 18,
    gap: 13,
    shadowColor: palette.forest,
    shadowOpacity: 0.08,
    shadowRadius: 15,
    elevation: 2,
  },
  heading: { gap: 6, marginBottom: 2 },
  title: { color: palette.navy, fontWeight: '900', fontSize: 27 },
  subtitle: { color: palette.muted, lineHeight: 21 },
  field: { gap: 7 },
  label: { color: palette.ink, fontWeight: '800', fontSize: 14 },
  input: {
    minHeight: 54,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: palette.border,
    backgroundColor: '#F8FCFA',
    color: palette.ink,
    paddingHorizontal: 15,
    fontSize: 16,
  },
  choiceRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  choice: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: palette.border,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  choiceActive: { backgroundColor: palette.blue, borderColor: palette.blue },
  choiceText: { color: palette.ink, fontWeight: '700' },
  choiceTextActive: { color: palette.white },
  privacy: { color: palette.muted, lineHeight: 18, fontSize: 12, marginTop: -2 },
  primary: {
    minHeight: 55,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.forest,
    marginTop: 5,
    shadowColor: palette.forest,
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 3,
  },
  primaryText: { color: palette.white, fontWeight: '900', fontSize: 16 },
  disabled: { opacity: 0.55 },
  message: {
    color: '#8E3434',
    backgroundColor: '#FFF3F3',
    padding: 12,
    borderRadius: 13,
    lineHeight: 20,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 7,
    marginTop: 5,
  },
  switchText: { color: palette.muted },
  switchAction: { color: palette.blue, fontWeight: '900' },
});

