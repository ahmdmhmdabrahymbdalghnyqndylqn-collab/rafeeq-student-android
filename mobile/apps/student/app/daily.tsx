import {TapTarget as Pressable} from '../components/TapTarget';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  ScrollView,
  View,
  Image,
  StyleSheet,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Text, TextInput } from '../components/Typography';
import { AppSurface, GlassPanel } from '../components/AppSurface';
import { artwork, JewelButton, TitleBar } from '../components/Premium';
import { useLocale } from '../lib/locale';
import { useAppearance } from '../lib/appearance';
import { useAuth } from '../lib/auth';
import { validatedTrack, profileTrack, questionsFor, submitDaily } from '../lib/daily';
import {
  dailyHistory,
  dailyProgress,
  isCorrect,
  localDay,
  type DailyAttempt,
} from '../lib/daily-history';
import { trackNames, type DailyTrack } from '../lib/daily-questions';
import { dailyReminder, setDailyReminder, validTime } from '../lib/daily-reminders';

export default function DailyScreen() {
  const { session } = useAuth();
  const [day, setDay] = useState(localDay);
  useEffect(() => {
    const check = () => setDay(localDay());
    const interval = setInterval(check, 15000);
    const sub = AppState.addEventListener('change', check);
    return () => {
      clearInterval(interval);
      sub.remove();
    };
  }, []);
  const user = session?.user.id;
  return user ? (
    <Daily key={user + day} day={day} user={user} />
  ) : (
    <AppSurface>
      <ActivityIndicator />
    </AppSurface>
  );
}

