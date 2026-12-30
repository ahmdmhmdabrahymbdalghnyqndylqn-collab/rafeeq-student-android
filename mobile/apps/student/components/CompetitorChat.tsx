import { mergeMessages } from '../lib/chat-delivery';
import { ChatTicks } from './ChatTicks';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';
import { VoicePlayer, silence } from './VoiceNote';
import { links, address } from '../lib/chat-links';
import { fetchMedia, transcribeNote, shareQuestion } from '../lib/chat-transfer';
import { Alert, PanResponder, Platform } from 'react-native';
import { SwipeReply } from './SwipeReply';
import { dragVoice, quotePrefix, quoteParts } from '../lib/chat-gesture';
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
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recording = useAudioRecorderState(recorder);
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
  async function finishVoice(keep: boolean) {
    if (mode.current === 'idle' || mode.current === 'stopping') return;
    setMode('stopping');
    try {
      if (await startup.current) {
        await recorder.stop();
        const uri = recorder.uri;
        if (uri && keep && live.current && Platform.OS === 'android' && new File(uri).size < 1024) {
          voiceError();
          return;
        }
        if (uri && keep && live.current)
          setAttachment({ uri, name: 'voice.m4a', mime: 'audio/mp4', kind: 'audio' });
        else if (uri) {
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
      if (state === 'background' && recorder.isRecording)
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
  // eslint-disable-next-line react-hooks/refs
  const [mic] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => voiceActions.current.enabled,
      onPanResponderGrant: (e) => {
        startPoint.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
        if (mode.current === 'lock') void voiceActions.current.finishVoice(true);
        else voiceActions.current.startVoice();
      },
      onPanResponderMove: (e, g) => {
        if (mode.current !== 'hold') return;
        const choice = dragVoice(
          e.nativeEvent.pageX - startPoint.current.x || g.dx,
          e.nativeEvent.pageY - startPoint.current.y || g.dy,
        );
        if (choice === 'lock') setMode('lock');
        if (choice === 'discard') void voiceActions.current.finishVoice(false);
      },
      onPanResponderRelease: () => {
        if (mode.current !== 'hold') return;
        if (Date.now() - at.current < 320 || !recorder.isRecording) setMode('lock');
        else void voiceActions.current.finishVoice(true);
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
  function openActions(m: Msg) {
    if (activeVoice || busy) return;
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
    try {
      const { data, error } = await supabase!.rpc('rafeeq_chat_messages', {
        requested_peer: contact.peer_id,
      });
      if (error) {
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
        requestAnimationFrame(() => scroll.current?.scrollToEnd({ animated: false }));
      }
    } catch {
      setError(ar ? 'تعذر تحديث الرسائل' : 'Could not refresh messages');
    } finally {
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
      const interval = ready ? 5000 : 3000;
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
      pending.current = null;
      await AsyncStorage.removeItem(draftKey).catch(() => undefined);
      changeInput('');
      setPrefix('');
      replyTo('');
      clearFilter();
      bottom();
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
      {m &&
        card(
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
                        void work(() => resend(m, c));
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
                      void Clipboard.setStringAsync(quoteParts(m.content).body).catch(actionError);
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
                    name={pinned === m.id ? (ar ? 'إلغاء التثبيت' : 'Unpin') : ar ? 'تثبيت' : 'Pin'}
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
                    {['❤️', '👍', '😂', '😮', '😢', '🙏'].map((icon) => (
                      <Action
                        key={icon}
                        ink={ink}
                        dark={dark}
                        name={icon}
                        action={() => modify(m, 'react', icon)}
                      />
                    ))}
                  </>
                )}
              </>
            )}
          </>,
        )}
      {!!pinned && !menu && !m && (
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
      <View style={{ flex: 1, minHeight: 0, gap: 8 }}>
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
          onLayout={() => {
            if (nearEnd.current && !searching) bottom();
          }}
          scrollEventThrottle={100}
          onScroll={({ nativeEvent: e }) => {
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
                      highlight === m.id || selected?.id === m.id ? '#D5994844' : 'transparent',
                    borderRadius: 20,
                  }}
                >
                  <SwipeReply ar={ar} mine={m.sender_id === userId} onReply={() => reply(m)}>
                    <Bubble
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
            {attachment.kind === 'audio' ? (
              <View style={{ flex: 1 }}>
                <VoicePlayer avatar="" ar={ar} url={attachment.uri} />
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
          <GlassPanel style={s.preview}>
            <Text style={{ color: dark ? '#FFB7A8' : '#962C23', fontWeight: '800' }}>
              ● {Math.floor(recording.durationMillis / 60000)}:
              {String(Math.floor(recording.durationMillis / 1000) % 60).padStart(2, '0')}
            </Text>
            <Text style={[s.label, { flex: 1, textAlign: 'center' }]}>
              {voiceMode === 'stopping'
                ? ar
                  ? 'لحظة…'
                  : 'Finishing…'
                : voiceMode === 'lock'
                  ? ar
                    ? 'التسجيل مثبّت · اضغط ■ للحفظ'
                    : 'Locked · Tap ■ to save'
                  : ar
                    ? '↑ للتثبيت · اسحب جانبًا للإلغاء'
                    : '↑ Lock · Slide aside to cancel'}
            </Text>
            <Pressable hitSlop={10} onPress={() => void finishVoice(false)}>
              <Text style={s.label}>{ar ? 'حذف' : 'Delete'}</Text>
            </Pressable>
          </GlassPanel>
        )}
        <GlassPanel style={s.composer}>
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
          {!editing && !attachment && !input.trim() && !activeVoice && (
            <Pressable
              accessibilityRole="button"
              disabled={!ready || busy}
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
                    ? 'إيقاف التسجيل'
                    : 'Stop recording'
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
                  <Text style={[s.symbol, { color: '#622916' }]}>■</Text>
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
  hold: () => void;
  name: string;
  metadata?: { reactions?: string; edited?: boolean; parent?: string };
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
            } else setExpanded(true);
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
        <VoicePlayer hold={hold} renew={renew} avatar={avatar} url={url} ar={ar} />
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
      {!!metadata?.reactions && <Text style={{ fontSize: 17 }}>{metadata.reactions}</Text>}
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
