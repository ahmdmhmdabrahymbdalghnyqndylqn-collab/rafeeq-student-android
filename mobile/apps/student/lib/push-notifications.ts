import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import { Platform } from 'react-native';
import { supabase } from './supabase';

export const COMPETITION_CHANNEL = 'competition-messages-v1';

// Separate channel so study reminders cannot disable chat notifications.
export async function registerCompetitionPush(): Promise<'registered' | 'denied' | 'unavailable'> {
  const client = supabase;
  if (Platform.OS !== 'android' || !client) return 'unavailable';
  await Notifications.setNotificationChannelAsync(COMPETITION_CHANNEL, {
    name: 'محادثات المنافسة',
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 200, 100, 200],
    sound: 'default',
    lockscreenVisibility: AndroidNotificationVisibility.PRIVATE,
  });
  const existing = await Notifications.getPermissionsAsync();
  const permission = existing.granted || !existing.canAskAgain ? existing : await Notifications.requestPermissionsAsync();
  if (!permission.granted) return 'denied';
  const token = await Notifications.getDevicePushTokenAsync();
  if (token.type !== 'android' || typeof token.data !== 'string') return 'unavailable';
  const { error } = await client.rpc('rafeeq_register_android_push', { device_token: token.data });
  if (error) throw error;
  return 'registered';
}
