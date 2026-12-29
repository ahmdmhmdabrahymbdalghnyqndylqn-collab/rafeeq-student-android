import { useEffect, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  View,
  Image,
  Linking,
  ScrollView,
  AccessibilityInfo,
  Animated,
} from 'react-native';
import { ExpoSpeechRecognitionModule as Mic, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import * as Speech from 'expo-speech';
import { useAuth } from '../lib/auth';
import { useAppearance } from '../lib/appearance';
import { GlassPanel } from './AppSurface';
import { Text } from './Typography';
import { artwork, JewelButton } from './Premium';
import { TEACHER_API_URL, accountReply, resumeStudy, rememberStudy } from '../lib/assistant';
import { teacherPrompt } from '../lib/exam-colors';

export function HomeVoice({ ar, close }: { ar: boolean; close: () => void }) {
  const { dark } = useAppearance(),
    { session } = useAuth();
  const [mode, setMode] = useState<'ready' | 'listening' | 'busy' | 'blocked' | 'starting'>('starting');
  const [question, setQuestion] = useState(''),
    [answer, setAnswer] = useState('');
  const active = useRef(true),
    recording = useRef(false),
    controller = useRef<AbortController | null>(null);
  const [pulse] = useState(() => new Animated.Value(1));
  const ink = dark ? '#F3FBFF' : '#072144',
    language = ar ? 'ar-JO' : 'en-US';
  useEffect(() => {
    let disposed = false;
    const animation = Animated.loop(
      Animated.sequence(
        [1.08, 1].map((toValue) =>
          Animated.timing(pulse, { toValue, duration: 610, useNativeDriver: true }),
        ),
      ),
    );
    if (mode === 'listening')
      void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
        if (!disposed && !reduce) animation.start();
      });
    return () => {
      disposed = true;
      animation.stop();
      pulse.setValue(1);
    };
  }, [pulse, mode]);
  const previous = useRef('');
  const say = (text: string) => Speech.speak(text, { language });
  async function start() {
    if (recording.current || controller.current) return;
    setMode('starting');
    setQuestion('');
    setAnswer('');
    try {
      await Speech.stop();
      const permission = await Mic.requestPermissionsAsync();
      if (!active.current) return;
      if (!permission.granted) {
        setMode(permission.canAskAgain === false ? 'blocked' : 'ready');
        setAnswer(
          ar ? 'اسمح لرفيق باستخدام الميكروفون عشان أقدر أسمعك.' : 'Allow microphone access to speak.',
        );
        return;
      }
      if (!Mic.isRecognitionAvailable()) throw Error();
      recording.current = true;
      setMode('listening');
      Mic.start({ lang: language, continuous: false, interimResults: true });
    } catch {
      recording.current = false;
      setMode('ready');
      setAnswer(
        ar
          ? 'تعذر تشغيل التعرّف على الكلام. تحقق من خدمة الصوت في الهاتف.'
          : 'Speech recognition is unavailable.',
      );
    }
  }
  async function respond(q: string) {
    recording.current = false;
    setMode('busy');
    const ac = new AbortController();
    controller.current = ac;
    const timer = setTimeout(() => ac.abort(), 30000);
    try {
      let text = await accountReply(q, ar, session?.user, previous.current);
      if (!active.current) return;
      if (!text) {
        const prompt = await resumeStudy(q, session?.user.id);
        const res = await fetch(TEACHER_API_URL + '/chat', {
          method: 'POST',
          signal: ac.signal,
          headers: {
            'content-type': 'application/json',
            Authorization: 'Bearer ' + session?.access_token,
          },
          body: JSON.stringify({
            message: teacherPrompt(prompt, ar ? 'ar' : 'en', false),
            locale: ar ? 'ar' : 'en',
            spoken: true,
          }),
        });
        if (!res.ok) throw Error();
        const data = await res.json();
        if (typeof data.answer !== 'string' || !data.answer.trim()) throw Error();
        void rememberStudy(session?.user.id, q);
        text = String(data.answer).replace(/[*#`]/g, '');
      }
      if (active.current) {
        previous.current = text;
        setAnswer(text);
        say(text);
      }
    } catch {
      if (active.current)
        setAnswer(ar ? 'تعذر الاتصال. جرّب مرة ثانية.' : 'Could not connect. Please retry.');
    } finally {
      clearTimeout(timer);
      controller.current = null;
      if (active.current) setMode('ready');
    }
  }
  useSpeechRecognitionEvent('result', (e) => {
    if (!active.current || !recording.current) return;
    const q = e.results[0]?.transcript.trim();
    if (!q) return;
    setQuestion(q);
    if (e.isFinal) void respond(q);
  });
  useSpeechRecognitionEvent('end', () => {
    if (recording.current) {
      recording.current = false;
      setMode('ready');
    }
  });
  useSpeechRecognitionEvent('error', () => {
    if (recording.current) {
      recording.current = false;
      setMode('ready');
      setAnswer(ar ? 'ما سمعتك بوضوح. اضغط المايك وجرّب مرة ثانية.' : 'Tap to try again.');
    }
  });
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      controller.current?.abort();
      if (recording.current) Mic.abort();
      void Speech.stop();
    };
  }, []);
  return (
    <Modal transparent visible animationType="fade" onShow={() => void start()} onRequestClose={close}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#00163180' }}>
        <Pressable style={{ flex: 1 }} onPress={close} accessibilityLabel={ar ? 'إغلاق' : 'Close'} />
        <GlassPanel
          style={{
            maxHeight: '85%',
            padding: 24,
            paddingBottom: 40,
            borderTopLeftRadius: 35,
            borderTopRightRadius: 35,
            backgroundColor: dark ? '#06254CFB' : '#E8F6FFFC',
            gap: 14,
            alignItems: 'center',
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              width: '100%',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <Text style={{ color: ink, fontSize: 18, fontWeight: '800' }}>
              {ar ? 'المعلّم الخاص' : 'Private tutor'}
            </Text>
            <Pressable
              onPress={close}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel={ar ? 'إغلاق المعلّم' : 'Close tutor'}
            >
              <Text style={{ fontSize: 28, color: ink }}>×</Text>
            </Pressable>
          </View>
          <Animated.Image
            source={artwork.teacher}
            style={{ width: 156, height: 122, resizeMode: 'contain', transform: [{ scale: pulse }] }}
          />
          <Animated.View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 5,
              transform: [{ scaleY: pulse }],
            }}
          >
            {[8, 12, 24, 14, 31, 23, 12, 27, 35, 16, 10, 24, 15, 8].map((h, i) => (
              <View
                key={i}
                style={{
                  height: h,
                  width: 4,
                  borderRadius: 3,
                  backgroundColor: dark ? '#63D9FF' : '#157ADE',
                }}
              />
            ))}
          </Animated.View>
          <ScrollView style={{ maxHeight: 210 }}>
            <Text style={{ textAlign: 'center', color: ink, fontSize: 21, fontWeight: '800' }}>
              {question ||
                (mode === 'listening'
                  ? ar
                    ? 'سامعك، احكي معي'
                    : 'Listening…'
                  : ar
                    ? 'اسألني عن يومك'
                    : 'Ask about your day')}
            </Text>
            <Text
              accessibilityLiveRegion="polite"
              style={{ color: ink, textAlign: 'center', lineHeight: 29, fontSize: 17 }}
            >
              {mode === 'busy' ? (ar ? 'لحظة…' : 'One moment…') : answer}
            </Text>
          </ScrollView>
          {mode === 'blocked' ? (
            <JewelButton
              label={ar ? 'فتح الإعدادات' : 'Open settings'}
              onPress={() => void Linking.openSettings()}
            />
          ) : null}
          <View style={{ flexDirection: 'row', gap: 24, alignItems: 'center' }}>
            <Pressable hitSlop={12} onPress={() => void Speech.stop()}>
              <Text style={{ color: ink }}>{ar ? 'إيقاف الصوت' : 'Stop'}</Text>
            </Pressable>
            <Pressable
              accessibilityLabel={ar ? 'الميكروفون' : 'Microphone'}
              accessibilityRole="button"
              disabled={mode === 'busy' || mode === 'starting'}
              onPress={() => (recording.current ? Mic.stop() : void start())}
              style={{ backgroundColor: '#0961D8', borderRadius: 34, padding: 16 }}
            >
              <Image
                source={require('../assets/crystal/mic.png')}
                style={{ width: 30, height: 30, tintColor: 'white' }}
              />
            </Pressable>
            <Pressable
              hitSlop={12}
              disabled={!answer || mode !== 'ready'}
              onPress={() =>
                void Speech.stop().then(() => {
                  if (active.current) say(answer);
                })
              }
            >
              <Text style={{ color: ink }}>{ar ? 'إعادة' : 'Replay'}</Text>
            </Pressable>
          </View>
        </GlassPanel>
      </View>
    </Modal>
  );
}