function Daily({ day, user }: { day: string; user: string }) {
  const { locale, french } = useLocale();
  const lang = french ? 'fr' : locale,
    ar = lang === 'ar';
  const t = (a: string, e: string, f: string) => (ar ? a : french ? f : e);
  const { dark } = useAppearance();
  const ink = dark ? '#FFFAF0' : '#382615',
    gold = dark ? '#F6CE90' : '#77501F';
  const text = {
    color: ink,
    textAlign: ar ? ('right' as const) : ('left' as const),
    fontSize: 15,
    lineHeight: 24,
  };
  const heading = { ...text, fontWeight: '800' as const, fontSize: 18, lineHeight: 29 };
  const [track, setTrack] = useState<DailyTrack | null>(null);
  const [history, setHistory] = useState<DailyAttempt[]>([]);
  const [loading, setLoading] = useState(true);
  const draftKey = 'rafeeq.daily.selection.' + user;
  const [choice, setChoice] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [time, setTime] = useState('18:00');
  const [enabled, setEnabled] = useState('');
  const [reminderError, setReminderError] = useState(false);
  const { notebook } = useLocalSearchParams<{ notebook?: string }>();
  const [review, setReview] = useState(notebook === '1');
  useEffect(() => {
    let live = true;
    void Promise.all([
      profileTrack(user),
      dailyHistory(user),
      dailyReminder(user),
      AsyncStorage.getItem(draftKey),
    ])
      .then(([value, h, pref, raw]) => {
        if (!live) return;
        const draft = raw ? JSON.parse(raw) : null;
        const resolved =
          h.find((a) => a.day === day)?.track ??
          value ??
          (draft?.day === day ? validatedTrack(draft.track) : null);
        setTrack(resolved);
        if (
          draft?.day === day &&
          draft.track === resolved &&
          Number.isInteger(draft.choice) &&
          draft.choice >= 0 &&
          draft.choice < 4
        )
          setChoice(draft.choice);
        setHistory(h);
        if (pref) {
          setTime(pref.time);
          setEnabled(pref.time);
        }
      })
      .catch(() => {
        if (live) setError(true);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [user, day, draftKey]);
  const current = history.find((a) => a.day === day);
  const q = current?.questions[lang] ?? (track ? questionsFor(user, track, day)[lang] : null);
  const progress = dailyProgress(history, day);
  const mistakes = history.filter((a) => !isCorrect(a));
  const confirm = async () => {
    if (!track || current || choice === undefined || busy) return;
    setBusy(true);
    setError(false);
    try {
      const saved = await submitDaily(user, track, day, choice);
      setHistory((old) => [saved, ...old.filter((a) => a.day !== saved.day)]);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  const reminder = async (value: string | null) => {
    setBusy(true);
    setReminderError(false);
    try {
      await setDailyReminder(user, value, lang);
      setEnabled(value ?? '');
    } catch {
      setReminderError(true);
      setEnabled((await dailyReminder(user).catch(() => null))?.time ?? '');
    } finally {
      setBusy(false);
    }
  };
  const notebookLabel = t('دفتر أخطائي', 'Mistake notebook', 'Carnet d’erreurs');
  const answer = (a: DailyAttempt) => {
    const question = a.questions[lang];
    return (
      <View style={{ gap: 6 }}>
        {!isCorrect(a) && (
          <Text style={text}>
            {t('اختيارك', 'Your choice', 'Ton choix')} · {question.options[a.selected]}
          </Text>
        )}
        <Text style={[text, { color: dark ? '#A9EDBC' : '#185338', fontWeight: '800' }]}>
          ✓ {question.options[question.correct]}
        </Text>
        <Text selectable style={text}>
          {question.explanation}
        </Text>
        <Text style={[text, { fontSize: 12, color: gold }]}>
          {t('تمرين أصلي من رفيق', 'Original Rafeeq exercise', 'Exercice original de Rafeeq')}
        </Text>
      </View>
    );
  };
  const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)'));
  return (
    <AppSurface>
      <View style={{ flex: 1, paddingHorizontal: 14 }}>
        <TitleBar
          title={review ? notebookLabel : t('سؤال اليوم', 'Daily challenge', 'Défi du jour')}
          onBack={() => (review ? setReview(false) : back())}
        />
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: 14, paddingVertical: 14, paddingBottom: 60 }}
        >
          {error && (
            <Text accessibilityRole="alert" style={text}>
              {t(
                'تعذر حفظ التقدم أو تحميله. حاول مجددًا.',
                'Could not save or load progress. Try again.',
                'Impossible de lire ou enregistrer la progression. Réessaie.',
              )}
            </Text>
          )}
          {loading ? (
            <ActivityIndicator color={gold} />
          ) : review ? (
            mistakes.length ? (
              mistakes.map((a) => (
                <GlassPanel key={a.day} style={s.card}>
                  <Text style={[text, { color: gold }]}>
                    {a.day} · {a.questions[lang].subject}
                  </Text>
                  <Text style={heading}>{a.questions[lang].prompt}</Text>
                  {answer(a)}
                </GlassPanel>
              ))
            ) : (
              <Text style={text}>
                {t('لا أخطاء حتى الآن', 'No mistakes yet', 'Aucune erreur pour le moment')}
              </Text>
            )
          ) : (
            <>
              {!track || !q ? (
                <GlassPanel style={s.card}>
                  <Text style={heading}>
                    {t(
                      'تعذّر تأكيد مسارك. ما مسارك الدراسي؟',
                      'We could not verify your track. Which one do you study?',
                      'Filière non confirmée. Quelle est ta filière ?',
                    )}
                  </Text>
                  {(['literary', 'scientific', 'math'] as const).map((value) => (
                    <JewelButton
                      key={value}
                      label={trackNames[value][lang]}
                      onPress={() => {
                        setTrack(value);
                        void AsyncStorage.setItem(
                          draftKey,
                          JSON.stringify({ day, track: value }),
                        ).catch(() => undefined);
                      }}
                    />
                  ))}
                </GlassPanel>
              ) : (
                <GlassPanel style={s.card}>
                  <Text style={[text, { color: gold, fontWeight: '700' }]}>
                    {trackNames[track][lang]} · {q.subject} · {day}
                  </Text>
                  <Text selectable style={heading}>
                    {q.prompt}
                  </Text>
                  {q.options.map((option, i) => {
                    const chosen = (current?.selected ?? choice) === i;
                    const right = current && q.correct === i;
                    return (
                      <Pressable
                        key={i}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: chosen, disabled: !!current || busy }}
                        disabled={!!current || busy}
                        onPress={() => {
                          setChoice(i);
                          void AsyncStorage.setItem(
                            draftKey,
                            JSON.stringify({ day, track, choice: i }),
                          ).catch(() => undefined);
                        }}
                        style={[
                          s.option,
                          {
                            flexDirection: ar ? 'row-reverse' : 'row',
                            backgroundColor: right
                              ? dark
                                ? '#18472D'
                                : '#E3F7E6'
                              : chosen
                                ? dark
                                  ? '#62431E'
                                  : '#FFE3AC'
                                : dark
                                  ? '#281D16A0'
                                  : '#FFFFFF88',
                            borderColor: right
                              ? '#419460'
                              : chosen
                                ? gold
                                : dark
                                  ? '#967456'
                                  : '#E3D1B8',
                          },
                        ]}
                      >
                        <Text style={{ fontWeight: '800', color: gold, fontSize: 17 }}>
                          {right ? '✓' : current && chosen ? '×' : (ar ? 'أبجد' : 'ABCD')[i]}
                        </Text>
                        <Text style={[text, { flex: 1 }]}>{option}</Text>
                      </Pressable>
                    );
                  })}
                  {current ? (
                    <View accessibilityLiveRegion="polite" style={{ gap: 8 }}>
                      <Text style={heading}>
                        {isCorrect(current)
                          ? t('إجابة صحيحة', 'Correct', 'Bonne réponse') +
                            '   +' +
                            (progress.current === 3 ? 50 : 20)
                          : t(
                              'حُفظ السؤال في دفتر أخطائك',
                              'Saved to your mistake notebook',
                              'Ajouté au carnet d’erreurs',
                            )}
                      </Text>
                      {answer(current)}
                    </View>
                  ) : (
                    <>
                      <Text style={text}>
                        {t(
                          'محاولة واحدة اليوم · 20 نقطة للإجابة الصحيحة',
                          'One attempt today · 20 points for a correct answer',
                          'Un essai par jour · 20 points par bonne réponse',
                        )}
                      </Text>
                      <JewelButton
                        label={t('تأكيد الإجابة', 'Confirm answer', 'Valider')}
                        disabled={choice === undefined || busy}
                        onPress={() => void confirm()}
                      />
                    </>
                  )}
                </GlassPanel>
              )}
              <GlassPanel style={s.card}>
                <View
                  style={{
                    flexDirection: ar ? 'row-reverse' : 'row',
                    gap: 10,
                    alignItems: 'center',
                  }}
                >
                  <Image
                    source={artwork.flame}
                    style={{ width: 36, height: 36 }}
                    resizeMode="contain"
                  />
                  <Text style={[heading, { flex: 1 }]}>
                    {t(
                      'أيام الحل الصحيح المتتالية',
                      'Correct streak in days',
                      'Jours de réussite consécutifs',
                    )}{' '}
                    · {progress.current}
                  </Text>
                </View>
                <Text style={text}>
                  {t('أفضل سلسلة', 'Best streak', 'Record')} · {progress.best}{' '}
                  {t('نقاط التحدي', 'Challenge points', 'Points du défi')} · {progress.points}
                </Text>
                <View style={{ flexDirection: ar ? 'row-reverse' : 'row', gap: 5 }}>
                  {[
                    [3, '+30'],
                    [7, '🏅'],
                    [15, '👓'],
                    [30, '👑'],
                  ].map(([goal, label]) => (
                    <View
                      key={goal}
                      style={{
                        flex: 1,
                        alignItems: 'center',
                        borderRadius: 14,
                        paddingVertical: 9,
                        backgroundColor: progress.best >= Number(goal) ? '#D5983966' : '#A58D6926',
                      }}
                    >
                      <Text style={{ color: ink, fontSize: 21, fontWeight: '800' }}>{label}</Text>
                      <Text style={{ color: gold }}>
                        {progress.best >= Number(goal) ? '✓ ' : ''}
                        {goal}
                      </Text>
                    </View>
                  ))}
                </View>
                <JewelButton
                  label={notebookLabel + ' · ' + mistakes.length}
                  onPress={() => setReview(true)}
                />
              </GlassPanel>
              <GlassPanel style={s.card}>
                <Text style={heading}>
                  {t('تذكير اختياري', 'Optional reminder', 'Rappel facultatif')} ·{' '}
                  {enabled || t('متوقف', 'Off', 'Désactivé')}
                </Text>
                <Text style={text}>
                  {t(
                    'تذكير صامت إذا لم تُجب بعد، بالتوقيت المحلي.',
                    'One silent reminder if unanswered, in local time.',
                    'Un rappel silencieux sans réponse, à l’heure locale.',
                  )}
                </Text>
                <TextInput
                  value={time}
                  onChangeText={(v) =>
                    setTime(v.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632)))
                  }
                  accessibilityLabel={t('وقت التذكير', 'Reminder time', 'Heure du rappel')}
                  placeholder="HH:MM"
                  maxLength={5}
                  style={[
                    s.option,
                    { color: ink, textAlign: 'center', fontSize: 18, borderColor: gold },
                  ]}
                />
                {!validTime(time) && (
                  <Text style={text}>{t('مثال', 'Example', 'Exemple')} 18:30</Text>
                )}
                {reminderError && (
                  <Text accessibilityRole="alert" style={text}>
                    {t(
                      'تحقق من إذن الإشعارات ثم حاول مجددًا.',
                      'Check notification permission and retry.',
                      'Vérifie les autorisations puis réessaie.',
                    )}
                  </Text>
                )}
                {time !== enabled && (
                  <JewelButton
                    label={t('حفظ التذكير', 'Save reminder', 'Enregistrer le rappel')}
                    disabled={busy || !validTime(time)}
                    onPress={() => void reminder(time)}
                  />
                )}
                {!!enabled && (
                  <JewelButton
                    label={t('إيقاف التذكير', 'Turn off reminder', 'Désactiver le rappel')}
                    disabled={busy}
                    onPress={() => void reminder(null)}
                  />
                )}
              </GlassPanel>
            </>
          )}
        </ScrollView>
      </View>
    </AppSurface>
  );
}
const s = StyleSheet.create({
  card: { padding: 16, gap: 12, borderRadius: 24 },
  option: {
    gap: 12,
    alignItems: 'center',
    minHeight: 48,
    paddingVertical: 10,
    paddingHorizontal: 15,
    borderWidth: 1,
    borderRadius: 15,
  },
});
