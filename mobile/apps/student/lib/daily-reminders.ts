import { AndroidImportance } from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as N from 'expo-notifications';
import { Platform } from 'react-native';
import { localDay, dailyHistory } from './daily-history';
import type { Language } from './daily-questions';

type Preference = { time: string; language: Language; skip?: string };
const key = (user: string) => 'rafeeq.daily.reminder.' + user;
const id = (user: string, day: string) => 'daily-' + user + '-' + day;
const channelId = 'daily-challenge';
const daysAhead = 28;
export const validTime = (time: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
export async function dailyReminder(user: string): Promise<Preference | null> {
  const raw = await AsyncStorage.getItem(key(user));
  return raw ? JSON.parse(raw) : null;
}
export async function cancelDailyReminder(user: string, day: string) {
  await serial(user, () => N.cancelScheduledNotificationAsync(id(user, day)));
}
function dateAt(now: Date, offset: number, time: string) {
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, hours, minutes);
}
async function schedule(user: string, pref: Preference) {
  const now = new Date();
  const answered = new Set((await dailyHistory(user)).map((a) => a.day));
  const body = {
    ar: 'سؤال اليوم بانتظارك. هل تقبل التحدي؟',
    en: 'Your daily question is ready. Up for the challenge?',
    fr: 'La question du jour est prête. À toi de jouer !',
  }[pref.language];
  const scheduled = await N.getAllScheduledNotificationsAsync();
  const existing = new Set(scheduled.map((s) => s.identifier));
  for (let i = 0; i < daysAhead; i++) {
    const date = dateAt(now, i, pref.time);
    const day = localDay(date);
    if (date <= now || answered.has(day) || pref.skip === day || existing.has(id(user, day)))
      continue;
    if ((await dailyReminder(user))?.time !== pref.time) return;
    await N.scheduleNotificationAsync({
      identifier: id(user, day),
      content: {
        title: 'Rafeeq',
        body,
        sound: false,
        data: { type: 'daily-challenge', userId: user, day },
      },
      trigger: { type: N.SchedulableTriggerInputTypes.DATE, date, channelId },
    });
  }
}
const operations = new Map<string, Promise<void>>();
function serial(user: string, operation: () => Promise<void>) {
  const prior = operations.get(user) ?? Promise.resolve();
  const next = prior.catch(() => undefined).then(operation);
  operations.set(user, next);
  return next.finally(() => {
    if (operations.get(user) === next) operations.delete(user);
  });
}
export function refreshDailyReminders(user: string) {
  return serial(user, async () => {
    const pref = await dailyReminder(user);
    if (!pref || !(await N.getPermissionsAsync()).granted) return;
    await schedule(user, pref);
  });
}
export function setDailyReminder(user: string, time: string | null, language: Language) {
  return serial(user, async () => {
    if (!user || (time !== null && !validTime(time))) throw Error('Invalid reminder');
    if (time) {
      if (Platform.OS === 'android') {
        const channel = await N.setNotificationChannelAsync(channelId, {
          name: { ar: 'سؤال اليوم', en: 'Daily challenge', fr: 'Défi du jour' }[language],
          importance: AndroidImportance.LOW,
          sound: null,
          enableVibrate: false,
        });
        if (channel && channel.importance === AndroidImportance.NONE)
          throw Error('Notifications blocked');
      }
      if (!(await N.getPermissionsAsync()).granted && !(await N.requestPermissionsAsync()).granted)
        throw Error('Notifications blocked');
    }
    const previous = await dailyReminder(user);
    const now = new Date(),
      today = localDay(now);
    const skip = previous && dateAt(now, 0, previous.time) <= now ? today : previous?.skip;
    const pref = { time: time ?? '', language, skip };
    const remove = async () => {
      const own = (await N.getAllScheduledNotificationsAsync()).filter(
        (r) => r.content.data?.type === 'daily-challenge' && r.content.data.userId === user,
      );
      await Promise.all(own.map((r) => N.cancelScheduledNotificationAsync(r.identifier)));
    };
    await remove();
    if (skip) await AsyncStorage.setItem(key(user) + '.last', skip);
    await AsyncStorage.removeItem(key(user));
    if (!time) return;
    pref.skip = (await AsyncStorage.getItem(key(user) + '.last')) ?? undefined;
    await AsyncStorage.setItem(key(user), JSON.stringify(pref));
    try {
      await schedule(user, pref);
    } catch (error) {
      await AsyncStorage.removeItem(key(user));
      await remove();
      throw error;
    }
  });
}
