import { renderHook, act } from '@testing-library/react-native';
import {
  ExpoSpeechRecognitionModule as Mic,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';
import { useVoiceSession } from '../lib/voice-session';
jest.mock('../lib/assistant', () => ({ TEACHER_API_URL: 'https://example.invalid' }));
it('waits through Android segment ends, submits once after silence and cancels pending restarts', async () => {
  jest.useFakeTimers();
  try {
    const final = jest.fn();
    const { result, unmount } = await renderHook(() =>
      useVoiceSession({ ar: true, partial: jest.fn(), final, error: jest.fn() }),
    );
    const event = (key: string, data?: unknown) =>
      [...(useSpeechRecognitionEvent as jest.Mock).mock.calls]
        .reverse()
        .find(([name]) => name === key)![1](data);
    await act(async () => {
      await result.current.start();
    });
    const parts = ['اعملي جلسة للغة العربية', 'بكرة', 'خمسة المسا', 'ساعة ونص'];
    for (const transcript of parts) {
      await act(async () => {
        event('result', { results: [{ transcript }], isFinal: true });
        event('end');
        jest.advanceTimersByTime(900);
      });
      expect(final).not.toHaveBeenCalled();
    }
    expect(Mic.start).toHaveBeenCalledTimes(5);
    await act(async () => {
      jest.advanceTimersByTime(1500);
    });
    expect(final).toHaveBeenCalledTimes(1);
    expect(final).toHaveBeenCalledWith(parts.join(' '));
    await act(async () => {
      result.current.cancel();
      await result.current.start();
    });
    await act(async () => {
      event('result', { results: [{ transcript: 'hello' }], isFinal: true });
      event('end');
      result.current.cancel();
      jest.advanceTimersByTime(5000);
    });
    expect(final).toHaveBeenCalledTimes(1);
    expect(Mic.start).toHaveBeenCalledTimes(6);
    await unmount();
  } finally {
    jest.useRealTimers();
  }
});

it('keeps a transcript on recognizer abort and releases a stuck microphone',async()=>{
 jest.useFakeTimers();
 try{
  const final=jest.fn(),error=jest.fn();
  const {result,unmount}=await renderHook(()=>useVoiceSession({ar:true,partial:jest.fn(),final,error}));
  const event=(key:string,data:unknown)=>[...(useSpeechRecognitionEvent as jest.Mock).mock.calls].reverse().find(([name])=>name===key)![1](data);
  await act(async()=>{await result.current.start()});
  await act(async()=>{event('result',{results:[{transcript:'معلم كيفك'}],isFinal:true});event('error',{error:'aborted'});jest.advanceTimersByTime(2500)});
  expect(final).toHaveBeenCalledWith('معلم كيفك');
  await act(async()=>{result.current.cancel();await result.current.start();jest.advanceTimersByTime(16000)});
  expect(result.current.phase).toBe('idle');
  expect(error.mock.lastCall?.[0]).toBeTruthy();
  await unmount();
 }finally{jest.useRealTimers()}
});
