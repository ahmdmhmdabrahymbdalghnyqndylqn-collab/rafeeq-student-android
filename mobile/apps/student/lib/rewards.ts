import { dailyHistory, dailyProgress } from './daily-history';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter } from 'react-native';

export const rewardsChanged = 'rafeeq.rewards.changed';
// One immutable receipt per account and event. Concurrent retries overwrite the
// same key, never an incremented counter. No answers or question text stored.
const prefix = (user: string) => 'rewards.v1.' + encodeURIComponent(user) + ':';
export async function awardExam(user: string, id: string) {
  if (!user || !id) return;
  try {
    await AsyncStorage.setItem(prefix(user) + 'exam:' + id, '1');
    DeviceEventEmitter.emit(rewardsChanged, user);
  } catch {
    /* Storage failure must never prevent showing a grade. */
  }
}
export async function rewardScore(user: string, completed: string[]) {
  if (!user) return 0;
  const base = prefix(user);
  const all = await AsyncStorage.getAllKeys();
  const daily = dailyProgress(await dailyHistory(user, all));
  const keys = all.filter((k) => k.startsWith(base));
  const known = new Set(keys);
  const missing = [...new Set(completed.filter(Boolean))]
    .map((id) => base + 'task:' + id)
    .filter((k) => !known.has(k));
  if (missing.length) await AsyncStorage.multiSet(missing.map((k) => [k, '1']));
  return keys.reduce(
    (n, k) => n + (k.startsWith(base + 'exam:') ? 15 : 10),
    missing.length * 10 + daily.points,
  );
}
