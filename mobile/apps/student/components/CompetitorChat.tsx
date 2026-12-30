import {badgeRead} from '../lib/chat-badge';
import { Text, TextInput } from './Typography';
import { useAppearance, nightStyles } from '../lib/appearance';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  DeviceEventEmitter,
  Image,
  Keyboard,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { File } from 'expo-file-system';
import {
  useAudioRecorder,
  useAudioRecorderState,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
} from 'expo-audio';
import { AppSurface, GlassPanel, Material, palette, pearlGlass } from './AppSurface';
import { KeyboardFrame } from './KeyboardFrame';
import { JewelButton, TitleBar } from './Premium';
import { notifyCompetitionMessage } from '../lib/competition-push';
import {
  type Attachment,
  type Outgoing,
  enqueue,
  queued,
  outboxEvent,
  flushOutbox,
  discard,
} from '../lib/competition-outbox';
import { supabase } from '../lib/supabase';
type Contact = {
  peer_id: string;
  display_name: string;
  country_code: string;
  room_id: string;
  online: boolean | null;
  match_count: number;
  last_seen?: string | null;
};
type Msg = {
  delivered?: boolean;
  id: string;
  room_id: string;
  sender_id: string;
  content: string;
  created_at: string;
  kind: 'text' | 'image' | 'file' | 'audio';
  attachment_path: string | null;
  attachment_name: string | null;
  attachment_mime: string | null;
  attachment_size: number | null;
};
type PeerState = { peer_read_at: string | null; peer_read_id: string | null; peer_typing: boolean };

const bucket = 'rafeeq-chat';
const allowed = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'audio/mp4',
  'audio/m4a',
  'audio/aac',
  'audio/mpeg',
  'audio/wav',
];
const emoji =
  '😀 😄 😂 🤣 😊 😍 😎 🤔 😅 😭 😴 😇 😁 😉 😘 😋 😮 😢 😡 🥳 🤩 👍 👎 👏 🙌 🤝 💪 ✌️ ❤️ 💛 💙 💯 🔥 ⭐ 🎉 🏆 📚 📖 📝 ✏️ ✅ ❌ 💡 🎓'.split(
    ' ',
  );
const sort = (rows: Msg[]) =>
  rows.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
