import * as Tasks from 'expo-task-manager';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { supabase } from './supabase';
const task = 'rafeeq-delivery-v1';
if (Platform.OS === 'android' && !Tasks.isTaskDefined(task)) {
  Tasks.defineTask<Notifications.NotificationTaskPayload>(task, async ({ data, error }) => {
    if (error || !data || !('data' in data) || !supabase) return;
    const { peer, messageId, type } = data.data;
    if (type !== 'delivery-probe' || typeof peer !== 'string' || typeof messageId !== 'string')
      return;
    const { data: session } = await supabase.auth.getSession();
    if (session.session) await supabase.rpc('rafeeq_receipts', { peer, ids: [messageId] });
  });
}
export async function startReceipts(token: string) {
  if (!supabase || Platform.OS !== 'android') return;
  if (!(await Tasks.isTaskRegisteredAsync(task))) await Notifications.registerTaskAsync(task);
  await supabase.rpc('enable_receipts45', { device: token });
}
