import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter } from 'react-native';
import { supabase } from './supabase';
import {
  dailyHistory,
  isCorrect,
  saveDailyAnswer,
  type DailyAttempt,
  localDay,
} from './daily-history';
import { type DailyTrack, makeDailyQuestion } from './daily-questions';
import { cancelDailyReminder } from './daily-reminders';
import { rewardsChanged } from './rewards';

export const trackKey = (user: string) => 'rafeeq.daily.track.' + user;
export function validatedTrack(value: unknown): DailyTrack | null {
  return value === 'literary' || value === 'math' || value === 'scientific' ? value : null;
}
export async function profileTrack(user: string) {
  if (!user) return null;
  const cached = async () => validatedTrack(await AsyncStorage.getItem(trackKey(user)));
  if (!supabase) return cached();
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('study_track')
      .eq('id', user)
      .maybeSingle();
    if (error) return cached();
    const track = validatedTrack(data?.study_track);
    if (track) await AsyncStorage.setItem(trackKey(user), track);
    else await AsyncStorage.removeItem(trackKey(user));
    return track;
  } catch {
    return cached();
  }
}
export function questionsFor(user: string, track: DailyTrack, day: string) {
  return {
    ar: makeDailyQuestion(track, day, user, 'ar'),
    en: makeDailyQuestion(track, day, user, 'en'),
    fr: makeDailyQuestion(track, day, user, 'fr'),
  };
}
export async function submitDaily(user: string, track: DailyTrack, day: string, selected: number) {
  const answer = await saveDailyAnswer(user, {
    track,
    day,
    selected,
    questions: questionsFor(user, track, day),
  });
  DeviceEventEmitter.emit(rewardsChanged, user);
  await cancelDailyReminder(user, day).catch(() => undefined);
  return answer;
}
export async function dailyMistakes(user: string): Promise<DailyAttempt[]> {
  return (await dailyHistory(user)).filter((a) => !isCorrect(a));
}
export async function dailyAnswered(user: string) {
  return (await dailyHistory(user)).some((a) => a.day === localDay());
}
