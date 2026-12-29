import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { ExpoSpeechRecognitionModule as Mic, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { RecordingPresets, useAudioRecorder, setAudioModeAsync } from 'expo-audio';
import * as Speech from 'expo-speech';
import { TEACHER_API_URL } from './assistant';

type Handlers = {
  ar: boolean;
  token?: string;
  partial: (q: string) => void;
  final: (q: string) => void;
  error: (message: string, blocked: boolean) => void;
};
type Phase = 'idle' | 'starting' | 'listening' | 'recording' | 'processing' | 'speaking';
export function useVoiceSession(handlers: Handlers) {
  const [phase, setPhase] = useState<Phase>('idle');
  const current = useRef<Phase>('idle'),
    generation = useRef(0),
    last = useRef('');
  const callbacks = useRef(handlers);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const controller = useRef<AbortController | null>(null);
  const nativeRecorder = useAudioRecorder({
    ...RecordingPresets.HIGH_QUALITY,
    numberOfChannels: 1,
    bitRate: 64000,
  });
  const recorder = useRef(nativeRecorder).current;
  const nextTurn = useRef<() => void>(() => {});
  useEffect(() => {
    callbacks.current = handlers;
  });
  const change = useCallback((p: Phase) => {
    current.current = p;
    setPhase(p);
  }, []);
  const cancel = useCallback(() => {
    generation.current++;
    clearTimeout(timer.current);
    controller.current?.abort();
    const prev = current.current;
    change('idle');
    if (prev === 'listening') Mic.abort();
    if (prev === 'recording')
      void recorder
        .stop()
        .catch(() => undefined)
        .finally(() => setAudioModeAsync({ allowsRecording: false }));
    if (prev === 'speaking') void Speech.stop();
  }, [change, recorder]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active' && current.current !== 'starting') cancel();
    });
    return () => {
      sub.remove();
      cancel();
    };
  }, [cancel]);
  const fail = useCallback(
    (ar: string, en: string, blocked = false) => {
      cancel();
      callbacks.current.error(callbacks.current.ar ? ar : en, blocked);
    },
    [cancel],
  );
  const finish = useCallback(
    (value: string) => {
      clearTimeout(timer.current);
      if (!value.trim()) {
        fail(
          'ما سمعت كلامًا واضحًا. قرّب المايك وحاول مرة ثانية.',
          'No speech detected. Please try again.',
        );
        return;
      }
      change('processing');
      callbacks.current.final(value.trim().slice(0, 1100));
    },
    [change, fail],
  );
  async function submitRecording() {
    if (current.current !== 'recording') return;
    const id = generation.current;
    clearTimeout(timer.current);
    change('processing');
    const ac = new AbortController();
    controller.current = ac;
    const timeout = setTimeout(() => ac.abort(), 25000);
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false });
      const { File } = await import('expo-file-system');
      if (id !== generation.current) return;
      if (!recorder.uri) throw Error('No recording');
      const file = new File(recorder.uri);
      const audio = await file.base64();
      if (id !== generation.current) return;
      if (file.exists) file.delete();
      const { token, ar } = callbacks.current;
      const response = await fetch(TEACHER_API_URL + '/transcribe', {
        method: 'POST',
        signal: ac.signal,
        headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ audio, locale: ar ? 'ar' : 'en' }),
      });
      const body = await response.json();
      if (id !== generation.current) return;
      if (!response.ok || typeof body.transcript !== 'string') throw Error();
      finish(body.transcript);
    } catch {
      if (id === generation.current)
        fail(
          'تعذّر تحويل التسجيل إلى نص. تحقق من الإنترنت وجرّب ثانية.',
          'Transcription failed. Check your connection.',
        );
    } finally {
      clearTimeout(timeout);
    }
  }
  async function backup() {
    if (Platform.OS !== 'android' || !callbacks.current.token) {
      fail('خدمة الصوت غير متاحة.', 'Speech recognition unavailable.');
      return;
    }
    const id = generation.current;
    change('starting');
    try {
      await setAudioModeAsync({ allowsRecording: true });
      if (id !== generation.current) {
        await setAudioModeAsync({ allowsRecording: false });
        return;
      }
      await recorder.prepareToRecordAsync();
      if (id !== generation.current || AppState.currentState === 'background') {
        await recorder.stop();
        await setAudioModeAsync({ allowsRecording: false });
        if (id === generation.current) cancel();
        return;
      }
      recorder.record();
      change('recording');
      timer.current = setTimeout(() => void submitRecording(), 30000);
    } catch {
      if (id === generation.current)
        fail('تعذّر التسجيل. تأكد أن الميكروفون غير مستخدم.', 'Could not record. Check your microphone.');
    }
  }
  async function start() {
    if (current.current !== 'idle') return;
    const id = ++generation.current;
    change('starting');
    last.current = '';
    callbacks.current.error('', false);
    try {
      await Speech.stop();
      if (id !== generation.current) return;
      const permission = await Mic.requestPermissionsAsync();
      if (id !== generation.current) return;
      if (!permission.granted) {
        fail('اسمح لرفيق باستخدام الميكروفون.', 'Allow microphone access.', !permission.canAskAgain);
        return;
      }
      if (AppState.currentState === 'background') {
        cancel();
        return;
      }
      if (!Mic.isRecognitionAvailable()) {
        await backup();
        return;
      }
      change('listening');
      Mic.start({
        lang: callbacks.current.ar ? 'ar-JO' : 'en-US',
        continuous: false,
        interimResults: true,
      });
    } catch {
      if (id === generation.current) await backup();
    }
  }
  useEffect(() => {
    nextTurn.current = () => void start();
  });
  useSpeechRecognitionEvent('result', (e) => {
    if (current.current !== 'listening') return;
    const q = e.results[0]?.transcript.trim();
    if (!q) return;
    last.current = q;
    if (e.isFinal) finish(q);
    else callbacks.current.partial(q);
  });
  useSpeechRecognitionEvent('end', () => {
    if (current.current === 'listening') finish(last.current);
  });
  useSpeechRecognitionEvent('error', (e) => {
    if (current.current !== 'listening') return;
    if (e.error === 'aborted') {
      cancel();
      return;
    }
    if (e.error === 'not-allowed') {
      fail('تأكد من إذن الميكروفون.', 'Check microphone permission.', true);
      return;
    }
    if (last.current) {
      finish(last.current);
      return;
    }
    if (e.error === 'no-speech') {
      fail('ما سمعتك، اضغط المايك وحاول مرة ثانية.', 'No speech. Tap to retry.');
      return;
    }
    void backup();
  });
  const speak = useCallback(
    (text: string) => {
      if (current.current !== 'processing') return;
      const id = generation.current;
      change('speaking');
      Speech.speak(text.replace(/[*#`]/g, '').slice(0, 3800), {
        language: callbacks.current.ar ? 'ar-JO' : 'en-US',
        onDone: () => {
          if (id === generation.current && current.current === 'speaking') {
            timer.current = setTimeout(() => {
              if (id === generation.current) {
                change('idle');
                nextTurn.current();
              }
            }, 450);
          }
        },
        onStopped: () => {
          if (id === generation.current) cancel();
        },
        onError: () => {
          if (id === generation.current)
            fail(
              'تعذّر تشغيل الصوت. تحقق من لغة النطق في الهاتف.',
              'Check your phone’s text-to-speech settings.',
            );
        },
      });
    },
    [change, cancel, fail],
  );
  function toggle() {
    if (current.current === 'recording') void submitRecording();
    else if (current.current === 'idle') void start();
    else cancel();
  }
  return { phase, start, toggle, cancel, speak };
}
