import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform, Vibration, AccessibilityInfo } from 'react-native';
import { useSyncExternalStore } from 'react';

const key = 'rafeeq.feedback.v1';
let settings = { haptics: false, motion: false };
const listeners = new Set<() => void>();
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
};
function update(value: typeof settings) {
  settings = value;
  listeners.forEach((f) => f());
}
export function useFeedback() {
  return useSyncExternalStore(
    subscribe,
    () => settings,
    () => settings,
  );
}
export async function loadFeedback() {
  const prev = settings;
  const raw = await AsyncStorage.getItem(key).catch(() => null);
  if (prev !== settings) return;
  try {
    const saved = JSON.parse(raw || '{}');
    update({ haptics: saved.haptics !== false, motion: saved.motion !== false });
  } catch {
    update({ haptics: true, motion: true });
  }
}
export async function setFeedback(field: keyof typeof settings, value: boolean) {
  const before = settings;
  const next = { ...settings, [field]: value };
  update(next);
  try {
    await AsyncStorage.setItem(key, JSON.stringify(next));
  } catch (err) {
    if (settings === next) update(before);
    throw err;
  }
}
let last = 0;
export function tap() {
  if (!settings.haptics || Platform.OS !== 'android' || Date.now() - last < 85) return;
  last = Date.now();
  Vibration.vibrate(9);
}
export const memoryEnabled = async (id: string) =>
  !!id && (await AsyncStorage.getItem('rafeeq.recall.' + id).catch(() => null)) === 'on';
export const setMemory = (id: string, v: boolean) =>
  AsyncStorage.setItem('rafeeq.recall.' + id, v ? 'on' : 'off');
export const reduceSystem = () => AccessibilityInfo.isReduceMotionEnabled().catch(() => true);
