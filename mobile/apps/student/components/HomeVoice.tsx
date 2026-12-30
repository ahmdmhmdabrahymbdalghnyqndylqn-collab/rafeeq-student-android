import { useEffect, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  View,
  Linking,
  ScrollView,
  Animated,
  DeviceEventEmitter,
  StyleSheet,
  AppState,
  Image,
} from 'react-native';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Speech from 'expo-speech';
import { useAuth } from '../lib/auth';
import { useAppearance } from '../lib/appearance';
import { useLocale } from '../lib/locale';
import { useFeedback, reduceSystem } from '../lib/feedback';
import { Text } from './Typography';
import { PearlBot } from './PearlBot';
import { useVoiceSession } from '../lib/voice-session';
import {
  TEACHER_API_URL,
  accountReply,
  resumeStudy,
  rememberStudy,
  fetchPoints,
} from '../lib/assistant';
import { teacherPrompt } from '../lib/exam-colors';
import { visionFrames } from '../lib/vision';
import { supabase } from '../lib/supabase';
import { createStudyTask, loadStudyTasks, type NewStudyTask } from '../lib/study-plan';
import { rewardScore } from '../lib/rewards';
import {
  clean,
  voiceTool,
  scheduleAction,
  requestsSchedule,
  schedulePreview,
  parseSchedule,
  type ScheduleDraft,
  type Language,
} from '../lib/live-commands';