export function CompetitorChat({
  visible,
  close,
  userId,
  locale,
  initialPeer,
}: {
  visible: boolean;
  close: () => void;
  userId: string;
  locale: 'ar' | 'en';
  initialPeer?: string;
}) {
  const { dark } = useAppearance();
  const s = dark ? nightStyles(baseStyles) : baseStyles;

  const ar = locale === 'ar';
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [peer, setPeer] = useState(initialPeer ?? '');
  const [error, setError] = useState('');
  useEffect(() => {
    const client = supabase;
    if (!visible || !client || !userId) return;
    let live = true;
    let fetching = false;
    const refresh = async () => {
      if (fetching) return;
      fetching = true;
      try {
        const { data, error } = await client.rpc('rafeeq_chat_contacts');
        if (live) {
          if (error) {
            setContacts((previous) => previous.map((c) => ({ ...c, online: null })));
            setError(ar ? 'تعذر تحميل المحادثات' : 'Could not load chats');
          } else {
            setContacts((data ?? []) as Contact[]);
            setError('');
          }
        }
      } catch {
        if (live) {
          setContacts((previous) => previous.map((c) => ({ ...c, online: null })));
          setError(ar ? 'تعذر تحميل المحادثات' : 'Could not load chats');
        }
      } finally {
        fetching = false;
      }
    };
    const resume = () => {
      void client.rpc('rafeeq_touch_presence', { is_online: true });
      void refresh();
    };
    if (AppState.currentState !== 'background' && AppState.currentState !== 'inactive') resume();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') resume();
    });
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void refresh();
    }, 15000);
    return () => {
      live = false;
      clearInterval(timer);
      sub.remove();
    };
  }, [visible, userId, ar]);
  useEffect(() => {
    if (!visible || !initialPeer) return;
    const timer = setTimeout(() => setPeer(initialPeer), 0);
    return () => clearTimeout(timer);
  }, [visible, initialPeer]);
  const contact = contacts.find((c) => c.peer_id === peer);
  const exit = () => {
    Keyboard.dismiss();
    setPeer('');
    close();
  };
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={peer ? () => setPeer('') : exit}>
      <AppSurface>
        <View style={s.page}>
          {contact ? (
            <Conversation
              key={contact.peer_id}
              contact={contact}
              userId={userId}
              ar={ar}
              back={() => {
                Keyboard.dismiss();
                setPeer('');
              }}
            />
          ) : (
            <>
              <TitleBar title={ar ? 'محادثات المنافسين' : 'Competitor chats'} onBack={exit} />
              {error ? <Text style={s.error}>{error}</Text> : null}
              <ScrollView contentContainerStyle={{ gap: 9 }}>
                {contacts.length === 0 ? (
                  <GlassPanel style={s.contact}>
                    <Text style={s.label}>
                      {ar
                        ? 'تظهر هنا محادثات الطلاب الذين تنافست معهم.'
                        : 'Past opponents appear here.'}
                    </Text>
                  </GlassPanel>
                ) : (
                  contacts.map((c) => (
                    <Pressable
                      key={c.peer_id}
                      onPress={() => setPeer(c.peer_id)}
                      style={s.contact}
                      accessibilityRole="button"
                    >
                      <View style={s.avatar}>
                        <Text style={s.avatarText}>{c.display_name?.slice(0, 1) || '؟'}</Text>
                      </View>
                      <View style={{ flex: 1, gap: 4 }}>
                        <Text style={s.heading}>
                          {c.display_name}{' '}
                          {c.country_code === 'EG' ? '🇪🇬' : c.country_code === 'JO' ? '🇯🇴' : ''}
                        </Text>
                        <Text
                          style={{
                            color: c.online
                              ? dark
                                ? '#8BF1BA'
                                : '#116338'
                              : dark
                                ? '#F5E5CA'
                                : palette.muted,
                            fontSize: 12,
                          }}
                        >
                          {c.online === null
                            ? ar
                              ? '○ تعذر التحقق'
                              : '○ Status unavailable'
                            : c.online
                              ? ar
                                ? '● متصل الآن'
                                : '● Online'
                              : (ar ? '○ غير متصل' : '○ Offline') +
                                (c.last_seen
                                  ? ' · ' +
                                    (ar ? 'آخر ظهور: ' : 'Last seen: ') +
                                    new Date(c.last_seen).toLocaleString(ar ? 'ar' : 'en')
                                  : '')}{' '}
                          · {c.match_count} {ar ? 'منافسة' : 'matches'}
                        </Text>
                      </View>
                      <Text style={s.label}>‹</Text>
                    </Pressable>
                  ))
                )}
              </ScrollView>
            </>
          )}
        </View>
      </AppSurface>
    </Modal>
  );
}
function Conversation({
  contact,
  userId,
  ar,
  back,
}: {
  contact: Contact;
  userId: string;
  ar: boolean;
  back: () => void;
}) {
  const { dark } = useAppearance();
  const s = dark ? nightStyles(baseStyles) : baseStyles;

  const [rows, setRows] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [attachment, setAttachment] = useState<Attachment | null>(null);
  const sending = useRef(false);
  const pending = useRef<{ id: string; room: string; input: string; uri?: string } | null>(null);
  const draftKey = 'rafeeq.competition.draft.' + userId + '.' + contact.peer_id;
  useEffect(() => {
    let live = true;
    void AsyncStorage.getItem(draftKey)
      .then((value) => {
        if (!live || !value) return;
        const draft = JSON.parse(value);
        if (typeof draft.input === 'string') setInput(draft.input);
        if (draft.pending?.id && draft.pending?.room) pending.current = draft.pending;
        if (draft.attachment?.uri) setAttachment(draft.attachment);
      })
      .catch(() => undefined)
      .finally(() => {
        if (live) setReady(true);
      });
    return () => {
      live = false;
    };
  }, [draftKey]);
  const [error, setError] = useState('');
  const [panel, setPanel] = useState<'none' | 'emoji' | 'attach'>('none');
  const [more, setMore] = useState(false);
  useEffect(() => {
    if (!ready || sending.current) return;
    const save =
      input || attachment
        ? AsyncStorage.setItem(
            draftKey,
            JSON.stringify({ input, attachment, pending: pending.current }),
          )
        : AsyncStorage.removeItem(draftKey);
    void save.catch(() => undefined);
  }, [ready, input, attachment, draftKey]);
  const nearEnd = useRef(true);
  const [outgoing, setOutgoing] = useState<Outgoing[]>([]);
  const [pushNote, setPushNote] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const first = useRef(true);
  const [peerState, setPeerState] = useState<PeerState | null>(null);
  const lastRead = useRef(''),
    lastTyping = useRef(0),
    refreshing = useRef(false);
  const signal = useCallback(
    async (readMessage: string | null = null, isTyping: boolean | null = null) => {
      const client = supabase;
      if (!client || AppState.currentState === 'background' || AppState.currentState === 'inactive')
        return;
      try {
        const { data, error } = await client.rpc('rafeeq_chat_signal', {
          requested_peer: contact.peer_id,
          read_message: readMessage,
          is_typing: isTyping,
        });
        if (!error) {
          const row = Array.isArray(data) ? data[0] : data;
          if (row) setPeerState(row as PeerState);
          if (readMessage) lastRead.current = readMessage;
        }
      } catch {
        /* Message delivery is independent of presence signals. */
      }
    },
    [contact.peer_id],
  );
  const changeInput = (value: string) => {
    setInput(value);
    const now = Date.now();
    if (value.trim() && now - lastTyping.current >= 4500) {
      lastTyping.current = now;
      void signal(null, true);
    } else if (!value.trim() && lastTyping.current) {
      lastTyping.current = 0;
      void signal(null, false);
    }
  };
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recording = useAudioRecorderState(recorder);
  useEffect(() => {
    if (!recording.isRecording || recording.durationMillis < 120000) return;
    void recorder
      .stop()
      .then(async () => {
        await setAudioModeAsync({ allowsRecording: false });
        if (recorder.uri)
          setAttachment({ uri: recorder.uri, name: 'voice.m4a', mime: 'audio/mp4', kind: 'audio' });
      })
      .catch(() => setError(ar ? 'تعذر حفظ التسجيل' : 'Could not save recording'));
  }, [recording.isRecording, recording.durationMillis, recorder, ar]);
  const refresh = useCallback(async () => {
    if (refreshing.current) return;
    refreshing.current = true;
    try {
      const { data, error } = await supabase!.rpc('rafeeq_chat_messages', {
        requested_peer: contact.peer_id,
      });
      if (error) {
        setError(ar ? 'تعذر تحديث الرسائل' : 'Could not refresh messages');
        return;
      }
      const fresh = (data ?? []) as Msg[];
      const ids = fresh.slice(0, 100).map((m) => m.id);
      if (ids.length) {
        const result = await supabase!.rpc('rafeeq_receipts', { peer: contact.peer_id, ids });
        const delivered = new Set(
          (result.data ?? []).map((row: { message_id: string }) => row.message_id),
        );
        for (const m of fresh) m.delivered = delivered.has(m.id);
      }
      const newest = fresh.find((m) => m.sender_id === contact.peer_id);
      if(nearEnd.current)badgeRead(fresh.map(m=>m.id));
      void signal(nearEnd.current && newest && newest.id !== lastRead.current ? newest.id : null);
      setRows((old) =>
        sort(Array.from(new Map([...old, ...fresh].map((m) => [m.id, m])).values())),
      );
      if (first.current) {
        setMore(fresh.length === 100);
        first.current = false;
        requestAnimationFrame(() => scroll.current?.scrollToEnd({ animated: false }));
      }
    } catch {
      setError(ar ? 'تعذر تحديث الرسائل' : 'Could not refresh messages');
    } finally {
      refreshing.current = false;
    }
  }, [contact.peer_id, ar, signal]);
  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let ready = false;
    const firstLoad = setTimeout(() => void refresh(), 0);
    const channel = client
      .channel('competitor-thread:' + contact.room_id)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'competition_messages',
          filter: 'room_id=eq.' + contact.room_id,
        },
        () => void refresh(),
      )
      .subscribe((status) => {
        ready = status === 'SUBSCRIBED';
        if (ready) {
          void refresh();
          void flushOutbox(userId, notifyCompetitionMessage);
        }
      });
    let last = Date.now();
    const timer = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      const interval = ready ? 10000 : 2500;
      if (Date.now() - last >= interval) {
        last = Date.now();
        void refresh();
      }
    }, 500);
    const resume = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => {
      clearTimeout(firstLoad);
      clearInterval(timer);
      resume.remove();
      void client.removeChannel(channel);
    };
  }, [refresh, contact.room_id, userId]);
  useEffect(() => {
    let live = true;
    const update = () =>
      void queued(userId)
        .then((list) => {
          if (live) setOutgoing(list.filter((m) => m.peer === contact.peer_id));
        })
        .catch(() => undefined);
    const listener = DeviceEventEmitter.addListener(outboxEvent, (event) => {
      if (event.user !== userId || event.peer !== contact.peer_id) return;
      update();
      if (event.sent) void refresh();
      if (event.pushFailed) setPushNote(true);
    });
    update();
    void flushOutbox(userId, notifyCompetitionMessage);
    return () => {
      live = false;
      listener.remove();
    };
  }, [userId, contact.peer_id, refresh]);
  async function loadOlder() {
    if (!rows[0] || !supabase) return;
    const { data, error } = await supabase.rpc('rafeeq_chat_messages', {
      requested_peer: contact.peer_id,
      before_time: rows[0].created_at,
      before_id: rows[0].id,
    });
    if (error) {
      setError(ar ? 'تعذر تحميل الرسائل السابقة' : 'Could not load earlier messages');
      return;
    }
    const older = (data ?? []) as Msg[];
    setMore(older.length === 100);
    setRows((old) => sort(Array.from(new Map([...old, ...older].map((m) => [m.id, m])).values())));
  }
  async function choose(kind: 'image' | 'file' | 'camera') {
    try {
      Keyboard.dismiss();
      setPanel('none');
      if (kind === 'file') {
        const result = await DocumentPicker.getDocumentAsync({
          type: allowed.filter((t) => !t.startsWith('audio/') && !t.startsWith('image/')),
          copyToCacheDirectory: true,
        });
        const a = result.assets?.[0];
        if (!result.canceled && a)
          setAttachment({
            uri: a.uri,
            name: a.name,
            mime: a.mimeType ?? 'application/octet-stream',
            kind: 'file',
          });
      } else {
        if (kind === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted)
          throw Error('Camera permission');
        const result =
          kind === 'camera'
            ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 })
            : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
        const a = result.assets?.[0];
        if (!result.canceled && a)
          setAttachment({
            uri: a.uri,
            name: a.fileName ?? 'photo.jpg',
            mime: a.mimeType ?? 'image/jpeg',
            kind: 'image',
          });
      }
    } catch {
      setError(ar ? 'تعذر اختيار المرفق' : 'Could not select attachment');
    }
  }
  async function voice() {
    try {
      setPanel('none');
      Keyboard.dismiss();
      if (recording.isRecording) {
        await recorder.stop();
        await setAudioModeAsync({ allowsRecording: false });
        if (recorder.uri)
          setAttachment({ uri: recorder.uri, name: 'voice.m4a', mime: 'audio/mp4', kind: 'audio' });
      } else {
        if (!(await requestRecordingPermissionsAsync()).granted)
          throw Error('Microphone permission');
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        await recorder.prepareToRecordAsync();
        recorder.record();
      }
    } catch {
      setError(
        ar
          ? 'تعذر تسجيل الصوت. تحقق من إذن الميكروفون'
          : 'Could not record. Check microphone permission',
      );
    }
  }
  async function send() {
    if (
      !supabase ||
      !ready ||
      sending.current ||
      busy ||
      recording.isRecording ||
      (!input.trim() && !attachment)
    )
      return;
    sending.current = true;
    setPanel('none');
    setBusy(true);
    setError('');
    try {
      if (attachment) {
        const file = new File(attachment.uri);
        if (
          !allowed.includes(attachment.mime) ||
          !file.exists ||
          file.size < 1 ||
          file.size > 10485760
        )
          throw Error('Invalid attachment');
      }
      const previous = pending.current;
      const retry = previous && previous.input === input && previous.uri === attachment?.uri;
      const m: Outgoing = {
        id: retry ? previous.id : Crypto.randomUUID(),
        room: retry ? previous.room : contact.room_id,
        user: userId,
        peer: contact.peer_id,
        created: Date.now(),
        content: input.trim() || (ar ? 'مرفق' : 'Attachment'),
        attachment,
        attempted: !!retry,
      };
      await enqueue(m);
      pending.current = null;
      await AsyncStorage.removeItem(draftKey).catch(() => undefined);
      changeInput('');
      setAttachment(null);
      nearEnd.current = true;
      void flushOutbox(userId, notifyCompetitionMessage);
    } catch {
      setError(
        ar
          ? 'تعذر الحفظ. تحقق من مساحة الجهاز وحجم المرفق (حتى 10 ميجابايت).'
          : 'Could not queue message. Check storage and attachment size (up to 10 MB).',
      );
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  return (
    <KeyboardFrame>
      <View style={{ flex: 1, minHeight: 0, gap: 8 }}>
        <TitleBar
          title={contact.display_name}
          onBack={() => {
            if (recording.isRecording) void recorder.stop();
            void setAudioModeAsync({ allowsRecording: false });
            back();
          }}
        />
        <Text
          style={{
            textAlign: 'center',
            alignSelf: 'center',
            paddingHorizontal: 14,
            paddingVertical: 5,
            borderRadius: 15,
            overflow: 'hidden',
            backgroundColor: contact.online
              ? dark
                ? '#153D2C'
                : '#E0F6E9'
              : dark
                ? '#453527'
                : '#FFF6E6',
            color: contact.online
              ? dark
                ? '#8BF1BA'
                : '#116338'
              : dark
                ? '#F5E5CA'
                : palette.muted,
            fontWeight: '700',
          }}
        >
          {contact.online && peerState?.peer_typing
            ? ar
              ? 'يكتب الآن…'
              : 'Typing…'
            : contact.online === null
              ? ar
                ? '○ تعذر التحقق'
                : '○ Status unavailable'
              : contact.online
                ? ar
                  ? '● متصل الآن'
                  : '● Online'
                : (ar ? '○ غير متصل' : '○ Offline') +
                  (contact.last_seen
                    ? ' · ' +
                      (ar ? 'آخر ظهور: ' : 'Last seen: ') +
                      new Date(contact.last_seen).toLocaleString(ar ? 'ar' : 'en')
                    : '')}
        </Text>
        <ScrollView
          ref={scroll}
          scrollEventThrottle={100}
          onScroll={({ nativeEvent: e }) => {
            nearEnd.current =
              e.contentSize.height - e.layoutMeasurement.height - e.contentOffset.y < 70;
          }}
          style={{ flex: 1, minHeight: 0 }}
          contentContainerStyle={s.thread}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => {
            if (nearEnd.current) scroll.current?.scrollToEnd({ animated: false });
          }}
        >
          {more && (
            <JewelButton
              label={ar ? 'الرسائل السابقة' : 'Earlier messages'}
              onPress={() => void loadOlder()}
            />
          )}
          {rows.map((m) => (
            <Bubble
              key={m.id}
              message={m}
              mine={m.sender_id === userId}
              read={
                !!peerState?.peer_read_at &&
                (Date.parse(m.created_at) < Date.parse(peerState.peer_read_at) ||
                  (Date.parse(m.created_at) === Date.parse(peerState.peer_read_at) &&
                    m.id <= (peerState.peer_read_id ?? '')))
              }
              ar={ar}
            />
          ))}
          {outgoing
            .filter((m) => !rows.some((row) => row.id === m.id))
            .map((m) => (
              <View key={m.id} style={[s.bubble, s.mine]}>
                <Text style={s.label}>{m.content}</Text>
                <Text style={s.label}>
                  {m.failed
                    ? ar
                      ? '◷ بانتظار الاتصال · إعادة المحاولة تلقائيًا'
                      : '◷ Queued · Retrying automatically'
                    : ar
                      ? '◷ جارٍ الإرسال…'
                      : '◷ Sending…'}
                </Text>
                {m.failed && (
                  <View style={{ flexDirection: 'row', gap: 18 }}>
                    <Pressable
                      accessibilityRole="button"
                      style={{ paddingVertical: 10 }}
                      onPress={() => void flushOutbox(userId, notifyCompetitionMessage)}
                    >
                      <Text style={s.label}>{ar ? 'إعادة المحاولة' : 'Retry'}</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      style={{ paddingVertical: 10 }}
                      onPress={() => void discard(m).catch(() => undefined)}
                    >
                      <Text style={s.label}>{ar ? 'إيقاف المحاولات' : 'Stop retrying'}</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            ))}
        </ScrollView>
        {error ? (
          <Text accessibilityRole="alert" style={s.error}>
            {error}
          </Text>
        ) : null}
        {pushNote && (
          <Pressable onPress={() => setPushNote(false)}>
            <Text style={{ color: dark ? '#F8EDE1' : '#493722', textAlign: 'center', padding: 6 }}>
              {ar
                ? 'حُفظت الرسالة. تعذّر تأكيد إرسال الإشعار.  ×'
                : 'Message saved. Push unconfirmed.  ×'}
            </Text>
          </Pressable>
        )}
        {attachment && (
          <GlassPanel style={s.preview}>
            <Text style={[s.label, { flex: 1 }]} numberOfLines={1}>
              {attachment.name}
            </Text>
            <Pressable
              accessibilityLabel={ar ? 'حذف المرفق' : 'Remove attachment'}
              disabled={busy}
              onPress={() => setAttachment(null)}
            >
              <Text style={s.heading}>×</Text>
            </Pressable>
          </GlassPanel>
        )}
        {recording.isRecording && (
          <Text style={{ color: '#B33333', textAlign: 'center', fontWeight: '800' }}>
            {ar ? '● تسجيل صوتي' : '● Recording'} {Math.floor(recording.durationMillis / 1000)}s
          </Text>
        )}
        <GlassPanel style={s.composer}>
          <Pressable
            disabled={!ready || busy || recording.isRecording}
            accessibilityLabel={ar ? 'إرفاق' : 'Attach'}
            onPress={() => {
              Keyboard.dismiss();
              setPanel(panel === 'attach' ? 'none' : 'attach');
            }}
            style={s.circle}
          >
            <Text style={s.symbol}>+</Text>
          </Pressable>
          <Pressable
            disabled={!ready || busy || recording.isRecording}
            accessibilityLabel={ar ? 'إيموجي' : 'Emoji'}
            onPress={() => {
              Keyboard.dismiss();
              setPanel(panel === 'emoji' ? 'none' : 'emoji');
            }}
            style={s.circle}
          >
            <Text style={s.symbol}>☺</Text>
          </Pressable>
          <TextInput
            value={input}
            onChangeText={changeInput}
            onFocus={() => setPanel('none')}
            editable={ready && !busy && !recording.isRecording}
            placeholder={ar ? 'اكتب رسالة...' : 'Write a message...'}
            placeholderTextColor={palette.muted}
            style={s.input}
            multiline
            maxLength={500}
          />
          {input.trim() || attachment ? (
            <Pressable
              accessibilityLabel={ar ? 'إرسال' : 'Send'}
              disabled={busy || recording.isRecording}
              onPress={() => void send()}
              style={s.send}
            >
              <Material gold radius={21} />
              {busy ? <ActivityIndicator /> : <Text style={s.symbol}>➜</Text>}
            </Pressable>
          ) : (
            <Pressable
              accessibilityLabel={ar ? 'تسجيل صوت' : 'Record voice'}
              disabled={!ready || busy}
              onPress={() => void voice()}
              style={s.send}
            >
              <Material gold radius={21} />
              <Text style={s.symbol}>{recording.isRecording ? '■' : '🎙'}</Text>
            </Pressable>
          )}
        </GlassPanel>
        {panel === 'attach' && (
          <View style={s.attachmentBar}>
            {(['file', 'image', 'camera'] as const).map((k) => (
              <Pressable key={k} onPress={() => void choose(k)} style={s.attachButton}>
                <Text style={{ fontSize: 23 }}>
                  {k === 'file' ? '📄' : k === 'image' ? '▧' : '📷'}
                </Text>
                <Text style={s.label}>
                  {ar ? { file: 'ملف', image: 'صورة', camera: 'كاميرا' }[k] : k}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
        {panel === 'emoji' && (
          <ScrollView
            style={{ maxHeight: 190 }}
            contentContainerStyle={s.emojis}
            keyboardShouldPersistTaps="always"
          >
            {emoji.map((e) => (
              <Pressable
                key={e}
                accessibilityRole="button"
                disabled={input.length + e.length > 500 || busy}
                onPress={() => changeInput(input + e)}
                style={{ padding: 7 }}
              >
                <Text style={{ fontSize: 25 }}>{e}</Text>
              </Pressable>
            ))}
          </ScrollView>
        )}
      </View>
    </KeyboardFrame>
  );
}
function Bubble({
  message,
  mine,
  read,
  ar,
}: {
  message: Msg;
  mine: boolean;
  read: boolean;
  ar: boolean;
}) {
  const { dark } = useAppearance();
  const s = dark ? nightStyles(baseStyles) : baseStyles;

  const [url, setUrl] = useState('');
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!message.attachment_path || !supabase) return;
    let active = true;
    const refresh = async () => {
      const { data, error } = await supabase!.storage
        .from(bucket)
        .createSignedUrl(message.attachment_path!, 900);
      if (active) {
        setError(!!error);
        if (data) setUrl(data.signedUrl);
      }
    };
    void refresh();
    const timer = setInterval(() => void refresh(), 780000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [message.attachment_path]);
  const color = dark ? '#FFF9F0' : '#281C10';
  const status = read
    ? ar
      ? 'تمت القراءة'
      : 'Read'
    : message.delivered
      ? ar
        ? 'تم التسليم'
        : 'Delivered'
      : ar
        ? 'قبِلها الخادم'
        : 'Saved on server';
  return (
    <View
      style={[
        s.bubble,
        mine ? s.mine : s.theirs,
        mine
          ? {
              backgroundColor: dark ? '#88551DE6' : '#F5C36DCC',
              borderColor: dark ? '#FFC876' : '#A86A17',
            }
          : {
              backgroundColor: dark ? '#34291DED' : '#FFFCF5CC',
              borderColor: dark ? '#C6B8D6' : '#C7BAA8',
            },
      ]}
      testID={mine ? 'my-chat-message' : 'opponent-chat-message'}
    >
      <Text
        style={{
          fontWeight: '800',
          fontSize: 12,
          color: mine ? (dark ? '#FFE0A6' : '#5E3303') : dark ? '#E3D7FE' : '#574767',
        }}
      >
        {mine ? (ar ? 'أنت' : 'You') : ar ? 'المنافس' : 'Opponent'}
      </Text>
      {message.kind === 'image' && url ? (
        <Pressable onPress={() => void Linking.openURL(url)}>
          <Image source={{ uri: url }} style={s.image} resizeMode="contain" />
        </Pressable>
      ) : message.kind === 'audio' && url ? (
        <VoicePlayer url={url} ar={ar} />
      ) : message.kind === 'file' && url ? (
        <Pressable onPress={() => void Linking.openURL(url)} style={s.preview}>
          <Text style={{ fontSize: 22 }}>📄</Text>
          <Text numberOfLines={2} style={{ color, flex: 1, fontWeight: '700' }}>
            {message.attachment_name}
          </Text>
        </Pressable>
      ) : message.attachment_path ? (
        <Text style={{ color }}>
          {error
            ? ar
              ? 'تعذر فتح المرفق'
              : 'Attachment unavailable'
            : ar
              ? 'تحميل المرفق…'
              : 'Loading attachment…'}
        </Text>
      ) : null}
      <Text style={{ color, fontSize: 15, lineHeight: 22 }}>{message.content}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        <Text style={{ fontSize: 12, color }}>
          {new Date(message.created_at).toLocaleTimeString(ar ? 'ar' : 'en', {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </Text>
        {mine && (
          <View
            accessible
            accessibilityLabel={status}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 5,
              borderRadius: 14,
              paddingHorizontal: 8,
              paddingVertical: 2,
              backgroundColor: read
                ? dark
                  ? '#153D2C'
                  : '#E0F6E9'
                : dark
                  ? '#241C16CC'
                  : '#FFFBF1DD',
            }}
          >
            <Text
              style={{
                fontSize: 17,
                fontWeight: '800',
                letterSpacing: -3,
                paddingRight: 3,
                color: read ? (dark ? '#8BF1BA' : '#116338') : color,
              }}
            >
              {read || message.delivered ? '✓✓' : '✓'}
            </Text>
            <Text
              style={{
                fontSize: 12,
                fontWeight: '700',
                color: read ? (dark ? '#8BF1BA' : '#116338') : color,
              }}
            >
              {status}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}
function VoicePlayer({ url, ar }: { url: string; ar: boolean }) {
  const { dark } = useAppearance();
  const s = dark ? nightStyles(baseStyles) : baseStyles;
  const player = useAudioPlayer(url);
  const status = useAudioPlayerStatus(player);
  return (
    <Pressable
      style={s.voice}
      accessibilityLabel={ar ? 'تشغيل التسجيل' : 'Play recording'}
      onPress={() => {
        if (status.playing) player.pause();
        else {
          if (status.didJustFinish) void player.seekTo(0);
          player.play();
        }
      }}
    >
      <Text style={s.symbol}>{status.playing ? 'Ⅱ' : '▶'}</Text>
      <View style={{ flex: 1, height: 4, backgroundColor: '#D5D4D3', borderRadius: 3 }}>
        <View
          style={{
            width:
              (status.duration ? Math.min(100, (status.currentTime / status.duration) * 100) : 0) +
              '%',
            height: 4,
            backgroundColor: '#BA9C7A',
            borderRadius: 3,
          }}
        />
      </View>
      <Text style={{ color: palette.ink, fontSize: 11 }}>{Math.floor(status.duration || 0)}s</Text>
    </Pressable>
  );
}
const baseStyles = StyleSheet.create({
  page: { flex: 1, padding: 12, gap: 12 },
  contact: {
    ...pearlGlass,
    borderRadius: 16,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FBF5EE',
    borderColor: '#F0DBC3',
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: { color: '#7C6346', fontSize: 19, fontWeight: '800' },
  heading: { fontSize: 16, fontWeight: '800', color: palette.ink },
  label: { fontSize: 13, color: palette.ink, fontWeight: '600' },
  error: { backgroundColor: '#FCE4E4', color: '#9A2929', padding: 8, borderRadius: 10 },
  thread: {
    flexGrow: 1,
    gap: 9,
    padding: 8,
    direction: 'ltr',
    ...pearlGlass,
    borderRadius: 17,
  },
  bubble: { ...pearlGlass, maxWidth: '84%', padding: 11, borderRadius: 17, gap: 5, minWidth: 75 },
  mine: { alignSelf: 'flex-start', backgroundColor: '#F0DBC3', borderBottomLeftRadius: 4 },
  theirs: { alignSelf: 'flex-end', backgroundColor: '#FAF2E9', borderBottomRightRadius: 4 },
  image: { width: 200, height: 160, borderRadius: 12, backgroundColor: '#FFFFFF' },
  preview: { flexDirection: 'row', alignItems: 'center', padding: 8, gap: 9, borderRadius: 12 },
  composer: {
    ...pearlGlass,
    padding: 5,
    borderRadius: 25,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 4,
    flexShrink: 0,
  },
  circle: { width: 35, height: 40, alignItems: 'center', justifyContent: 'center' },
  send: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#F0DBC3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  symbol: { fontSize: 21, color: '#1E1C19', fontWeight: '800' },
  input: { flex: 1, minHeight: 42, maxHeight: 90, padding: 8, color: palette.ink, fontSize: 14 },
  attachmentBar: { flexDirection: 'row', gap: 8 },
  attachButton: {
    flex: 1,
    ...pearlGlass,
    padding: 10,
    borderRadius: 13,
    alignItems: 'center',
    gap: 4,
  },
  emojis: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    padding: 5,
  },
  voice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 7,
    borderRadius: 12,
    backgroundColor: '#FBF5EE',
    minWidth: 170,
  },
});
