import {startReceipts} from './receipt-task';
import {watchInbox} from './inbox';
import {badgeReceived,resetBadge} from './chat-badge';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router } from 'expo-router';
import { flushOutbox } from './competition-outbox';
import { supabase } from './supabase';

let registeredToken: string | undefined;
let lastResponse: string | undefined;
export async function clearCompetitionPush() {
  if (!supabase) return;
  let token = registeredToken;
  if (!token && Platform.OS === 'android') {
    try {
      const native = (await Notifications.getDevicePushTokenAsync()).data;
      if (typeof native === 'string') token = native;
    } catch {
      /* no registered native token */
    }
  }
  if (!token) return;
  const { error } = await supabase.rpc('rafeeq_unregister_push', { device_token: token });
  if (!error) registeredToken = undefined;
}
export type CompetitionPushResult = { ok: boolean; accepted: number; invalid: number };
export async function notifyCompetitionMessage(messageId: string): Promise<CompetitionPushResult> {
  const client = supabase;
  if (!client) return { ok: false, accepted: 0, invalid: 0 };
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const { data, error } = await client.functions.invoke('competition-chat-push', {
        body: { messageId },
      });
      if (!error) {
        const accepted = Number(data?.accepted),
          invalid = Number(data?.invalid ?? 0);
        return {
          ok: accepted > 0 && Number.isFinite(accepted) && Number.isFinite(invalid),
          accepted: Number.isFinite(accepted) ? accepted : 0,
          invalid: Number.isFinite(invalid) ? invalid : 0,
        };
      }
    } catch {
      /* Retry transient failures without resending the saved chat message. */
    }
    if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
  }
  return { ok: false, accepted: 0, invalid: 0 };
}
export async function ensureChatPush(userId: string, request = true) {
  const client = supabase;
  if (!client || Platform.OS !== 'android') return 'failed';
  try {
    const channel = await Notifications.setNotificationChannelAsync('competition-messages-v2', {
      name: 'رسائل المنافسة',
      importance: AndroidImportance.HIGH,
      sound: 'default',
      vibrationPattern: [0, 180, 100, 180],
    });
    if (channel?.importance === AndroidImportance.NONE) return 'blocked';
    let permission = await Notifications.getPermissionsAsync();
    if (request && !permission.granted && permission.canAskAgain)
      permission = await Notifications.requestPermissionsAsync();
    if (!permission.granted) return 'blocked';
    const native = await Notifications.getDevicePushTokenAsync();
    const token = native.data;
    if (native.type !== 'android' || typeof token !== 'string') return 'failed';
    const { data: session } = await client.auth.getSession();
    if (session.session?.user.id !== userId) return 'failed';
    const { error } = await client.rpc('rafeeq_register_push', { device_token: token });
    if (error) return 'failed';
    registeredToken = token;
    void startReceipts(token).catch(()=>undefined);
    return 'ready';
  } catch {
    return 'failed';
  }
}
export function useCompetitionPush(userId?: string) {
  useEffect(() => {
    const client = supabase;
    if (!client || !userId || Platform.OS !== 'android') return;
    const stopInbox=watchInbox(userId);
    let active = true,
      busy = false;
    const register = async (request = false) => {
      if (busy || !active) return;
      busy = true;
      try {
        await ensureChatPush(userId, request);
      } catch {
        /* Native Firebase configuration is required; do not block sign-in. */
      } finally {
        busy = false;
      }
    };
    const acknowledge = (notification: Notifications.Notification) => {
      const data = notification.request.content.data;
      if (
        active &&
        data?.type === 'competition-chat' &&
        typeof data.peer === 'string' &&
        typeof data.messageId === 'string'
      ) {
        badgeReceived(data.messageId,data.peer);
        void client.rpc('rafeeq_receipts', { peer: data.peer, ids: [data.messageId] }).then(
          () => undefined,
          () => undefined,
        );
      }
    };
    const acknowledgeTray = () => {
      void Notifications.getPresentedNotificationsAsync()
        .then((items) => {
          if (active) items.forEach(acknowledge);
        })
        .catch(() => undefined);
    };
    const retry = () => {
      if (active && AppState.currentState === 'active')
        void flushOutbox(userId, notifyCompetitionMessage);
    };
    retry();
    const outboxTimer = setInterval(retry, 15000);
    acknowledgeTray();
    const received = Notifications.addNotificationReceivedListener(acknowledge);
    const open = (r: Notifications.NotificationResponse | null) => {
      if (!active || !r) return;
      const data = r.notification.request.content.data;
      const key = r.notification.request.identifier;
      if (lastResponse === key) return;
      if(data?.type==='daily-challenge'&&data.userId===userId){
        lastResponse=key;router.navigate('/daily');return;
      }
      if (
        data?.type === 'study-start' &&
        data.userId === userId &&
        typeof data.startsAt === 'string' &&
        Number.isFinite(Date.parse(data.startsAt))
      ) {
        lastResponse = key;
        router.navigate({
          pathname: '/(tabs)/planner',
          params: { sessionStart: data.startsAt, notification: key },
        });
        return;
      }
      if (
        data?.type === 'competition-chat' &&
        typeof data.peer === 'string' &&
        /^[0-9a-f-]{36}$/i.test(data.peer)
      ) {
        acknowledge(r.notification);
        lastResponse = key;
        router.navigate({
          pathname: '/(tabs)/competition',
          params: { peer: data.peer, notification: key },
        });
        return;
      }
      if (
        data?.type === 'competition-ready' &&
        typeof data.roomId === 'string' &&
        /^[0-9a-f-]{36}$/i.test(data.roomId)
      ) {
        lastResponse = key;
        router.navigate({ pathname: '/(tabs)/competition', params: { roomId: data.roomId } });
      }
    };
    const tokenChange = Notifications.addPushTokenListener((token) => {
      const value = token.data;
      if (active && typeof value === 'string') {
        void register();
      }
    });
    void register(true);
    void Notifications.getLastNotificationResponseAsync()
      .then(open)
      .catch(() => undefined);
    const response = Notifications.addNotificationResponseReceivedListener(open);
    const state = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        retry();
        void register();
        acknowledgeTray();
      }
    });
    return () => {
      clearInterval(outboxTimer);
      stopInbox();
      resetBadge();
      active = false;
      received.remove();
      state.remove();
      response.remove();
      tokenChange.remove();
    };
  }, [userId]);
}

export async function notifyCompetitionReady(roomId: string): Promise<CompetitionPushResult> {
  const client = supabase;
  if (!client) return { ok: false, accepted: 0, invalid: 0 };
  try {
    const { data, error } = await client.functions.invoke('competition-chat-push', {
      body: { type: 'competition-ready', roomId },
    });
    if (error) return { ok: false, accepted: 0, invalid: 0 };
    const accepted = Number(data?.accepted),
      invalid = Number(data?.invalid ?? 0);
    return {
      ok: accepted > 0 && Number.isFinite(accepted) && Number.isFinite(invalid),
      accepted: Number.isFinite(accepted) ? accepted : 0,
      invalid: Number.isFinite(invalid) ? invalid : 0,
    };
  } catch {
    return { ok: false, accepted: 0, invalid: 0 };
  }
}
