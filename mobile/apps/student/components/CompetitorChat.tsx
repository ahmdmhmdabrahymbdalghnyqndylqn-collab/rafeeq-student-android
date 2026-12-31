import {reportFailure} from '../lib/error-monitor';
import { mergeMessages } from '../lib/chat-delivery';
import { ChatTicks } from './ChatTicks';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { VoicePlayer, silence } from './VoiceNote';
import { links, address } from '../lib/chat-links';
import { fetchMedia, transcribeNote, shareQuestion } from '../lib/chat-transfer';
import { Alert, PanResponder, Platform } from 'react-native';
import { SwipeReply } from './SwipeReply';
import { tap } from '../lib/feedback';
import { voiceName, dragVoice, quotePrefix, quoteParts } from '../lib/chat-gesture';
import { badgeRead } from '../lib/chat-badge';
import { Text, TextInput } from './Typography';
import { useAppearance, nightStyles } from '../lib/appearance';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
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
  const [loaded, setLoaded] = useState(false);
  const [retry, reload] = useState(0);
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
        const controller = new AbortController();
        let deadline:ReturnType<typeof setTimeout> | undefined;
        const contactsQuery = client.rpc('rafeeq_chat_contacts');
        const { data, error } = await Promise.race([
          typeof contactsQuery.abortSignal === 'function' ? contactsQuery.abortSignal(controller.signal) : contactsQuery,
          new Promise<never>((_,reject)=>{ deadline=setTimeout(()=>{controller.abort();reject(Error('timeout'));},10000); }),
        ]).finally(()=>clearTimeout(deadline));
        if (live) {
          if (error) {
            setContacts((previous) => previous.map((c) => ({ ...c, online: null })));
            setError(ar ? 'تعذر تحميل المحادثات' : 'Could not load chats');
          } else {
            setLoaded(true);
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
      void client.rpc('rafeeq_touch_presence', { is_online: true }).then(
        () => undefined,
        () => undefined,
      );
      void refresh();
    };
    if (AppState.currentState !== 'background' && AppState.currentState !== 'inactive') resume();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') resume();
    });
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void refresh();
    }, 9000);
    return () => {
      live = false;
      clearInterval(timer);
      sub.remove();
    };
  }, [visible, userId, ar, retry]);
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
              contacts={contacts}
              exitChat={exit}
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
                    {!error && <Text style={s.label}>
                      {!userId || !loaded
                        ? (ar ? 'جارٍ تحميل المحادثات…' : 'Loading chats…')
                        : (ar ? 'لا توجد محادثات لهذا الحساب. يظهر المنافس هنا بعد بدء المنافسة.' : 'No chats for this account. Start a match to see your opponent.')}
                    </Text>}
                    <Pressable accessibilityRole="button" style={{padding:14}} onPress={()=>{
                      if (!userId) { exit(); return; }
                      setError('');setLoaded(false);reload(n=>n+1);
                    }}>
                      <Text style={s.label}>{!userId ? (ar?'العودة للمنافسة':'Back') : (ar?'تحديث المحادثات':'Refresh chats')}</Text>
                    </Pressable>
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
const Action = ({
  name,
  action,
  dark,
  ink,
}: {
  name: string;
  action: () => void;
  dark: boolean;
  ink: string;
}) => (
  <Pressable
    accessibilityRole="button"
    onPress={action}
    style={{
      paddingHorizontal: 12,
      minHeight: 44,
      justifyContent: 'center',
      borderRadius: 17,
      backgroundColor: dark ? '#FFE9C318' : '#BD84401B',
    }}
  >
    <Text style={{ color: ink, fontWeight: '700', textAlign: 'center' }}>{name}</Text>
  </Pressable>
);
function Conversation({
  contacts,
  exitChat,
  contact,
  userId,
  ar,
  back,
}: {
  contacts: Contact[];
  exitChat: () => void;
  contact: Contact;
  userId: string;
  ar: boolean;
  back: () => void;
}) {
  const { dark } = useAppearance();
  const s = dark ? nightStyles(baseStyles) : baseStyles;

  const [avatar, setAvatar] = useState('');
  const [searching, setSearching] = useState(false);
  const [search, setSearch] = useState('');
  const { toggle } = useAppearance();
  useEffect(() => {
    let live = true;
    const bucket = supabase?.storage?.from('rafeeq-avatars');
    if (bucket)
      void bucket
        .createSignedUrl(contact.peer_id + '.jpg', 3600)
        .then(({ data }) => {
          if (live && data?.signedUrl) setAvatar(data.signedUrl);
        })
        .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [contact.peer_id]);
  const [rows, setRows] = useState<Msg[]>([]);
  const [replyId, replyTo] = useState('');
  const [prefix, setPrefix] = useState('');
  const field = useRef<import('react').ComponentRef<typeof TextInput>>(null);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [draftAttachment, setAttachment] = useState<Attachment | null>(null);
  const attachment = draftAttachment;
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
        if (draft.replyId) replyTo(draft.replyId);
        if (draft.pending?.id && draft.pending?.room) pending.current = draft.pending;
        if (typeof draft.prefix === 'string' && draft.prefix.length < 200) setPrefix(draft.prefix);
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
      input || attachment || prefix
        ? AsyncStorage.setItem(
            draftKey,
            JSON.stringify({ replyId, prefix, input, attachment, pending: pending.current }),
          )
        : AsyncStorage.removeItem(draftKey);
    void save.catch(() => undefined);
  }, [ready, input, attachment, prefix, replyId, draftKey]);
  const nearEnd = useRef(true);
  const offset = useRef(0);
  const restore = useRef<number | null>(null);
  useEffect(() => {
    let alive = true;
    const key = draftKey + '.scroll';
    void AsyncStorage.getItem(key)
      .then((value) => {
        if (alive && Number(value) > 0 && first.current) {
          restore.current = Number(value);
          nearEnd.current = false;
        }
      })
      .catch(() => undefined);
    return () => {
      alive = false;
      void AsyncStorage.setItem(key, String(nearEnd.current ? 0 : offset.current)).catch(
        () => undefined,
      );
    };
  }, [draftKey]);
  const [outgoing, setOutgoing] = useState<Outgoing[]>([]);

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
          if (row)
            setPeerState((old) =>
              old?.peer_read_at &&
              (!row.peer_read_at || Date.parse(old.peer_read_at) > Date.parse(row.peer_read_at))
                ? { ...old, peer_typing: row.peer_typing }
                : (row as PeerState),
            );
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
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true });
  const recording = useAudioRecorderState(recorder, 100);
  const samples = useRef<number[]>([]);
  const elapsed = useRef(0);
  const [wave, draw] = useState<number[]>([]);
  const [paused, pause] = useState(false);
  useEffect(() => {
    if (!recording.isRecording || paused || recording.durationMillis <= elapsed.current) return;
    elapsed.current = recording.durationMillis;
    const db = recording.metering;
    const level =
      typeof db === 'number' && Number.isFinite(db) ? Math.min(1, Math.max(0, (db + 58) / 58)) : 0;
    samples.current.push(level);
    draw(samples.current.slice(-30));
  }, [recording.durationMillis, recording.isRecording, recording.metering, paused]);
  function togglePause() {
    try {
      if (paused) recorder.record();
      else recorder.pause();
      pause(!paused);
      tap();
    } catch {
      voiceError();
    }
  }

  const [voiceMode, modeState] = useState<'idle' | 'hold' | 'lock' | 'stopping'>('idle');
  const mode = useRef(voiceMode);
  const at = useRef(0);
  const live = useRef(true);
  const startup = useRef<Promise<boolean>>(Promise.resolve(false));
  const setMode = (v: typeof voiceMode) => {
    mode.current = v;
    if (live.current) modeState(v);
  };
  const activeVoice = voiceMode !== 'idle';
  const voiceError = () => {
    if (live.current)
      setError(
        ar
          ? 'تعذّر التسجيل. تأكد من إذن الميكروفون وحاول مجددًا.'
          : 'Recording failed. Check microphone permission.',
      );
  };
  async function finishVoice(keep: boolean, direct = false) {
    if (mode.current === 'idle' || mode.current === 'stopping') return;
    setMode('stopping');
    try {
      if (await startup.current) {
        const ms = Math.max(recorder.getStatus().durationMillis || 0, elapsed.current);
        await recorder.stop();
        const uri = recorder.uri;
        if (uri && keep && live.current && Platform.OS === 'android' && new File(uri).size < 1024) {
          voiceError();
          return;
        }
        if (uri && keep && live.current) {
          const note: Attachment = {
            uri,
            name: voiceName(ms, samples.current),
            mime: 'audio/mp4',
            kind: 'audio',
          };
          setAttachment(note);
          if (direct) await send(note);
        } else if (uri) {
          const file = new File(uri);
          if (file.exists) file.delete();
        } else if (keep) voiceError();
      }
    } catch {
      voiceError();
    } finally {
      await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
      setMode('idle');
    }
  }
  function startVoice() {
    if (!ready || busy || mode.current !== 'idle') return;
    silence();
    setPanel('none');
    Keyboard.dismiss();
    setError('');
    samples.current = [];
    elapsed.current = 0;
    pause(false);
    draw([]);
    at.current = Date.now();
    setMode('hold');
    startup.current = (async () => {
      try {
        if (!(await requestRecordingPermissionsAsync()).granted) throw Error();
        if (!live.current || mode.current === 'stopping') return false;
        if (AppState.currentState === 'background') throw Error();
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        await recorder.prepareToRecordAsync();
        if (
          !live.current ||
          (mode.current as string) === 'stopping' ||
          (AppState.currentState as string) === 'background'
        ) {
          await recorder.stop().catch(() => {});
          await setAudioModeAsync({ allowsRecording: false });
          if (live.current) setMode('idle');
          return false;
        }
        recorder.record();
        return true;
      } catch {
        voiceError();
        await setAudioModeAsync({ allowsRecording: false }).catch(() => {});
        setMode('idle');
        return false;
      }
    })();
  }
  const voiceActions = useRef({ startVoice, finishVoice, enabled: false });
  useEffect(() => {
    voiceActions.current = { startVoice, finishVoice, enabled: ready && !busy };
  });
  useEffect(() => {
    live.current = true;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background' && mode.current !== 'idle')
        void voiceActions.current.finishVoice(false);
    });
    return () => {
      live.current = false;
      sub.remove();
      void voiceActions.current.finishVoice(false);
    };
  }, [recorder]);
  useEffect(() => {
    if (recording.isRecording && recording.durationMillis >= 120000) {
      const timer = setTimeout(() => void voiceActions.current.finishVoice(true), 0);
      return () => clearTimeout(timer);
    }
  }, [recording.isRecording, recording.durationMillis]);
  const startPoint = useRef({ x: 0, y: 0 });
  // PanResponder registers callbacks here. Refs are only read on touch events.
  const [mic] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => voiceActions.current.enabled,
      onPanResponderGrant: (e) => {
        startPoint.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
        if (mode.current === 'lock') return;
        else voiceActions.current.startVoice();
      },
      onPanResponderMove: (e, g) => {
        if (mode.current !== 'hold') return;
        const choice = dragVoice(
          e.nativeEvent.pageX - startPoint.current.x || g.dx,
          e.nativeEvent.pageY - startPoint.current.y || g.dy,
        );
        if (choice === 'lock') {
          tap();
          setMode('lock');
        }
        if (choice === 'discard') void voiceActions.current.finishVoice(false);
      },
      onPanResponderRelease: () => {
        if (mode.current !== 'hold') return;
        void voiceActions.current.finishVoice(
          Date.now() - at.current >= 350 && recorder.isRecording,
          true,
        );
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderTerminate: () => {
        if (mode.current === 'hold') void voiceActions.current.finishVoice(false);
      },
    }),
  );

  type Mark = {
    edited?: boolean;
    removed?: boolean;
    parent?: string;
    own?: string;
    other?: string;
    reactions?: string;
    received?: string;
    seen?: string;
  };
  const [marks, mark] = useState<Record<string, Mark>>({});
  const [muted, mute] = useState(false),
    [speaking, speak] = useState(false);
  const [selected, select] = useState<Msg | null>(null),
    [editing, edit] = useState<Msg | null>(null);
  const [filter, filterBy] = useState(''),
    [menu, showMenu] = useState(false),
    [forward, forwardTo] = useState(false);
  const [away, setAway] = useState(false),
    [highlight, highlightId] = useState('');
  const [favorites, stars] = useState<string[]>([]),
    [pinned, pin] = useState('');

  const [loadingHistory, loading] = useState(false);
  const marker = useRef('');
  const [count, badge] = useState(0);
  const positions = useRef<Record<string, number>>({});
  const jumpTo = useRef('');
  const [info, setInfo] = useState('');
  const [progress, processing] = useState(false);
  const act = useCallback(
    async (op: string, target?: string, val = '', ids: string[] = []) => {
      if (!supabase) return;
      const { data, error } = await supabase.rpc('chat45', {
        peer: contact.peer_id,
        op,
        target: target ?? null,
        val,
        ids,
      });
      if (error) throw error;
      if (data && !Array.isArray(data) && 'items' in data) {
        mark((old) => {
          const next = { ...old };
          for (const [id, item] of Object.entries((data.items ?? {}) as Record<string, Mark>)) {
            next[id] = {
              ...item,
              received: item.received || old[id]?.received,
              seen: item.seen || old[id]?.seen,
            };
          }
          return next;
        });
        mute(!!data.muted);
        speak(!!data.voice);
      }
    },
    [contact.peer_id],
  );
  useEffect(() => {
    void AsyncStorage.getItem(draftKey + '.stars')
      .then((raw) => {
        if (raw) {
          const d = JSON.parse(raw);
          stars(d.favorites);
          pin(d.pinned);
        }
      })
      .catch(() => undefined);
  }, [draftKey]);
  function saveStars(list: string[], p: string) {
    stars(list);
    pin(p);
    void AsyncStorage.setItem(
      draftKey + '.stars',
      JSON.stringify({ favorites: list, pinned: p }),
    ).catch(() => setError('تعذّر الحفظ'));
  }
  const bottom = useCallback(() => {
    nearEnd.current = true;
    setAway(false);
    badge(0);
    requestAnimationFrame(() => scroll.current?.scrollToEnd({ animated: false }));
  }, []);
  const keyboard = useCallback(
    (open: boolean) => {
      if (open && field.current?.isFocused()) bottom();
    },
    [bottom],
  );
  const actionError = () =>
    setError(
      ar
        ? 'تعذّر تنفيذ الطلب. تحقق من الاتصال وحاول مجددًا.'
        : 'Action failed. Check connection and retry.',
    );
  async function work(task: () => Promise<void>) {
    if (progress) return;
    processing(true);
    setError('');
    try {
      await task();
    } catch {
      actionError();
    } finally {
      processing(false);
    }
  }
  function clearFilter() {
    filterBy('');
    setSearching(false);
    setSearch('');
    showMenu(false);
  }
  async function history(wanted?: string) {
    if (!supabase || loadingHistory) return;
    let cursor = rows[0];
    if (!cursor || !more) return;
    loading(true);
    try {
      while (cursor) {
        const { data, error } = await supabase.rpc('rafeeq_chat_messages', {
          requested_peer: contact.peer_id,
          before_time: cursor.created_at,
          before_id: cursor.id,
        });
        if (error) throw error;
        const older = (data ?? []) as Msg[];
        if (!older.length || older[older.length - 1]?.id === cursor.id) break;
        setRows((old) => sort(mergeMessages(old, older)));
        void act(
          'state',
          undefined,
          '',
          older.map((m) => m.id),
        ).catch(() => undefined);
        setMore(older.length === 100);
        if (older.length < 100 || older.some((m) => m.id === wanted)) break;
        cursor = older[older.length - 1];
      }
    } catch {
      actionError();
    } finally {
      loading(false);
    }
  }
  function jump(id: string) {
    if (!id) return;
    clearFilter();
    nearEnd.current = false;
    jumpTo.current = id;
    highlightId(id);
    const go = () => {
      const y = positions.current[id];
      if (y !== undefined) {
        scroll.current?.scrollTo({ y: Math.max(0, y - 50), animated: true });
        jumpTo.current = '';
      }
    };
    void historyIfMissing();
    async function historyIfMissing() {
      if (!rows.some((m) => m.id === id)) await history(id);
      requestAnimationFrame(() => requestAnimationFrame(go));
      setTimeout(() => {
        highlightId('');
        jumpTo.current = '';
      }, 2000);
    }
  }
  function snippet(m: Msg) {
    return m.kind === 'audio'
      ? ar
        ? 'رسالة صوتية'
        : 'Voice note'
      : m.kind === 'image'
        ? ar
          ? 'صورة'
          : 'Photo'
        : m.attachment_name || quoteParts(m.content).body;
  }
  function reply(m: Msg) {
    if (busy || activeVoice || marks[m.id]?.removed) return;
    const next = quotePrefix(snippet(m));
    if (next.length + input.length > 4096) {
      setError(ar ? 'اختصر الرسالة أولاً' : 'Shorten the message');
      return;
    }
    edit(null);
    replyTo(m.id);
    setPrefix(next);
    setPanel('none');
    field.current?.focus();
    bottom();
  }
  const [expanded, expand] = useState(false);
  const [multi, pick] = useState<string[]>([]);
  const [anchor, place] = useState(70);
  const root = useRef<React.ElementRef<typeof View>>(null);
  const targets = useRef(new Map<string, React.ElementRef<typeof View>>());
  function openActions(m: Msg) {
    if (selected) {
      if (m.id === selected.id) {
        const next = rows.find((x) => multi.includes(x.id));
        select(next ?? null);
        pick(multi.filter((id) => id !== next?.id));
      } else pick(multi.includes(m.id) ? multi.filter((id) => id !== m.id) : [...multi, m.id]);
      return;
    }
    if (activeVoice || busy) return;
    tap();
    expand(false);
    pick([]);
    place(70);
    root.current?.measureInWindow((_x, y, _w, h) =>
      targets.current.get(m.id)?.measureInWindow((_a, top, _b, height) => {
        const rel = top - y;
        place(Math.max(62, Math.min(h - 58, rel >= 120 ? rel - 55 : rel + height + 3)));
      }),
    );

    Keyboard.dismiss();
    showMenu(false);
    select(m);
    forwardTo(false);
    void act('state', undefined, '', [m.id]).catch(() => undefined);
  }
  async function ask(m: Msg) {
    const photo =
      m.kind === 'image' && m.attachment_path
        ? {
            uri: (await fetchMedia(m.attachment_path)).uri,
            name: m.attachment_name || 'photo.jpg',
            mimeType: m.attachment_mime || 'image/jpeg',
          }
        : undefined;
    const nonce = shareQuestion(
      userId,
      photo && /^(مرفق|Attachment)$/.test(m.content)
        ? ar
          ? 'اشرح لي السؤال في الصورة'
          : 'Explain this image'
        : quoteParts(m.content).body,
      photo,
    );
    exitChat();
    router.navigate({ pathname: '/teacher', params: { tool: 'exercise', nonce } });
  }
  async function resend(m: Msg, c: Contact) {
    const attachment =
      m.kind !== 'text' && m.attachment_path
        ? {
            uri: (await fetchMedia(m.attachment_path)).uri,
            name: m.attachment_name!,
            kind: m.kind,
            mime: m.attachment_mime!,
          }
        : null;
    await enqueue({
      id: Crypto.randomUUID(),
      peer: c.peer_id,
      room: c.room_id,
      user: userId,
      content: quoteParts(m.content).body,
      attachment,
      created: new Date().getTime(),
    });
    void flushOutbox(userId, notifyCompetitionMessage);
    setInfo(ar ? 'تمت إضافة الرسالة للإرسال' : 'Message queued');
  }

  useEffect(() => {
    if (!recording.isRecording) return;
    const pulse = () => void act('voice', undefined, '1').catch(() => undefined);
    pulse();
    const t = setInterval(pulse, 8000);
    return () => {
      clearInterval(t);
      void act('voice', undefined, '0').catch(() => undefined);
    };
  }, [recording.isRecording, act]);
  const pendingRefresh = useRef(false);
  const refresh = useCallback(async () => {
    if (refreshing.current) {
      pendingRefresh.current = true;
      return;
    }
    refreshing.current = true;
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),12000);
    try {
      const query = supabase!.rpc('rafeeq_chat_messages', {
        requested_peer: contact.peer_id,
      });
      const {data,error}=await (query.abortSignal?.(controller.signal) ?? query);
      if (error) {
        reportFailure('chat.refresh');
        setError(ar ? 'تعذر تحديث الرسائل' : 'Could not refresh messages');
        return;
      }
      setError((old) =>
        old === 'تعذر تحديث الرسائل' || old === 'Could not refresh messages' ? '' : old,
      );
      const fresh = (data ?? []) as Msg[];
      if (marker.current && !nearEnd.current && fresh[0]?.id !== marker.current) {
        const n = fresh.findIndex((x) => x.id === marker.current);
        badge(
          (prev) =>
            prev +
            fresh.slice(0, n < 0 ? fresh.length : n).filter((x) => x.sender_id !== userId).length,
        );
      }
      marker.current = fresh[0]?.id || '';

      const instant = fresh.slice();
      setRows((old) => sort(mergeMessages(old, instant)));
      const ids = fresh.slice(0, 100).map((m) => m.id);
      if (ids.length) {
        const result = await supabase!.rpc('rafeeq_receipts', { peer: contact.peer_id, ids });
        const delivered = new Set(
          (result.data ?? []).map((row: { message_id: string }) => row.message_id),
        );
        if (!result.error)
          fresh.forEach((m, i) => {
            fresh[i] = { ...m, delivered: delivered.has(m.id) };
          });
      }
      const newest = fresh.find((m) => m.sender_id === contact.peer_id);
      const reading = nearEnd.current && !searching && AppState.currentState === 'active';
      void act(
        reading && newest && lastRead.current !== newest.id ? 'read' : 'state',
        undefined,
        '',
        ids,
      ).catch(() => undefined);
      if (reading) badgeRead(fresh.map((m) => m.id));
      void signal(reading && newest && newest.id !== lastRead.current ? newest.id : null);
      setRows((old) => sort(mergeMessages(old, fresh)));
      if (first.current) {
        setMore(fresh.length === 100);
        first.current = false;
        const pos = restore.current;
        restore.current = null;
        requestAnimationFrame(() =>
          pos
            ? scroll.current?.scrollTo({ y: pos, animated: false })
            : scroll.current?.scrollToEnd({ animated: false }),
        );
      }
    } catch {
      reportFailure('chat.refresh');
      setError(ar ? 'تعذر تحديث الرسائل' : 'Could not refresh messages');
    } finally {
      clearTimeout(timeout);
      refreshing.current = false;
      if (pendingRefresh.current) {
        pendingRefresh.current = false;
        void refresh();
      }
    }
  }, [contact.peer_id, ar, signal, act, userId, searching]);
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
        (event) => {
          const item = event.new as Msg;
          if (
            item.room_id === contact.room_id &&
            item.id &&
            typeof item.content === 'string' &&
            (item.sender_id === userId || item.sender_id === contact.peer_id)
          ) {
            setRows((old) => sort(mergeMessages(old, [item])));
          }
          void refresh();
        },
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
      const interval = ready ? 5000 : 3000;
      if (Date.now() - last >= interval) {
        last = Date.now();
        void refresh();
      }
    }, 500);
    const resume = AppState.addEventListener('change', (state) => {
      if (state === 'active') { void refresh(); void flushOutbox(userId, notifyCompetitionMessage); }
    });
    return () => {
      clearTimeout(firstLoad);
      clearInterval(timer);
      resume.remove();
      void client.removeChannel(channel);
    };
  }, [refresh, contact.peer_id, contact.room_id, userId]);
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
    void act(
      'state',
      undefined,
      '',
      older.map((item) => item.id),
    ).catch(() => undefined);
    setMore(older.length === 100);
    setRows((old) => sort(mergeMessages(old, older)));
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
  async function send(direct?: Attachment) {
    const attachment = direct ?? draftAttachment;
    if (
      !supabase ||
      !ready ||
      sending.current ||
      busy ||
      (!direct && recording.isRecording) ||
      (!input.trim() && !attachment)
    )
      return;
    sending.current = true;
    setPanel('none');
    setBusy(true);
    setError('');
    try {
      if (editing) {
        const parts = quoteParts(editing.content);
        const changed = (parts.quote ? quotePrefix(parts.quote) : '') + input.trim();
        await act('edit', editing.id, changed);
        setRows((old) => old.map((x) => (x.id === editing.id ? { ...x, content: changed } : x)));
        edit(null);
        setInput('');
        void AsyncStorage.removeItem(draftKey);
        void refresh();
        return;
      }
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
        content:
          (prefix && replyId ? '@reply:' + replyId + ':' : '') +
          prefix +
          (input.trim() || (ar ? 'مرفق' : 'Attachment')),
        attachment,
        attempted: !!retry,
      };
      await enqueue(m);
      void flushOutbox(userId, notifyCompetitionMessage);
      pending.current = null;
      await AsyncStorage.removeItem(draftKey).catch(() => undefined);
      changeInput('');
      setPrefix('');
      replyTo('');
      clearFilter();
      bottom();
      setAttachment(null);
      nearEnd.current = true;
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
  const ink = dark ? '#FFF4DE' : '#412613';

  const card = (children: React.ReactNode) => (
    <GlassPanel style={{ borderRadius: 21, padding: 8, gap: 7 }}>
      <ScrollView
        style={{ maxHeight: 245 }}
        contentContainerStyle={{
          flexDirection: ar ? 'row-reverse' : 'row',
          flexWrap: 'wrap',
          gap: 7,
          justifyContent: 'center',
        }}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </GlassPanel>
  );
  const m = selected;
  const group = rows.filter((x) => x.id === m?.id || multi.includes(x.id));
  const chosen = m ? marks[m.id] : undefined;
  const parent = (mid: string, quote: string) =>
    rows.find((r) => r.id === marks[mid]?.parent) ??
    rows
      .slice(
        0,
        rows.findIndex((r) => r.id === mid),
      )
      .reverse()
      .find((r) => quotePrefix(snippet(r)) === quotePrefix(quote));
  function modify(item: Msg, op: string, val = '') {
    select(null);
    void work(async () => {
      await act(op, item.id, val);
      if (op === 'remove')
        setRows((old) =>
          old.map((r) =>
            r.id === item.id
              ? { ...r, content: 'تم حذف الرسالة', attachment_path: null, kind: 'text' }
              : r,
          ),
        );
      await refresh();
      await act('state', undefined, '', [item.id]);
    });
  }
  function detail(item: Msg) {
    const time = (d?: string) => (d ? new Date(d).toLocaleString(ar ? 'ar' : 'en') : '—');
    select(null);
    setInfo(
      (ar ? 'الإرسال ' : 'Sent ') +
        time(item.created_at) +
        (item.sender_id === userId
          ? '\n' +
            (ar ? 'التسليم ' : 'Delivered ') +
            time(chosen?.received) +
            '\n' +
            (ar ? 'القراءة ' : 'Read ') +
            time(chosen?.seen)
          : ''),
    );
  }
  function showList(name: string) {
    showMenu(false);
    filterBy(name);
    setSearching(true);
    setSearch('');
    nearEnd.current = false;
    void history();
  }
  const pinItem = rows.find((r) => r.id === pinned);
  const tools = (
    <>
      {menu &&
        card(
          <>
            {
              <Action
                ink={ink}
                dark={dark}
                name={ar ? 'بحث شامل' : 'Search'}
                action={() => showList('')}
              />
            }
            {
              <Action
                ink={ink}
                dark={dark}
                name={ar ? '★ المفضلة' : '★ Starred'}
                action={() => showList('stars')}
              />
            }
            {
              <Action
                ink={ink}
                dark={dark}
                name={ar ? 'الصور' : 'Photos'}
                action={() => showList('image')}
              />
            }
            {
              <Action
                ink={ink}
                dark={dark}
                name={ar ? 'الملفات' : 'Files'}
                action={() => showList('file')}
              />
            }
            {
              <Action
                ink={ink}
                dark={dark}
                name={ar ? 'الروابط' : 'Links'}
                action={() => showList('links')}
              />
            }
            {
              <Action
                ink={ink}
                dark={dark}
                name={ar ? 'الصوتيات' : 'Voice notes'}
                action={() => showList('audio')}
              />
            }
            {
              <Action
                ink={ink}
                dark={dark}
                name={muted ? (ar ? 'تشغيل الإشعارات' : 'Unmute') : ar ? 'كتم الإشعارات' : 'Mute'}
                action={() => {
                  showMenu(false);
                  void work(async () => {
                    await act('mute', undefined, muted ? '0' : '1');
                    mute(!muted);
                  });
                }}
              />
            }
          </>,
        )}
      {m && (expanded || forward) && (
        <View
          style={{
            position: 'absolute',
            top: 61,
            left: 2,
            right: 2,
            zIndex: 21,
            backgroundColor: dark ? '#261E19' : '#FFF6EC',
            borderRadius: 21,
          }}
        >
          {card(
            <>
              {<Action ink={ink} dark={dark} name={'×'} action={() => select(null)} />}
              {forward ? (
                contacts.filter((c) => c.peer_id !== contact.peer_id).length ? (
                  contacts
                    .filter((c) => c.peer_id !== contact.peer_id)
                    .map((c) => (
                      <Action
                        key={c.peer_id}
                        ink={ink}
                        dark={dark}
                        name={c.display_name}
                        action={() => {
                          select(null);
                          void work(async () => {
                            for (const msg of group) await resend(msg, c);
                          });
                        }}
                      />
                    ))
                ) : (
                  <Text style={s.label}>{ar ? 'لا توجد محادثة أخرى' : 'No other chats'}</Text>
                )
              ) : (
                <>
                  {
                    <Action
                      ink={ink}
                      dark={dark}
                      name={ar ? '↩︎ رد' : 'Reply'}
                      action={() => {
                        select(null);
                        reply(m);
                      }}
                    />
                  }
                  {
                    <Action
                      ink={ink}
                      dark={dark}
                      name={ar ? 'نسخ' : 'Copy'}
                      action={() => {
                        select(null);
                        void Clipboard.setStringAsync(quoteParts(m.content).body).catch(
                          actionError,
                        );
                      }}
                    />
                  }
                  {
                    <Action
                      ink={ink}
                      dark={dark}
                      name={ar ? 'التفاصيل' : 'Details'}
                      action={() => detail(m)}
                    />
                  }
                  {
                    <Action
                      ink={ink}
                      dark={dark}
                      name={favorites.includes(m.id) ? '★ −' : '☆ +'}
                      action={() => {
                        saveStars(
                          favorites.includes(m.id)
                            ? favorites.filter((id) => id !== m.id)
                            : [...favorites, m.id],
                          pinned,
                        );
                        select(null);
                      }}
                    />
                  }
                  {
                    <Action
                      ink={ink}
                      dark={dark}
                      name={
                        pinned === m.id ? (ar ? 'إلغاء التثبيت' : 'Unpin') : ar ? 'تثبيت' : 'Pin'
                      }
                      action={() => {
                        saveStars(favorites, pinned === m.id ? '' : m.id);
                        select(null);
                      }}
                    />
                  }
                  {!chosen?.removed && (
                    <>
                      {m.sender_id === userId && m.kind === 'text' && !input && !attachment && (
                        <Action
                          ink={ink}
                          dark={dark}
                          name={ar ? 'تعديل' : 'Edit'}
                          action={() => {
                            select(null);
                            setPrefix('');
                            replyTo('');
                            edit(m);
                            setInput(quoteParts(m.content).body);
                            field.current?.focus();
                          }}
                        />
                      )}
                      {m.sender_id === userId && (
                        <Action
                          ink={ink}
                          dark={dark}
                          name={ar ? 'حذف للجميع' : 'Delete for everyone'}
                          action={() =>
                            Alert.alert(
                              ar ? 'حذف الرسالة للجميع؟' : 'Delete for everyone?',
                              undefined,
                              [
                                { text: ar ? 'رجوع' : 'Cancel' },
                                {
                                  text: ar ? 'حذف' : 'Delete',
                                  style: 'destructive',
                                  onPress: () => modify(m, 'remove'),
                                },
                              ],
                            )
                          }
                        />
                      )}
                      {
                        <Action
                          ink={ink}
                          dark={dark}
                          name={ar ? 'إعادة توجيه' : 'Forward'}
                          action={() => forwardTo(true)}
                        />
                      }
                      {(m.kind === 'image' || m.kind === 'text') && (
                        <Action
                          ink={ink}
                          dark={dark}
                          name={ar ? 'اسأل معلمك' : 'Ask your tutor'}
                          action={() => {
                            select(null);
                            void work(() => ask(m));
                          }}
                        />
                      )}
                      {m.kind === 'audio' && (
                        <Action
                          ink={ink}
                          dark={dark}
                          name={ar ? 'تحويل لنص' : 'Transcribe'}
                          action={() => {
                            select(null);
                            void work(async () =>
                              setInfo(await transcribeNote(m.attachment_path!, ar)),
                            );
                          }}
                        />
                      )}
                    </>
                  )}
                </>
              )}
            </>,
          )}
        </View>
      )}
      {!!pinned && !menu && (
        <Pressable onPress={() => jump(pinned)} onLongPress={() => saveStars(favorites, '')}>
          <Text numberOfLines={1} style={s.label}>
            {ar ? 'مثبّت · ' : 'Pinned · '}
            {pinItem ? snippet(pinItem) : '…'}
          </Text>
        </Pressable>
      )}
      {(loadingHistory || progress) && <ActivityIndicator />}
      {!!info &&
        card(
          <>
            <Text selectable style={s.label}>
              {info}
            </Text>
            {<Action ink={ink} dark={dark} name={'×'} action={() => setInfo('')} />}
          </>,
        )}
    </>
  );
  return (
    <KeyboardFrame onKeyboard={keyboard}>
      <View ref={root} collapsable={false} style={{ flex: 1, minHeight: 0, gap: 8 }}>
        {m && (
          <>
            <View
              style={{
                position: 'absolute',
                top: 0,
                zIndex: 22,
                left: 0,
                right: 0,
                height: 60,
                backgroundColor: dark ? '#30241D' : '#FFF7ED',
                borderRadius: 26,
                flexDirection: ar ? 'row-reverse' : 'row',
                alignItems: 'center',
                justifyContent: 'space-evenly',
              }}
            >
              {[
                { symbol: '×', label: ar ? 'إغلاق' : 'Close', press: () => select(null) },
                ...(multi.length
                  ? [
                      {
                        symbol: String(group.length),
                        label: ar ? 'المحدد' : 'Selected',
                        press: () => {},
                      },
                    ]
                  : [
                      {
                        symbol: '↩︎',
                        label: ar ? 'رد' : 'Reply',
                        press: () => {
                          select(null);
                          reply(m);
                        },
                      },
                    ]),
                {
                  symbol: '⧉',
                  label: ar ? 'نسخ' : 'Copy',
                  press: () => {
                    select(null);
                    void Clipboard.setStringAsync(
                      group.map((x) => quoteParts(x.content).body).join('\n'),
                    ).catch(actionError);
                  },
                },
                { symbol: '➦', label: ar ? 'تحويل' : 'Forward', press: () => forwardTo(true) },
                {
                  symbol: favorites.includes(m.id) ? '★' : '☆',
                  label: ar ? 'المفضلة' : 'Favorite',
                  press: () => {
                    const ids = group.map((x) => x.id);
                    saveStars(
                      ids.every((id) => favorites.includes(id))
                        ? favorites.filter((id) => !ids.includes(id))
                        : [...new Set([...favorites, ...ids])],
                      pinned,
                    );
                    select(null);
                  },
                },
                ...(group.every((x) => x.sender_id === userId)
                  ? [
                      {
                        symbol: '⌫',
                        label: ar ? 'حذف' : 'Delete',
                        press: () =>
                          Alert.alert(ar ? 'حذف للجميع؟' : 'Delete for everyone?', undefined, [
                            { text: ar ? 'رجوع' : 'Cancel' },
                            {
                              text: ar ? 'حذف' : 'Delete',
                              style: 'destructive',
                              onPress: () => {
                                select(null);
                                void work(async () => {
                                  try {
                                    for (const x of group) await act('remove', x.id);
                                  } finally {
                                    await refresh();
                                  }
                                });
                              },
                            },
                          ]),
                      },
                    ]
                  : []),
                ...(!multi.length
                  ? [
                      {
                        symbol: '⋯',
                        label: ar ? 'المزيد' : 'More',
                        press: () => {
                          forwardTo(false);
                          expand(!expanded);
                        },
                      },
                    ]
                  : []),
              ].map((item) => (
                <Pressable
                  key={item.label}
                  accessibilityRole="button"
                  accessibilityLabel={item.label}
                  onPress={item.press}
                  style={{
                    minWidth: 39,
                    height: 48,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ color: ink, fontSize: 23 }}>{item.symbol}</Text>
                </Pressable>
              ))}
            </View>
            {!expanded && !forward && !multi.length && !chosen?.removed && (
              <View
                style={{
                  position: 'absolute',
                  zIndex: 20,
                  top: anchor,
                  ...(m.sender_id === userId ? { left: 3 } : { right: 3 }),
                  borderRadius: 26,
                  padding: 3,
                  flexDirection: 'row',
                  maxWidth: '98%',
                  backgroundColor: dark ? '#382B25' : '#FFF9F0',
                  boxShadow: '0px 4px 14px #48250138',
                }}
              >
                {['❤️', '👍', '😂', '😮', '😢', '🙏'].map((icon) => (
                  <Pressable
                    key={icon}
                    accessibilityLabel={icon}
                    onPress={() => modify(m, 'react', icon)}
                    style={{
                      width: 44,
                      height: 44,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: 22,
                      backgroundColor: chosen?.own === icon ? '#C98C493D' : 'transparent',
                    }}
                  >
                    <Text style={{ fontSize: 24 }}>{icon}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </>
        )}

        <View
          style={{
            flexDirection: 'row',
            direction: ar ? 'rtl' : 'ltr',
            gap: 6,
            alignItems: 'center',
            paddingVertical: 6,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={ar ? 'رجوع' : 'Back'}
            hitSlop={6}
            style={{ minWidth: 30, minHeight: 46, justifyContent: 'center', alignItems: 'center' }}
            onPress={() => {
              void finishVoice(false);
              back();
            }}
          >
            <Text style={{ fontSize: 34, lineHeight: 42, color: dark ? '#FFF2DF' : palette.ink }}>
              {ar ? '›' : '‹'}
            </Text>
          </Pressable>
          <View style={[s.avatar, { width: 52, height: 52, borderRadius: 26, overflow: 'hidden' }]}>
            {avatar ? (
              <Image
                source={{ uri: avatar }}
                onError={() => setAvatar('')}
                style={{ width: 52, height: 52 }}
              />
            ) : (
              <Text style={[s.avatarText, { fontSize: 22 }]}>
                {contact.display_name?.slice(0, 1)}
              </Text>
            )}
          </View>
          <View style={{ flex: 1, paddingHorizontal: 4 }}>
            <Text
              numberOfLines={1}
              style={{
                fontWeight: '800',
                fontSize: 19,
                color: dark ? '#FFF7EC' : '#342012',
                textAlign: ar ? 'right' : 'left',
              }}
            >
              {contact.display_name}
            </Text>
            <Text
              numberOfLines={1}
              style={{
                fontSize: 13,
                textAlign: ar ? 'right' : 'left',
                color: contact.online
                  ? dark
                    ? '#96F5BF'
                    : '#236039'
                  : dark
                    ? '#E3CCAE'
                    : palette.muted,
              }}
            >
              {speaking
                ? ar
                  ? 'يسجّل الآن…'
                  : 'Recording…'
                : peerState?.peer_typing
                  ? ar
                    ? 'يكتب الآن…'
                    : 'Typing…'
                  : contact.online
                    ? ar
                      ? '● متصل الآن'
                      : '● Online'
                    : ''}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={ar ? 'خيارات المحادثة' : 'Chat options'}
            onPress={() => {
              Keyboard.dismiss();
              select(null);
              clearFilter();
              showMenu(!menu);
            }}
            style={s.headButton}
          >
            <Text style={s.symbol}>•••</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={ar ? 'تغيير المظهر' : 'Change theme'}
            onPress={toggle}
            style={s.headButton}
          >
            <Text style={s.symbol}>{dark ? '☀' : '☾'}</Text>
          </Pressable>
        </View>
        {tools}
        {searching && (
          <GlassPanel style={s.composer}>
            <Pressable
              hitSlop={10}
              onPress={() => {
                clearFilter();
                bottom();
              }}
            >
              <Text style={s.heading}>×</Text>
            </Pressable>
            <TextInput
              autoFocus
              value={search}
              onChangeText={setSearch}
              style={s.input}
              placeholderTextColor={dark ? '#DCC5AC' : palette.muted}
              placeholder={ar ? 'بحث في المحادثة' : 'Search chat'}
            />
          </GlassPanel>
        )}
        <ScrollView
          ref={scroll}
          onScrollBeginDrag={() => {
            restore.current = null;
            select(null);
          }}
          onLayout={() => {
            if (nearEnd.current && !searching) bottom();
          }}
          scrollEventThrottle={100}
          onScroll={({ nativeEvent: e }) => {
            offset.current = e.contentOffset.y;
            nearEnd.current =
              e.contentSize.height - e.layoutMeasurement.height - e.contentOffset.y < 70;
            setAway(!nearEnd.current);
            if (nearEnd.current) badge(0);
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
          {rows
            .filter(
              (m) =>
                (!filter ||
                  (filter === 'stars'
                    ? favorites.includes(m.id)
                    : filter === 'links'
                      ? !!m.content.match(links)
                      : m.kind === filter)) &&
                (!search.trim() ||
                  (m.content + ' ' + (m.attachment_name || ''))
                    .toLowerCase()
                    .includes(search.trim().toLowerCase())),
            )
            .map((m, i, list) => (
              <Fragment key={m.id}>
                {(!i ||
                  new Date(list[i - 1]!.created_at).toDateString() !==
                    new Date(m.created_at).toDateString()) && (
                  <GlassPanel style={s.day}>
                    <Text style={s.label}>
                      {new Date(m.created_at).toDateString() === new Date().toDateString()
                        ? ar
                          ? 'اليوم'
                          : 'Today'
                        : new Date(m.created_at).toLocaleDateString(ar ? 'ar' : 'en')}
                    </Text>
                  </GlassPanel>
                )}
                <View
                  collapsable={false}
                  ref={(el) => {
                    if (el) targets.current.set(m.id, el);
                    else targets.current.delete(m.id);
                  }}
                  onLayout={(e) => {
                    positions.current[m.id] = e.nativeEvent.layout.y;
                    if (jumpTo.current === m.id)
                      scroll.current?.scrollTo({
                        y: Math.max(0, e.nativeEvent.layout.y - 50),
                        animated: true,
                      });
                  }}
                  style={{
                    backgroundColor:
                      highlight === m.id ||
                      selected?.id === m.id ||
                      (selected && multi.includes(m.id))
                        ? '#D5994844'
                        : 'transparent',
                    borderRadius: 20,
                  }}
                >
                  <View
                    style={{
                      paddingBottom: marks[m.id]?.reactions ? 17 : 0,
                      opacity: selected && selected.id !== m.id && !multi.includes(m.id) ? 0.56 : 1,
                    }}
                  >
                    <SwipeReply ar={ar} mine={m.sender_id === userId} onReply={() => reply(m)}>
                      <Bubble
                        heart={() => {
                          if (!marks[m.id]?.removed && !activeVoice && !progress) {
                            tap();
                            modify(m, 'react', '❤️');
                          }
                        }}
                        nextVoice={
                          !searching && list[i + 1]?.kind === 'audio' ? list[i + 1]?.id : undefined
                        }
                        hold={() => openActions(m)}
                        name={contact.display_name}
                        metadata={marks[m.id]}
                        original={
                          quoteParts(m.content).quote
                            ? parent(m.id, quoteParts(m.content).quote)
                            : undefined
                        }
                        user={userId}
                        jump={jump}
                        message={{ ...m, delivered: m.delivered || !!marks[m.id]?.received }}
                        avatar={m.sender_id !== userId ? avatar : ''}
                        mine={m.sender_id === userId}
                        read={
                          !!marks[m.id]?.seen ||
                          (!!peerState?.peer_read_at &&
                            (Date.parse(m.created_at) < Date.parse(peerState.peer_read_at) ||
                              (Date.parse(m.created_at) === Date.parse(peerState.peer_read_at) &&
                                m.id <= (peerState.peer_read_id ?? ''))))
                        }
                        ar={ar}
                      />
                    </SwipeReply>
                    {selected && (
                      <Pressable
                        accessibilityLabel={ar ? 'تحديد الرسالة' : 'Select message'}
                        style={StyleSheet.absoluteFill}
                        onPress={() => openActions(m)}
                      />
                    )}
                    {!!marks[m.id]?.reactions && (
                      <Pressable
                        hitSlop={4}
                        onPress={() => {
                          const meta = marks[m.id];
                          Alert.alert(
                            ar ? 'التفاعلات' : 'Reactions',
                            [
                              meta?.own ? (ar ? 'أنت ' : 'You ') + meta.own : '',
                              meta?.other ? contact.display_name + ' ' + meta.other : '',
                            ]
                              .filter(Boolean)
                              .join('\n') || meta?.reactions,
                            [
                              { text: ar ? 'إغلاق' : 'Close' },
                              ...(meta?.own
                                ? [
                                    {
                                      text: ar ? 'إزالة تفاعلي' : 'Remove reaction',
                                      onPress: () => modify(m, 'react', meta.own),
                                    },
                                  ]
                                : []),
                            ],
                          );
                        }}
                        style={{
                          position: 'absolute',
                          bottom: 0,
                          ...(m.sender_id === userId ? { left: 13 } : { right: 13 }),
                          backgroundColor: dark ? '#3B2B21' : '#FFF9F1',
                          borderRadius: 18,
                          paddingHorizontal: 7,
                          paddingVertical: 2,
                          boxShadow: '0px 2px 5px #663B1826',
                        }}
                      >
                        <Text style={{ fontSize: 16 }}>{marks[m.id]?.reactions}</Text>
                      </Pressable>
                    )}
                  </View>
                </View>
              </Fragment>
            ))}
          {outgoing
            .filter((m) => !rows.some((row) => row.id === m.id))
            .map((m) => (
              <View key={m.id} style={[s.bubble, s.mine]}>
                <Text style={s.label}>{m.content.replace(/^@reply:[a-f0-9-]{36}:/, '')}</Text>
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
        {away && !searching && (
          <Pressable
            onPress={bottom}
            style={{
              alignSelf: 'center',
              paddingHorizontal: 17,
              paddingVertical: 5,
              borderRadius: 22,
              backgroundColor: '#835529',
            }}
          >
            <Text style={{ color: 'white' }}>{count || ''} ↓</Text>
          </Pressable>
        )}
        {editing && (
          <Action
            ink={ink}
            dark={dark}
            name={ar ? 'إلغاء التعديل ×' : 'Cancel edit'}
            action={() => {
              edit(null);
              setInput('');
            }}
          />
        )}
        {error ? (
          <Text accessibilityRole="alert" style={s.error}>
            {error}
          </Text>
        ) : null}
        {!!prefix && (
          <GlassPanel style={s.preview}>
            <Text numberOfLines={1} style={[s.label, { flex: 1 }]}>
              {(rows.find((x) => x.id === replyId)?.sender_id === userId
                ? ar
                  ? 'أنت'
                  : 'You'
                : contact.display_name) +
                ' · ' +
                prefix.slice(3, -2)}
            </Text>
            <Pressable
              accessibilityLabel={ar ? 'إلغاء الرد' : 'Cancel reply'}
              hitSlop={10}
              onPress={() => {
                replyTo('');
                setPrefix('');
              }}
            >
              <Text style={s.heading}>×</Text>
            </Pressable>
          </GlassPanel>
        )}
        {attachment && (
          <GlassPanel style={s.preview}>
            {attachment.kind === 'image' ? (
              <Image
                source={{ uri: attachment.uri }}
                style={{ flex: 1, height: 130, borderRadius: 15 }}
                resizeMode="contain"
              />
            ) : attachment.kind === 'audio' ? (
              <View style={{ flex: 1 }}>
                <VoicePlayer fileName={attachment.name} avatar="" ar={ar} url={attachment.uri} />
              </View>
            ) : (
              <Text style={[s.label, { flex: 1 }]} numberOfLines={1}>
                {attachment.name}
              </Text>
            )}
            <Pressable
              accessibilityLabel={ar ? 'حذف المرفق' : 'Remove attachment'}
              disabled={busy}
              onPress={() => setAttachment(null)}
            >
              <Text style={s.heading}>×</Text>
            </Pressable>
          </GlassPanel>
        )}
        {activeVoice && (
          <GlassPanel style={{ padding: 10, borderRadius: 24, gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text
                style={{
                  color: dark ? '#FFB7A8' : '#962C23',
                  fontWeight: '800',
                  fontVariant: ['tabular-nums'],
                }}
              >
                {paused ? '||' : '●'} {Math.floor(recording.durationMillis / 60000)}:
                {String(Math.floor(recording.durationMillis / 1000) % 60).padStart(2, '0')}
              </Text>
              <View
                style={{
                  flex: 1,
                  height: 35,
                  flexDirection: 'row',
                  gap: 2,
                  alignItems: 'center',
                  direction: 'ltr',
                }}
              >
                {Array.from({ length: 30 }, (_, i) => (
                  <View
                    key={i}
                    style={{
                      flex: 1,
                      borderRadius: 3,
                      height: 3 + 28 * (wave[i] ?? 0),
                      backgroundColor: dark ? '#FFDBA3' : '#8A4A22',
                      opacity: i < wave.length ? 1 : 0.22,
                    }}
                  />
                ))}
              </View>
            </View>
            {voiceMode === 'lock' ? (
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-around',
                  alignItems: 'center',
                }}
              >
                <Pressable
                  style={s.send}
                  accessibilityLabel={ar ? 'حذف التسجيل' : 'Discard recording'}
                  onPress={() => void finishVoice(false)}
                >
                  <Text style={{ color: '#952519', fontSize: 22 }}>×</Text>
                </Pressable>
                <Pressable
                  style={s.send}
                  accessibilityLabel={
                    paused
                      ? ar
                        ? 'متابعة التسجيل'
                        : 'Resume recording'
                      : ar
                        ? 'إيقاف مؤقت'
                        : 'Pause recording'
                  }
                  onPress={togglePause}
                >
                  {paused ? (
                    <View
                      style={{ height: 16, width: 16, borderRadius: 8, backgroundColor: '#AB3326' }}
                    />
                  ) : (
                    <View
                      style={{
                        width: 14,
                        height: 18,
                        borderLeftWidth: 5,
                        borderRightWidth: 5,
                        borderColor: '#AB3326',
                      }}
                    />
                  )}
                </Pressable>
                <Pressable
                  style={{ minHeight: 44, justifyContent: 'center' }}
                  accessibilityLabel={ar ? 'إيقاف التسجيل' : 'Stop recording'}
                  onPress={() => void finishVoice(true)}
                >
                  <Text style={s.label}>{ar ? 'معاينة' : 'Preview'}</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  style={s.send}
                  accessibilityLabel={ar ? 'إرسال التسجيل' : 'Send recording'}
                  onPress={() => void finishVoice(true, true)}
                >
                  <Material gold radius={21} />
                  <Text style={s.symbol}>➜</Text>
                </Pressable>
              </View>
            ) : (
              <Text style={[s.label, { textAlign: 'center' }]}>
                {voiceMode === 'stopping'
                  ? '…'
                  : ar
                    ? '↑ اسحب للتثبيت   ·   اسحب جانبًا للإلغاء'
                    : '↑ Lock   ·   Slide sideways to cancel'}
              </Text>
            )}
          </GlassPanel>
        )}
        <GlassPanel
          style={[
            s.composer,
            (voiceMode === 'lock' || voiceMode === 'stopping') && { display: 'none' },
          ]}
        >
          <Pressable
            disabled={!ready || busy || activeVoice || !!editing}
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
            disabled={!ready || busy || activeVoice || !!editing}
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
            ref={field}
            value={input}
            onChangeText={changeInput}
            onFocus={() => {
              setPanel('none');
              clearFilter();
              select(null);
              bottom();
            }}
            editable={ready && !busy && !activeVoice}
            placeholder={ar ? 'اكتب رسالة...' : 'Write a message...'}
            placeholderTextColor={dark ? '#DCC5AC' : palette.muted}
            style={s.input}
            multiline
            maxLength={4096 - prefix.length}
          />
          {!editing && !attachment && !input.trim() && (
            <Pressable
              accessibilityRole="button"
              disabled={!ready || busy || activeVoice}
              accessibilityLabel={ar ? 'الكاميرا' : 'Camera'}
              onPress={() => void choose('camera')}
              style={s.circle}
            >
              <Image
                source={require('../assets/tutor/camera.png')}
                style={{ height: 25, width: 25, tintColor: dark ? '#FFF2DC' : '#583518' }}
              />
            </Pressable>
          )}
          {editing || input.trim() || attachment ? (
            <Pressable
              accessibilityLabel={ar ? 'إرسال' : 'Send'}
              disabled={busy || activeVoice}
              onPress={() => void send()}
              style={s.send}
            >
              <Material gold radius={21} />
              {busy ? <ActivityIndicator /> : <Text style={s.symbol}>➜</Text>}
            </Pressable>
          ) : (
            <View
              {...mic.panHandlers}
              accessible
              accessibilityRole="button"
              accessibilityLabel={
                activeVoice
                  ? ar
                    ? 'تسجيل جارٍ'
                    : 'Recording in progress'
                  : ar
                    ? 'تسجيل صوت'
                    : 'Record voice'
              }
              onAccessibilityTap={() => {
                if (activeVoice) void finishVoice(true);
                else {
                  startVoice();
                  if (mode.current === 'hold') setMode('lock');
                }
              }}
              style={[s.send, Platform.OS === 'web' && ({ touchAction: 'none' } as object)]}
            >
              <View
                pointerEvents="none"
                style={[
                  StyleSheet.absoluteFill,
                  { alignItems: 'center', justifyContent: 'center' },
                ]}
              >
                <Material gold radius={21} />
                {activeVoice ? (
                  <Text style={[s.symbol, { color: '#622916' }]}>↑</Text>
                ) : (
                  <Image
                    source={require('../assets/tutor/oral.png')}
                    style={{ width: 32, height: 32 }}
                  />
                )}
              </View>
            </View>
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
                disabled={input.length + prefix.length + e.length > 4096 || busy}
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
  heart,
  nextVoice,
  hold,
  name,
  metadata,
  original,
  user,
  jump,
  message,
  avatar,
  mine,
  read,
  ar,
}: {
  heart: () => void;
  nextVoice?: string;
  hold: () => void;
  name: string;
  metadata?: {
    own?: string;
    other?: string;
    reactions?: string;
    edited?: boolean;
    parent?: string;
  };
  original?: Msg;
  user: string;
  jump: (id: string) => void;
  message: Msg;
  avatar: string;
  mine: boolean;
  read: boolean;
  ar: boolean;
}) {
  const { dark } = useAppearance();
  const s = dark ? nightStyles(baseStyles) : baseStyles;

  const [expanded, setExpanded] = useState(false);
  const [retry, setRetry] = useState(0);
  const [url, setUrl] = useState('');
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!message.attachment_path || !supabase) return;
    let active = true;
    let renewed = 0;
    const refresh = async () => {
      if (Date.now() - renewed < 720000) return;
      try {
        const { data, error } = await supabase!.storage
          .from(bucket)
          .createSignedUrl(message.attachment_path!, 900);
        if (active) {
          setError(!!error);
          if (data) {
            renewed = Date.now();
            setUrl(data.signedUrl);
          }
        }
      } catch {
        if (active) setError(true);
      }
    };
    void refresh();
    const resume = AppState.addEventListener('change', (v) => {
      if (v === 'active') void refresh();
    });
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void refresh();
    }, 780000);
    return () => {
      active = false;
      clearInterval(timer);
      resume.remove();
    };
  }, [message.attachment_path, retry]);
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
        ? 'تم الإرسال'
        : 'Sent';
  const { quote, body } = quoteParts(message.content || '');
  const renew = useCallback(() => setRetry((n) => n + 1), []);
  const link = body.match(links)?.[0];
  const preview = link ? address(link) : null;
  const open = (text: string) => {
    const target = address(text);
    if (target)
      void Linking.openURL(target.href).catch(() =>
        Alert.alert(ar ? 'تعذر فتح الرابط' : 'Cannot open link'),
      );
  };
  const last = useRef(0);
  const delayed = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (delayed.current) clearTimeout(delayed.current);
    },
    [],
  );
  function touch(single?: () => void) {
    const now = Date.now();
    if (now - last.current < 290) {
      if (delayed.current) clearTimeout(delayed.current);
      last.current = 0;
      heart();
      return;
    }
    last.current = now;
    if (single) delayed.current = setTimeout(single, 300);
  }
  const photo = message.kind === 'image';
  const time = new Date(message.created_at).toLocaleTimeString(ar ? 'ar' : 'en', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const ticks = mine ? (
    <ChatTicks label={status} level={read ? 3 : message.delivered ? 2 : 1} light={dark || photo} />
  ) : null;
  return (
    <Pressable
      onPress={() => touch()}
      onLongPress={hold}
      style={[
        s.bubble,
        mine ? s.mine : s.theirs,
        mine
          ? {
              backgroundColor: dark ? '#60412DE0' : '#F6DDC2CE',
              borderColor: dark ? '#D2AB7A' : '#FFF9EA',
            }
          : {
              backgroundColor: dark ? '#35291DCC' : '#FFFAF3AC',
              borderColor: dark ? '#C1A687' : '#FFFFFF',
            },
        {
          experimental_backgroundImage: dark
            ? 'linear-gradient(152deg,#FFEFD621,#FEE3BA05 46%,#FFD58812)'
            : 'linear-gradient(150deg,#FFFFFF9C,#FFFFFF06 46%,#FFF5E885)',
        },
        photo && { width: '86%', maxWidth: 380, paddingHorizontal: 4, paddingVertical: 4 },
      ]}
      testID={mine ? 'my-chat-message' : 'opponent-chat-message'}
    >
      {!!quote && (
        <Pressable
          onLongPress={hold}
          onPress={() => jump(metadata?.parent || original?.id || '')}
          style={{
            backgroundColor: '#AF804129',
            borderStartWidth: 3,
            borderColor: '#B37B3F',
            borderRadius: 10,
            padding: 7,
          }}
        >
          {!!original && (
            <Text style={{ color: dark ? '#FDD996' : '#714114', fontWeight: '800' }}>
              {original.sender_id === user ? (ar ? 'أنت' : 'You') : name}
            </Text>
          )}
          <Text numberOfLines={2} style={{ fontSize: 13, color, textAlign: ar ? 'right' : 'left' }}>
            {quote}
          </Text>
        </Pressable>
      )}
      {photo ? (
        <Pressable
          onLongPress={hold}
          accessibilityRole="button"
          accessibilityLabel={ar ? 'عرض الصورة' : 'View photo'}
          onPress={() => {
            if (error || !url) {
              setError(false);
              setRetry((x) => x + 1);
            } else touch(() => setExpanded(true));
          }}
        >
          {url && !error ? (
            <Image
              source={{ uri: url }}
              style={s.image}
              resizeMode="cover"
              onError={() => setError(true)}
            />
          ) : (
            <View style={[s.image, { justifyContent: 'center', alignItems: 'center' }]}>
              {error ? (
                <Text style={{ color }}>{ar ? 'اضغط لإعادة تحميل الصورة' : 'Retry photo'}</Text>
              ) : (
                <ActivityIndicator color="#A77843" />
              )}
            </View>
          )}
          <View
            style={{
              position: 'absolute',
              bottom: 7,
              left: 8,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 5,
              backgroundColor: '#2718089C',
              paddingHorizontal: 9,
              paddingVertical: 3,
              borderRadius: 14,
            }}
          >
            {ticks}
            <Text style={{ color: '#fff', fontSize: 12 }}>{time}</Text>
          </View>
          <Modal
            visible={expanded}
            transparent
            animationType="fade"
            onRequestClose={() => setExpanded(false)}
          >
            <Pressable
              accessibilityLabel={ar ? 'إغلاق' : 'Close'}
              onPress={() => setExpanded(false)}
              style={{ flex: 1, backgroundColor: '#110F0DF7', justifyContent: 'center' }}
            >
              <Image
                source={{ uri: url }}
                style={{ width: '100%', height: '90%' }}
                resizeMode="contain"
              />
              <Text
                style={{ color: 'white', fontSize: 25, position: 'absolute', top: 48, right: 24 }}
              >
                ×
              </Text>
            </Pressable>
          </Modal>
        </Pressable>
      ) : message.kind === 'audio' && url ? (
        <VoicePlayer
          noteId={message.id}
          nextVoice={nextVoice}
          fileName={message.attachment_name}
          hold={hold}
          renew={renew}
          avatar={avatar}
          url={url}
          ar={ar}
        />
      ) : message.kind === 'file' && url ? (
        <Pressable onLongPress={hold} onPress={() => void Linking.openURL(url)} style={s.preview}>
          <Text style={{ fontSize: 22 }}>📄</Text>
          <Text numberOfLines={2} style={{ color, flex: 1, fontWeight: '700' }}>
            {message.attachment_name}
          </Text>
        </Pressable>
      ) : message.attachment_path ? (
        <Text onPress={renew} style={{ color }}>
          {error
            ? ar
              ? 'تعذر فتح المرفق'
              : 'Attachment unavailable'
            : ar
              ? 'تحميل المرفق…'
              : 'Loading attachment…'}
        </Text>
      ) : null}
      {message.content && !(message.attachment_path && /^(مرفق|Attachment)$/i.test(body)) ? (
        <Text
          style={{
            color,
            fontSize: 17,
            lineHeight: 24,
            writingDirection: 'auto',
            textAlign: ar ? 'right' : 'left',
            paddingHorizontal: photo ? 8 : 0,
          }}
        >
          {body.split(links).map((part, i) =>
            i % 2 && address(part) ? (
              <Text
                key={i}
                onPress={() => open(part)}
                onLongPress={() => void Clipboard.setStringAsync(part).catch(() => undefined)}
                style={{ textDecorationLine: 'underline', color: dark ? '#9BD7FF' : '#134B74' }}
              >
                {part}
              </Text>
            ) : (
              part
            ),
          )}
        </Text>
      ) : null}
      {preview && (
        <Pressable
          onPress={() => open(preview.href)}
          onLongPress={hold}
          style={{ padding: 9, borderRadius: 12, backgroundColor: '#95714320' }}
        >
          {preview.hostname === 'youtu.be' && /^\/[a-z0-9_-]{11}$/i.test(preview.pathname) && (
            <Image
              style={{ height: 92, width: '100%', borderRadius: 10 }}
              source={{ uri: 'https://i.ytimg.com/vi' + preview.pathname + '/mqdefault.jpg' }}
            />
          )}
          <Text numberOfLines={1} style={{ color, fontWeight: '700' }}>
            {preview.hostname}
          </Text>
        </Pressable>
      )}

      {metadata?.edited && <Text style={{ color, fontSize: 11 }}>{ar ? 'معدّلة' : 'Edited'}</Text>}
      {!photo && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          {ticks}
          <Text style={{ fontSize: 11, lineHeight: 15, color, opacity: 0.78 }}>{time}</Text>
        </View>
      )}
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
  day: {
    alignSelf: 'center',
    paddingVertical: 4,
    paddingHorizontal: 18,
    borderRadius: 20,
    marginVertical: 3,
  },
  headButton: {
    ...pearlGlass,
    borderRadius: 22,
    width: 43,
    height: 43,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thread: {
    flexGrow: 1,
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 3,
    direction: 'ltr',
  },
  bubble: {
    maxWidth: '84%',
    minWidth: 84,
    paddingVertical: 7,
    paddingHorizontal: 13,
    borderRadius: 21,
    gap: 3,
    borderWidth: 1.5,
    boxShadow: '0px 4px 9px #5D381526, inset 0px 2px 3px #FFFFFF60',
  },
  mine: { alignSelf: 'flex-start' },
  theirs: { alignSelf: 'flex-end' },
  image: { width: '100%', aspectRatio: 1.36, borderRadius: 16, backgroundColor: '#A68C6533' },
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
    backgroundColor: 'transparent',
    minWidth: 190,
    width: 235,
    maxWidth: '100%',
  },
});
