import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter } from 'react-native';
import { File } from 'expo-file-system';
import { supabase } from './supabase';

export type Attachment = {
  uri: string;
  name: string;
  mime: string;
  kind: 'image' | 'file' | 'audio';
};
export type Outgoing = {
  id: string;
  room: string;
  peer: string;
  user: string;
  content: string;
  created: number;
  attachment: Attachment | null;
  failed?: boolean;
  attempted?: boolean;
};
export const outboxEvent = 'rafeeq.competition.outbox';
const prefix = (user: string) => 'rafeeq.competition.queue.' + user + '.';
const key = (m: Outgoing) => prefix(m.user) + m.id;
const signal = (m: Outgoing, sent = false) =>
  DeviceEventEmitter.emit(outboxEvent, { user: m.user, peer: m.peer, sent });
export async function queued(user: string) {
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(prefix(user)));
  if (!keys.length) return [];
  return (await AsyncStorage.multiGet(keys))
    .flatMap(([k, value]) => {
      if (!value) return [];
      const m: Outgoing = JSON.parse(value);
      return m.user === user && key(m) === k ? [m] : [];
    })
    .sort((a, b) => a.created - b.created);
}
export async function enqueue(m: Outgoing) {
  await AsyncStorage.setItem(key(m), JSON.stringify(m));
  signal(m);
}
export async function discard(m: Outgoing) {
  await AsyncStorage.removeItem(key(m));
  signal(m);
}
async function deliver(m: Outgoing) {
  const client = supabase!;
  if (m.attempted) {
    const { data, error } = await client
      .from('competition_messages')
      .select('id')
      .eq('id', m.id)
      .eq('sender_id', m.user)
      .eq('room_id', m.room)
      .maybeSingle();
    if (error) throw error;
    if (data) return;
  }
  await AsyncStorage.setItem(key(m), JSON.stringify({ ...m, attempted: true }));
  let extra = {};
  const a = m.attachment;
  if (a) {
    const file = new File(a.uri);
    if (!file.exists || file.size < 1 || file.size > 10485760)
      throw Error('Attachment unavailable');
    const ext =
      a.kind === 'audio'
        ? 'm4a'
        : a.mime === 'image/png'
          ? 'png'
          : a.mime === 'image/webp'
            ? 'webp'
            : a.kind === 'image'
              ? 'jpg'
              : a.mime === 'application/pdf'
                ? 'pdf'
                : a.mime === 'text/plain'
                  ? 'txt'
                  : 'docx';
    const path = m.room + '/' + m.user + '/' + m.id + '.' + ext;
    const { error } = await client.storage
      .from('rafeeq-chat')
      .upload(path, await file.arrayBuffer(), { contentType: a.mime, upsert: false });
    // A previous upload can succeed before its acknowledgement is lost.
    if (
      error &&
      !('statusCode' in error && String(error.statusCode) === '409') &&
      error.message !== 'The resource already exists'
    )
      throw error;
    extra = {
      kind: a.kind,
      attachment_path: path,
      attachment_name: a.name.slice(0, 180),
      attachment_mime: a.mime,
      attachment_size: file.size,
    };
  }
  const { error } = await client
    .from('competition_messages')
    .insert({ id: m.id, room_id: m.room, sender_id: m.user, content: m.content, ...extra });
  if (error) throw error;
}
const running = new Set<string>();
const repeat = new Set<string>();
type Notify = (id: string) => Promise<{ ok: boolean }>;
export async function flushOutbox(user: string, notify: Notify) {
  if (!supabase) return;
  if (running.has(user)) {
    repeat.add(user);
    return;
  }
  running.add(user);
  try {
    for (const m of await queued(user)) {
      if ((await supabase.auth.getSession()).data.session?.user.id !== user) return;
      if (!(await AsyncStorage.getItem(key(m)))) continue;
      try {
        await deliver(m);
      } catch {
        if (await AsyncStorage.getItem(key(m)))
          await enqueue({ ...m, attempted: true, failed: true });
        continue;
      }
      // Push acceptance is separate from the recipient's delivery receipt.
      void notify(m.id)
        .then((result) => {
          if (!result.ok)
            DeviceEventEmitter.emit(outboxEvent, { user, peer: m.peer, pushFailed: true });
        })
        .catch(() => undefined);
      await AsyncStorage.removeItem(key(m));
      signal(m, true);
    }
  } catch {
    // Keep durable entries for the next foreground or connection retry.
  } finally {
    running.delete(user);
    if (repeat.delete(user)) void flushOutbox(user, notify);
  }
}