export function LiveVoiceHost() {
  const { session } = useAuth(),
    { locale } = useLocale();
  const id = session?.user.id ?? '';
  return id ? <SessionHost key={id} id={id} ar={locale === 'ar'} /> : null;
}
function SessionHost({ id, ar }: { id: string; ar: boolean }) {
  const [owner, setOwner] = useState('');
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('rafeeq.live.open', () => setOwner(id));
    return () => sub.remove();
  }, [id]);

  return owner && owner === id ? <HomeVoice ar={ar} close={() => setOwner('')} /> : null;
}
type Prefs = { language: string; rate: number; voice?: string };
type Attachment = { uri: string; name: string; mimeType?: string };
export function HomeVoice({ ar, close }: { ar: boolean; close: () => void }) {
  const { session } = useAuth(),
    { french } = useLocale(),
    { dark, toggle: theme } = useAppearance(),
    { motion } = useFeedback();
  const user = session?.user,
    id = user?.id ?? '';
  const key = 'voice.live.' + id;
  const [prefs, setPrefs] = useState<Prefs>({
    language: french ? 'fr-FR' : ar ? 'ar-JO' : 'en-US',
    rate: 1,
  });
  const [voices, setVoices] = useState<Speech.Voice[]>([]);
  const [loaded, setLoaded] = useState(false),
    [settings, setSettings] = useState(false),
    [mini, setMini] = useState(false),
    [blocked, setBlocked] = useState(false),
    [quiet, setQuiet] = useState(true);
  const [question, setQuestion] = useState(''),
    [answer, setAnswer] = useState(''),
    [sending, setSending] = useState(false);
  const previous = useRef(''),
    active = useRef(true),
    controller = useRef<AbortController | null>(null);
  const schedule = useRef<ScheduleDraft | null>(null),
    ready = useRef<NewStudyTask | null>(null),
    exam = useRef('');
  const [level] = useState(() => new Animated.Value(0)),
    [arrival] = useState(() => new Animated.Value(0));
  const lang = prefs.language.split('-')[0] as Language;
  const t = (a: string, e: string, f: string) => ({ ar: a, en: e, fr: f })[lang];
  const ink = dark ? '#FFF7EA' : '#382713',
    gold = dark ? '#F4CC8B' : '#815428',
    panel = dark ? '#362619F7' : '#FFF9F0F7';
  const abort = () => {
    controller.current?.abort();
    controller.current = null;
    setSending(false);
  };
  const { phase, start, toggle, cancel, speak, record } = useVoiceSession({
    ar: lang === 'ar',
    french: lang === 'fr',
    ...prefs,
    token: session?.access_token,
    partial: setQuestion,
    final: (q) => {
      setQuestion(q);
      void respond(q);
    },
    error: (msg, denied) => {
      setBlocked(denied);
      if (msg) setAnswer(msg);
    },
    volume: (n) => {
      if (motion && !quiet)
        Animated.timing(level, { toValue: n, duration: 95, useNativeDriver: true }).start();
    },
    pause: abort,
  });
  function pause() {
    abort();
    cancel();
  }
  function end() {
    active.current = false;
    pause();
    close();
  }
  function save(next: Prefs) {
    setPrefs(next);
    void AsyncStorage.setItem(key, JSON.stringify(next)).catch(() => undefined);
  }
  useEffect(() => {
    active.current = true;
    void reduceSystem().then(setQuiet);
    void AsyncStorage.getItem(key)
      .then((raw) => {
        if (raw && active.current) {
          const p = JSON.parse(raw);
          if (
            ['ar-JO', 'ar-PS', 'ar-EG', 'en-US', 'fr-FR'].includes(p.language) &&
            [0.8, 1, 1.2].includes(p.rate)
          )
            setPrefs(p);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active.current) setLoaded(true);
      });
    const open = DeviceEventEmitter.addListener('rafeeq.live.open', () => setMini(false));
    return () => {
      active.current = false;
      controller.current?.abort();
      open.remove();
    };
  }, [key]);
  useEffect(() => {
    if (!loaded) return;
    Animated.timing(arrival, {
      toValue: 1,
      duration: motion && !quiet ? 210 : 0,
      useNativeDriver: true,
    }).start();
  }, [loaded, arrival, motion, quiet]);
  const started = useRef(false);
  useEffect(() => {
    if (loaded && !started.current) {
      started.current = true;
      void start();
    }
  }, [loaded, start]);
  async function respond(input: string, file?: Attachment) {
    if (controller.current) return;
    const ac = new AbortController();
    controller.current = ac;
    setSending(true);
    setAnswer('');
    const current = () => active.current && controller.current === ac && !ac.signal.aborted;
    const timeout = setTimeout(() => ac.abort(), 40000);
    const say = (text: string) => {
      if (current()) {
        previous.current = text;
        setAnswer(text);
        speak(text);
      }
    };
    const q = clean(input),
      nonce = String(new Date().getTime());
    try {
      if (!file) {
        if (/^(انهاء|اغلق الصوت|وقف الصوت|end call|stop listening|ferme la session)$/.test(q)) {
          end();
          return;
        }
        if (schedule.current || requestsSchedule(q)) {
          const action = scheduleAction(q, !!ready.current);
          const task = ready.current;
          ready.current = null;
          if (action === 'cancel') {
            schedule.current = null;
            say(t('ألغيت الطلب.', 'Cancelled.', 'Annulé.'));
            return;
          }
          if (task && action === 'save') {
            schedule.current = null;
            const tasks = await loadStudyTasks();
            if (!current()) return;
            if (
              Date.parse(task.startsAt) <= new Date().getTime() ||
              tasks.some(
                (x) =>
                  Date.parse(x.startsAt) < Date.parse(task.endsAt) &&
                  Date.parse(x.endsAt) > Date.parse(task.startsAt),
              )
            ) {
              say(
                t(
                  'الموعد غير متاح، اختر وقتًا آخر.',
                  'Time unavailable. Try again.',
                  'Créneau indisponible.',
                ),
              );
              return;
            }
            await createStudyTask(task, String(user?.user_metadata?.display_name ?? ''));
            say(t('حفظت جلسة ', 'Scheduled ', 'Séance enregistrée · ') + task.subject);
            return;
          }
          schedule.current = parseSchedule(q, schedule.current ?? {});
          const preview = schedulePreview(schedule.current, lang);
          ready.current = preview.task ?? null;
          say(preview.reply);
          return;
        }
        if (/^(لا|الغ|cancel|non|annule)$/.test(q) && exam.current) {
          exam.current = '';
          say(t('تمام.', 'OK.', 'D’accord.'));
          return;
        }
        const tool = voiceTool(input, !!exam.current);
        if (tool === 'ask') {
          exam.current = (exam.current + ' ' + input).trim();
          say(t('امتحان قصير أم طويل؟', 'Short or long exam?', 'Examen court ou long ?'));
          return;
        }
        if (tool) {
          end();
          router.navigate({
            pathname: '/(tabs)/teacher',
            params: { tool, q: (exam.current + ' ' + input).trim(), nonce },
          });
          return;
        }
        if (
          /^(?:افتح |شغل |فعل |حول )?(?:الوضع |المظهر )?(?:ليلي|الليلي|نهاري|النهاري|الداكن|الفاتح|dark mode|light mode|mode sombre|mode clair)$/.test(
            q,
          )
        ) {
          if (dark !== /ليل|داكن|dark|sombre/.test(q)) theme();
          say(t('تم.', 'Done.', 'Terminé.'));
          return;
        }
        if (/الرئيسية|go home|accueil/.test(q)) {
          end();
          router.navigate('/(tabs)');
          return;
        }
        if (/افتح جدولي|open planner|ouvre le planning/.test(q)) {
          end();
          router.navigate('/(tabs)/planner');
          return;
        }
        const book = input.match(
          /(?:افتح|هات|اعرض)(?: لي|لي)? (?:المكتبة|كتاب|الكتاب)|open (?:the )?(?:book|library)|ouvre (?:le livre|la bibliothèque)/i,
        );
        if (book) {
          end();
          router.navigate({
            pathname: '/(tabs)/library',
            params: { book: input.slice((book.index ?? 0) + book[0].length).trim(), nonce },
          });
          return;
        }
        if (
          /افتح المنافسة|نافس |تحدى |اتحدى |العب مع |open competition|challenge |défie /.test(q)
        ) {
          const name = q
            .split(/(?: مع |نافس |تحدى |challenge |défie )/)
            .at(1)
            ?.replace(/^صديقي /, '');
          let peer = '';
          if (name) {
            const { data, error } = await supabase!.rpc('rafeeq_chat_contacts');
            if (!current()) return;
            if (error) throw error;
            const matches = (data ?? []).filter(
              (x: { display_name: string }) => clean(x.display_name || '') === name,
            );
            if (matches.length !== 1) {
              say(
                t(
                  'قل الاسم الكامل كما في المحادثة.',
                  'Say the full contact name.',
                  'Dites le nom complet.',
                ),
              );
              return;
            }
            peer = matches[0].peer_id;
          }
          end();
          router.navigate({
            pathname: '/(tabs)/competition',
            params: { peer, notification: nonce },
          });
          return;
        }
        if (/انجازاتي|نقاط الانجاز|my achievements|mes progrès/.test(q)) {
          const tasks = await loadStudyTasks();
          if (!current()) return;
          const score = await rewardScore(
            id,
            tasks.filter((x) => x.completed).map((x) => x.id),
          );
          say(t('نقاط إنجازاتك ', 'Achievement points ', 'Points de progression ') + score);
          return;
        }
        if (/امس|امبارح|مبارح|yesterday|hier|mon planning/.test(q)) {
          const day = new Date();
          if (!q.includes('mon planning')) day.setDate(day.getDate() - 1);
          const tasks = (await loadStudyTasks()).filter(
            (x) =>
              new Date(x.startsAt).toDateString() === day.toDateString() &&
              (x.completed || q.includes('mon planning')),
          );
          say(
            tasks
              .map(
                (x) =>
                  x.subject +
                  ' ' +
                  x.title +
                  ' ' +
                  new Date(x.startsAt).toLocaleTimeString(lang, {
                    hour: '2-digit',
                    minute: '2-digit',
                  }),
              )
              .join('، ') ||
              t('لا توجد جلسات مسجلة.', 'No sessions recorded.', 'Aucune séance enregistrée.'),
          );
          return;
        }
        if (lang === 'fr' && /mes points|mes victoires/.test(q)) {
          const p = await fetchPoints();
          say(p ? p.points + ' points, ' + p.wins + ' victoires.' : 'Points indisponibles.');
          return;
        }
        const local =
          lang === 'fr' ? null : await accountReply(input, lang === 'ar', user, previous.current);
        if (local) {
          say(local);
          return;
        }
      }
      const repeat =
        /^(عيد|اعد|اشرح اكثر|اشرح ابسط|اشرح تاني|explain again|explain more|réexplique|وضح|كمل|continue|why|ليش)/.test(
          q,
        );
      const prompt =
        repeat && previous.current
          ? input + '\n' + JSON.stringify(previous.current.slice(0, 750))
          : await resumeStudy(input, id);
      if (!current()) return;
      const message =
        lang === 'fr' ? 'Réponds en français.\n' + prompt : teacherPrompt(prompt, lang, false);
      let path = '/chat',
        body: FormData | string = JSON.stringify({ message, locale: lang, spoken: true });
      if (file?.mimeType === 'application/pdf') {
        path = '/chat-attachment';
        body = new FormData();
        body.append('file', { ...file, type: file.mimeType } as unknown as Blob);
        body.append('message', message);
        body.append('locale', lang);
      } else if (file) {
        path = '/vision';
        body = JSON.stringify({
          message,
          locale: lang,
          frames: await visionFrames(file.uri, file.mimeType?.startsWith('video/') ?? false),
        });
      }
      const res = await fetch(TEACHER_API_URL + path, {
        method: 'POST',
        signal: ac.signal,
        headers: {
          ...(typeof body === 'string' ? { 'content-type': 'application/json' } : {}),
          Authorization: 'Bearer ' + session?.access_token,
        },
        body,
      });
      if (!res.ok) throw Error();
      const data = await res.json();
      if (typeof data.answer !== 'string' || !data.answer.trim()) throw Error();
      if (current() && !file) void rememberStudy(id, input);
      say(data.answer.replace(/[*#`]/g, ''));
    } catch {
      if (active.current && controller.current === ac) {
        cancel();
        setAnswer(
          t(
            'تعذر إكمال الطلب. تحقق قبل إعادة المحاولة.',
            'Could not finish. Check before retrying.',
            'Échec. Vérifiez avant de réessayer.',
          ),
        );
      }
    } finally {
      clearTimeout(timeout);
      if (controller.current === ac) {
        controller.current = null;
        setSending(false);
      }
    }
  }
  async function attach(camera: boolean) {
    pause();
    try {
      let file: Attachment;
      if (camera) {
        const picker = await import('expo-image-picker');
        const permission = await picker.requestCameraPermissionsAsync();
        if (!active.current) return;
        if (!permission.granted) {
          setBlocked(!permission.canAskAgain);
          setAnswer(
            t('اسمح بالكاميرا للتصوير.', 'Camera permission required.', 'Autorisez la caméra.'),
          );
          return;
        }
        const capture = await picker.launchCameraAsync({ quality: 0.75, mediaTypes: ['images'] });
        if (capture.canceled) return;
        file = { uri: capture.assets[0].uri, name: 'photo.jpg', mimeType: 'image/jpeg' };
      } else {
        const picker = await import('expo-document-picker');
        const doc = await picker.getDocumentAsync({
          type: ['application/pdf', 'image/*', 'video/*'],
          copyToCacheDirectory: true,
        });
        if (doc.canceled) return;
        file = doc.assets[0];
      }
      if (!active.current || AppState.currentState === 'background') return;
      const prompt = t(
        'اشرح ما يظهر في المرفق باختصار.',
        'Briefly explain the attachment.',
        'Explique brièvement la pièce jointe.',
      );
      setQuestion(prompt);
      await respond(prompt, file);
    } catch {
      if (active.current)
        setAnswer(t('تعذر فتح الملف.', 'Cannot open file.', 'Fichier indisponible.'));
    }
  }
  const row = {
    flexDirection: 'row' as const,
    flexWrap: 'wrap' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: 6,
  };
  const finish = t('إنهاء', 'End', 'Fin');
  if (mini)
    return (
      <View
        style={{
          ...row,
          position: 'absolute',
          zIndex: 900,
          elevation: 10,
          right: 12,
          bottom: 114,
          backgroundColor: panel,
          borderRadius: 42,
          padding: 5,
          borderColor: gold,
          borderWidth: 1,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Rafeeq Live"
          onPress={() => setMini(false)}
        >
          <PearlBot size={56} mood={phase} />
        </Pressable>
        {
          <VoiceButton
            key={phase === 'idle' ? '▶' : 'Ⅱ'}
            label={phase === 'idle' ? '▶' : 'Ⅱ'}
            press={phase === 'idle' ? toggle : pause}
            selected={false}
            colors={{ dark, panel, ink, gold }}
          />
        }
        {
          <VoiceButton
            key={finish}
            label={finish}
            press={end}
            selected={false}
            colors={{ dark, panel, ink, gold }}
          />
        }
      </View>
    );
  const status = sending
    ? t('لحظة…', 'One moment…', 'Un instant…')
    : phase === 'starting' ? t('بفتح الميكروفون…','Starting microphone…','Ouverture du micro…')
    : phase === 'processing' ? t('بفهم سؤالك…','Processing…','Traitement…')
    : phase === 'listening'
      ? t('سامعك…', 'Listening…', 'Je vous écoute…')
      : phase === 'speaking'
        ? t('اضغط للمقاطعة', 'Tap to interrupt', 'Touchez pour interrompre')
        : phase === 'recording'
          ? t('اضغط لإرسال التسجيل', 'Tap to send', 'Touchez pour envoyer')
          : t('اضغط للتحدث', 'Tap to speak', 'Touchez pour parler');
  return (
    <Modal
      transparent
      visible
      animationType={motion && !quiet ? 'fade' : 'none'}
      onRequestClose={end}
    >
      <View
        style={{
          flex: 1,
          justifyContent: 'center',
          padding: 14,
          backgroundColor: dark ? '#160B04C9' : '#48342180',
        }}
      >
        <View
          style={{
            maxHeight: '92%',
            alignSelf: 'center',
            width: '100%',
            maxWidth: 500,
            borderRadius: 34,
            borderWidth: 1.5,
            borderColor: '#FFEBD0DC',
            backgroundColor: panel,
            padding: 14,
            gap: 12,
            elevation: 14,
          }}
        >
          <View style={{ ...row, justifyContent: 'space-between' }}>
            {
              <VoiceButton
                key={t('تصغير', 'Minimize', 'Réduire')}
                label={t('تصغير', 'Minimize', 'Réduire')}
                press={() => setMini(true)}
                selected={false}
                colors={{ dark, panel, ink, gold }}
              />
            }
            <Text style={{ color: ink, fontSize: 18, fontWeight: '800' }}>Rafeeq Live</Text>
            {
              <VoiceButton
                key={finish}
                label={finish}
                press={end}
                selected={true}
                colors={{ dark, panel, ink, gold }}
              />
            }
          </View>
          <ScrollView
            contentContainerStyle={{ alignItems: 'center', gap: 16, paddingVertical: 12 }}
          >
            {settings ? (
              <View style={{ gap: 14 }}>
                <Text style={{ color: ink }}>
                  {t('اللغة واللهجة', 'Language and dialect', 'Langue et dialecte')}
                </Text>
                <View style={row}>
                  {['ar-EG', 'ar-JO', 'ar-PS', 'en-US', 'fr-FR'].map((language, i) => (
                    <VoiceButton
                      key={['مصر', 'الأردن', 'فلسطين', 'English', 'Français'][i]}
                      label={['مصر', 'الأردن', 'فلسطين', 'English', 'Français'][i]}
                      press={() => save({ ...prefs, language, voice: undefined })}
                      selected={language === prefs.language}
                      colors={{ dark, panel, ink, gold }}
                    />
                  ))}
                </View>
                <Text style={{ color: ink }}>{t('سرعة النطق', 'Speed', 'Débit')}</Text>
                <View style={row}>
                  {[0.8, 1, 1.2].map((rate) => (
                    <VoiceButton
                      key={rate + '×'}
                      label={rate + '×'}
                      press={() => save({ ...prefs, rate })}
                      selected={rate === prefs.rate}
                      colors={{ dark, panel, ink, gold }}
                    />
                  ))}
                </View>
                <Text style={{ color: ink }}>
                  {t('أصوات الهاتف', 'Device voices', 'Voix disponibles')}
                </Text>
                {
                  <VoiceButton
                    key={t('تلقائي', 'Automatic', 'Automatique')}
                    label={t('تلقائي', 'Automatic', 'Automatique')}
                    press={() => save({ ...prefs, voice: undefined })}
                    selected={!prefs.voice}
                    colors={{ dark, panel, ink, gold }}
                  />
                }
                {voices
                  .filter((v) => v.language.startsWith(lang))
                  .map((v) => (
                    <VoiceButton
                      key={v.identifier}
                      label={v.name}
                      press={() => save({ ...prefs, voice: v.identifier })}
                      selected={prefs.voice === v.identifier}
                      colors={{ dark, panel, ink, gold }}
                    />
                  ))}
              </View>
            ) : (
              <>
                <Animated.View
                  style={{
                    width: 182,
                    height: 182,
                    borderRadius: 92,
                    borderWidth: 3,
                    borderColor: dark ? '#F1C281' : '#FFFFFF',
                    backgroundColor: dark ? '#50351E' : '#F4E6D6',
                    justifyContent: 'center',
                    alignItems: 'center',
                    transform: [
                      {
                        translateY: arrival.interpolate({
                          inputRange: [0, 1],
                          outputRange: [165, 0],
                        }),
                      },
                      {
                        scale: arrival.interpolate({ inputRange: [0, 1], outputRange: [0.42, 1] }),
                      },
                    ],
                  }}
                >
                  <Animated.View
                    style={{
                      ...StyleSheet.absoluteFill,
                      borderRadius: 95,
                      borderWidth: 1.4,
                      borderColor: gold,
                      transform: [
                        {
                          scale: level.interpolate({
                            inputRange: [0, 1],
                            outputRange: [1.05, 1.15],
                          }),
                        },
                      ],
                    }}
                  />
                  <PearlBot size={158} mood={sending ? 'thinking' : phase} />
                </Animated.View>
                <View style={{ ...row, height: 35 }}>
                  {[7, 12, 18, 25, 16, 28, 34, 25, 14, 23, 17, 11, 7].map((height, i) => (
                    <Animated.View
                      key={i}
                      style={{
                        width: 4,
                        height,
                        backgroundColor: gold,
                        borderRadius: 4,
                        transform: [
                          {
                            scaleY: level.interpolate({
                              inputRange: [0, 1],
                              outputRange: [0.32, 1.15],
                            }),
                          },
                        ],
                      }}
                    />
                  ))}
                </View>
                <Text style={{ fontSize: 16, color: gold, fontWeight: '700' }}>{status}</Text>
                {phase==='idle'&&!sending&&!question&&<Text style={{fontSize:13,color:ink,textAlign:'center'}}>{t('ضغطة مطوّلة على المايك لتسجيل رسالة','Hold the mic to record a message','Appui long pour enregistrer')}</Text>}
                {!!question && (
                  <Text
                    style={{ color: ink, textAlign: 'center', fontSize: 21, fontWeight: '800' }}
                  >
                    {question}
                  </Text>
                )}
                {!!answer && (
                  <Text
                    accessibilityLiveRegion="polite"
                    style={{ color: ink, fontSize: 17, textAlign: 'center', lineHeight: 27 }}
                  >
                    {answer}
                  </Text>
                )}
                {blocked && (
                  <VoiceButton
                    key={t('فتح الإعدادات', 'Open settings', 'Réglages')}
                    label={t('فتح الإعدادات', 'Open settings', 'Réglages')}
                    press={() => void Linking.openSettings()}
                    selected={false}
                    colors={{ dark, panel, ink, gold }}
                  />
                )}
                <View style={row}>
                  {
                    <VoiceButton
                      key={t('كاميرا', 'Camera', 'Caméra')}
                      label={t('كاميرا', 'Camera', 'Caméra')}
                      press={() => void attach(true)}
                      selected={false}
                      colors={{ dark, panel, ink, gold }}
                    />
                  }
                  {
                    <VoiceButton
                      key={t('ملف', 'File', 'Fichier')}
                      label={t('ملف', 'File', 'Fichier')}
                      press={() => void attach(false)}
                      selected={false}
                      colors={{ dark, panel, ink, gold }}
                    />
                  }
                  {!!answer && (
                    <VoiceButton
                      key={t('إعادة', 'Replay', 'Répéter')}
                      label={t('إعادة', 'Replay', 'Répéter')}
                      press={() => {
                        pause();
                        speak(answer);
                      }}
                      selected={false}
                      colors={{ dark, panel, ink, gold }}
                    />
                  )}
                </View>
              </>
            )}
          </ScrollView>
          <View style={row}>
            {
              <VoiceButton
                key={settings ? t('رجوع', 'Back', 'Retour') : t('الصوت', 'Voice', 'Voix')}
                label={settings ? t('رجوع', 'Back', 'Retour') : t('الصوت', 'Voice', 'Voix')}
                press={() => {
                  pause();
                  setSettings(!settings);
                  if (!settings)
                    void Speech.getAvailableVoicesAsync()
                      .then(setVoices)
                      .catch(() => undefined);
                }}
                selected={false}
                colors={{ dark, panel, ink, gold }}
              />
            }
            {!settings && (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={status}
                  onLongPress={()=>{abort();setAnswer('');setQuestion('');record()}}
                  onPress={() => {
                    if (sending) pause();
                    if(phase==='idle'){setQuestion('');setAnswer('')}
                    toggle();
                  }}
                  style={{ borderRadius: 34, padding: 16, backgroundColor: '#905B25' }}
                >
                  <Image
                    source={require('../assets/crystal/mic.png')}
                    style={{ width: 30, height: 30, tintColor: 'white' }}
                  />
                </Pressable>
                {
                  <VoiceButton
                    key={t('إيقاف', 'Pause', 'Pause')}
                    label={t('إيقاف', 'Pause', 'Pause')}
                    press={pause}
                    selected={false}
                    colors={{ dark, panel, ink, gold }}
                  />
                }
              </>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

function VoiceButton({
  label,
  press,
  selected,
  colors: { dark, panel, ink, gold },
}: {
  label: string;
  press: () => void;
  selected: boolean;
  colors: { dark: boolean; panel: string; ink: string; gold: string };
}) {
  return (
    <Pressable
      key={label}
      accessibilityRole="button"
      onPress={press}
      style={({ pressed }) => ({
        paddingHorizontal: 11,
        minHeight: 44,
        borderRadius: 24,
        justifyContent: 'center',
        opacity: pressed ? 0.65 : 1,
        backgroundColor: selected ? gold : dark ? '#FFFFFF14' : '#976C3712',
      })}
    >
      <Text style={{ fontSize: 14, fontWeight: '700', color: selected ? panel : ink }}>
        {label}
      </Text>
    </Pressable>
  );
}
