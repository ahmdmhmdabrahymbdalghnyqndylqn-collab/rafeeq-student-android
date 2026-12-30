import AsyncStorage from '@react-native-async-storage/async-storage';
import type { DailyQuestion, DailyTrack, Language } from './daily-questions';

export function localDay(now = new Date()) {
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
}
export type DailyAttempt = {
  day: string;
  track: DailyTrack;
  questions: Record<Language, DailyQuestion>;
  selected: number;
};
const prefix = (user: string) => 'rafeeq.daily.attempt.v1.' + encodeURIComponent(user) + ':';
export function isCorrect(a: DailyAttempt) {
  return a.questions.ar.correct === a.selected;
}
export async function dailyHistory(user: string, keys?: readonly string[]) {
  if (!user) return [];
  const own = (keys ?? (await AsyncStorage.getAllKeys())).filter((k) => k.startsWith(prefix(user)));
  if (!own.length) return [];
  return (await AsyncStorage.multiGet(own))
    .flatMap(([key, data]) => {
      if (!data) return [];
      try {
        const a: DailyAttempt = JSON.parse(data);
        if (
          key !== prefix(user) + a.day ||
          !Number.isInteger(a.selected) ||
          a.selected < 0 ||
          a.selected > 3 ||
          !a.questions?.ar ||
          !a.questions.en ||
          !a.questions.fr
        )
          return [];
        return [a];
      } catch {
        return [];
      }
    })
    .sort((a, b) => b.day.localeCompare(a.day));
}
export function dailyProgress(history: DailyAttempt[], today = localDay()) {
  const days = [...new Set(history.filter(isCorrect).map((a) => a.day))].sort();
  let last = -Infinity,
    run = 0,
    best = 0,
    points = 0;
  for (const day of days) {
    const n = Date.parse(day) / 86400000;
    run = n === last + 1 ? run + 1 : 1;
    last = n;
    best = Math.max(best, run);
    points += 20 + (run === 3 ? 30 : 0);
  }
  const n = Date.parse(today) / 86400000;
  const current = last === n || (last === n - 1 && !history.some((a) => a.day === today)) ? run : 0;
  return { current, best, points };
}
const pending = new Map<string, Promise<DailyAttempt>>();
export async function saveDailyAnswer(user: string, a: DailyAttempt) {
  if (
    !user ||
    a.day !== localDay() ||
    !Number.isInteger(a.selected) ||
    a.selected < 0 ||
    a.selected > 3
  )
    throw Error('Invalid daily attempt');
  const key = prefix(user) + a.day;
  const writing = pending.get(key);
  if (writing) return writing;
  const write = (async () => {
    const prior = await AsyncStorage.getItem(key);
    if (prior) return JSON.parse(prior) as DailyAttempt;
    await AsyncStorage.setItem(key, JSON.stringify(a));
    return a;
  })();
  pending.set(key, write);
  try {
    return await write;
  } finally {
    pending.delete(key);
  }
}
