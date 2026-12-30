import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import {
  ExpoSpeechRecognitionModule as Mic,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';
import { RecordingPresets, useAudioRecorder, setAudioModeAsync } from 'expo-audio';
import * as Speech from 'expo-speech';
import { TEACHER_API_URL } from './assistant';

import { appendSegment } from './live-commands';

type Handlers = {
  french?: boolean;
  language?: string;
  voice?: string;
  rate?: number;
  volume?: (n: number) => void;
  pause?: () => void;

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
  const completed = useRef(''),
    ended = useRef(false),
    retries = useRef(0);
  const meter = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const restart = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const callbacks = useRef(handlers);
  const language = () =>
    callbacks.current.language ||
    (callbacks.current.french ? 'fr-FR' : callbacks.current.ar ? 'ar-JO' : 'en-US');

  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const controller = useRef<AbortController | null>(null);
  const nativeRecorder = useAudioRecorder({
    ...RecordingPresets.HIGH_QUALITY,
    numberOfChannels: 1,
    bitRate: 64000, isMeteringEnabled:true,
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
    clearInterval(meter.current);
    clearTimeout(restart.current);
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
      if (state !== 'active' && current.current !== 'starting') {
        cancel();
        callbacks.current.pause?.();
      }
    });
    return () => {
      sub.remove();
      cancel();
    };
  }, [cancel]);
  const fail = useCallback(
    (ar: string, en: string, fr: string, blocked = false) => {
      cancel();
      callbacks.current.error(
        callbacks.current.french ? fr : callbacks.current.ar ? ar : en,
        blocked,
      );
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
          'Aucune parole détectée. Réessayez.',
        );
        return;
      }
      clearTimeout(restart.current);
      const listening = current.current === 'listening' && !ended.current;
      change('processing');
      if (listening) Mic.abort();
      callbacks.current.final(value.trim().slice(0, 1100));
    },
    [change, fail],
  );
  async function submitRecording() {
    if (current.current !== 'recording') return;
    const id = generation.current;
    clearInterval(meter.current);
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
      const { token } = callbacks.current;
      const response = await fetch(TEACHER_API_URL + '/transcribe', {
        method: 'POST',
        signal: ac.signal,
        headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ audio, locale: language().split('-')[0] }),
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
          'Transcription impossible. Vérifiez votre connexion.',
        );
    } finally {
      clearTimeout(timeout);
    }
  }
  async function backup() {
    if (Platform.OS !== 'android' || !callbacks.current.token) {
      fail(
        'خدمة الصوت غير متاحة.',
        'Speech recognition unavailable.',
        'Reconnaissance vocale indisponible.',
      );
      return;
    }
    const id = generation.current;
    const wasListening=current.current==='listening';
    clearTimeout(timer.current);
    clearTimeout(restart.current);
    change('starting');
    try {
      if(wasListening) Mic.abort();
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
      let lastSpeech=0, samples=0;
      meter.current=setInterval(()=>{
        if(id!==generation.current||current.current!=='recording')return;
        const db=recorder.getStatus?.().metering;
        if(typeof db!=='number')return;
        callbacks.current.volume?.(Math.min(1,Math.max(0,(db+55)/45)));
        if(db>-38){samples++;lastSpeech=Date.now()}
        if(samples>=2&&Date.now()-lastSpeech>2800)void submitRecording();
      },160);
      timer.current = setTimeout(() => void submitRecording(), 30000);
    } catch {
      if(id===generation.current)void setAudioModeAsync({allowsRecording:false}).catch(()=>undefined);
      if (id === generation.current)
        fail(
          'تعذّر التسجيل. تأكد أن الميكروفون غير مستخدم.',
          'Could not record. Check your microphone.',
          'Enregistrement impossible. Vérifiez votre micro.',
        );
    }
  }
  function listen() {
    ended.current = false;
    Mic.start({
      lang: language(),
      continuous: false,
      interimResults: true,
      volumeChangeEventOptions: { enabled: !!callbacks.current.volume, intervalMillis: 100 },
      iosVoiceProcessingEnabled: true,
      androidIntentOptions: {
        EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: 2500,
        EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS: 1800,
      },
    });
  }
  async function start(forceRecording=false) {
    if (current.current !== 'idle') return;
    const id = ++generation.current;
    change('starting');
    last.current = completed.current = '';
    retries.current = 0;
    callbacks.current.error('', false);
    try {
      await Speech.stop().catch(()=>undefined);
      if (id !== generation.current) return;
      const permission = await Mic.requestPermissionsAsync();
      if (id !== generation.current) return;
      if (!permission.granted) {
        fail(
          'اسمح لرفيق باستخدام الميكروفون.',
          'Allow microphone access.',
          'Autorisez l’accès au micro.',
          !permission.canAskAgain,
        );
        return;
      }
      if (AppState.currentState === 'background') {
        cancel();
        return;
      }
      if (forceRecording || !Mic.isRecognitionAvailable()) {
        await backup();
        return;
      }
      change('listening');
      timer.current=setTimeout(()=>{
        if(id!==generation.current||current.current!=='listening')return;
        if(last.current)finish(last.current);
        else if(Platform.OS==='android'&&callbacks.current.token)void backup();
        else finish('');
      },12000);
      listen();
    } catch {
      if (id === generation.current) await backup();
    }
  }
  useEffect(() => {
    nextTurn.current = () => void start();
  });
  // Some Android recognizers ignore intent silence settings and end after each phrase.
  // Keep the same turn alive across native sessions, without repeating permission prompts.
  function settle(delay: number) {
    clearTimeout(timer.current);
    const id = generation.current;
    timer.current = setTimeout(() => {
      if (id === generation.current && current.current === 'listening') finish(last.current);
    }, delay);
  }
  function segmentEnd() {
    if (current.current !== 'listening' || ended.current) return;
    ended.current = true;
    completed.current = last.current;
    if (!last.current && ++retries.current > 1) {
      if(Platform.OS==='android'&&callbacks.current.token)void backup();
      else finish('');
      return;
    }
    const id = generation.current;
    clearTimeout(restart.current);
    restart.current = setTimeout(() => {
      if (id !== generation.current || current.current !== 'listening') return;
      try {
        listen();
      } catch {
        if (last.current) finish(last.current);
        else void backup();
      }
    }, 220);
  }
  useSpeechRecognitionEvent('volumechange', (e) => {
    if (current.current === 'listening')
      callbacks.current.volume?.(Math.max(0, Math.min(1, e.value / 10)));
  });
  useSpeechRecognitionEvent('speechstart', () => {
    if (current.current === 'listening' && last.current) settle(5500);
  });
  useSpeechRecognitionEvent('result', (e) => {
    if (current.current !== 'listening' || ended.current) return;
    const q = e.results[0]?.transcript.trim();
    if (!q) return;
    last.current = appendSegment(completed.current, q);
    callbacks.current.partial(last.current);
    settle(e.isFinal ? 2350 : 3900);
  });
  useSpeechRecognitionEvent('end', segmentEnd);
  useSpeechRecognitionEvent('error', (e) => {
    if (current.current !== 'listening' || ended.current) return;
    if (e.error === 'aborted') {
      if(last.current)finish(last.current);
      else if(Platform.OS==='android'&&callbacks.current.token)void backup();
      else finish('');
      return;
    }
    if (e.error === 'not-allowed') {
      fail(
        'تأكد من إذن الميكروفون.',
        'Check microphone permission.',
        'Vérifiez les autorisations du micro.',
        true,
      );
      return;
    }
    if (last.current || e.error === 'no-speech') {
      segmentEnd();
      return;
    }
    void backup();
  });
  const speak = useCallback(
    (text: string) => {
      if (current.current !== 'processing' && current.current !== 'idle') return;
      const id = generation.current;
      change('speaking');
      Speech.speak(text.replace(/[*#`]/g, '').slice(0, 3800), {
        language: language(),
        voice: callbacks.current.voice,
        rate: callbacks.current.rate,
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
              'Vérifiez les paramètres de synthèse vocale.',
            );
        },
      });
    },
    [change, cancel, fail],
  );
  function toggle() {
    if (current.current === 'recording') void submitRecording();
    else if (current.current === 'listening' && last.current) finish(last.current);
    else if (current.current === 'speaking') {
      cancel();
      void start();
    } else if (current.current === 'idle') void start();
    else cancel();
  }
  return { phase, start, toggle, cancel, speak, record:()=>{cancel();void start(true)} };
}
