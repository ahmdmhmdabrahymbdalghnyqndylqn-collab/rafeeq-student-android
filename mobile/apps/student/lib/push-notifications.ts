import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import { Platform } from 'react-native';
import { supabase } from './supabase';

export const COMPETITION_CHANNEL = 'competition-messages-v2';

export async function registerCompetitionPush(userId: string): Promise<'registered' | 'denied' | 'unavailable'> {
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
  const { data } = await client.auth.getSession();
  if (data.session?.user.id !== userId) return 'unavailable';
  const { error } = await client.rpc('rafeeq_register_push', { device_token: token.data });
  if (error) throw error;
  return 'registered';
}

export async function unregisterCompetitionPush() {
  if (Platform.OS !== 'android' || !supabase) return;
  const token = await Notifications.getDevicePushTokenAsync();
  if (token.type === 'android' && typeof token.data === 'string') {
    const { error } = await supabase.rpc('rafeeq_unregister_push', { device_token: token.data });
    if (error) throw error;
  }
}

// Message persistence is authoritative. Push failure must never undo a saved message.
export async function notifyCompetitionMessage(messageId: string) {
  if (!supabase) return;
  const client = supabase;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const { error } = await client.functions.invoke('competition-chat-push', { body: { messageId } });
      if (!error) return;
    } catch { /* retry a transient transport failure */ }
    if (attempt === 0) await new Promise(resolve => setTimeout(resolve, 1200));
  }
}
