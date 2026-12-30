import { voiceMeta } from '../lib/chat-gesture';
import {
  useAudioPlayer,
  useAudioPlayerStatus,
  setAudioModeAsync,
  setIsAudioActiveAsync,
} from 'expo-audio';
import { useState, useRef, useEffect } from 'react';
import {
  NativeModules,
  DeviceEventEmitter,
  Image,
  View,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import { Text } from './Typography';
import { useAppearance } from '../lib/appearance';

let stopCurrent: (() => void) | undefined;
export function silence() {
  stopCurrent?.();
  stopCurrent = undefined;
}
export function VoicePlayer({
  noteId,
  nextVoice,
  fileName,
  url,
  ar,
  avatar,
  renew,
  hold,
}: {
  noteId?: string;
  nextVoice?: string;
  fileName?: string | null;
  url: string;
  ar: boolean;
  avatar: string;
  renew?: () => void;
  hold?: () => void;
}) {
  const { dark } = useAppearance();
  const ink = dark ? '#FFF3DE' : '#432712';
  const player = useAudioPlayer(url, { updateInterval: 150 });
  const status = useAudioPlayerStatus(player);
  useEffect(() => {
    if (!status.playing || !NativeModules.RafeeqProximity) return;
    let earpiece = false;
    const sub = DeviceEventEmitter.addListener('rafeeq-near', (near: boolean) => {
      if (earpiece === near) return;
      earpiece = near;
      void setAudioModeAsync({ shouldRouteThroughEarpiece: near }).catch(() => undefined);
    });
    NativeModules.RafeeqProximity.watch(true);
    return () => {
      sub.remove();
      NativeModules.RafeeqProximity.watch(false);
      if (earpiece)
        void setAudioModeAsync({ shouldRouteThroughEarpiece: false }).catch(() => undefined);
    };
  }, [status.playing]);
  const [rate, setRate] = useState(1);
  const [waiting, wait] = useState(false);
  const [failed, fail] = useState(false);
  const stopped = useRef(false);
  const finished = useRef(false);
  const attempts = useRef(0);
  const width = useRef(1);
  const desired = useRef(false);
  const current = useRef<() => void>(() => {});
  const [seek, setSeek] = useState<number | null>(null);
  const meta = voiceMeta(fileName);
  const duration = status.duration || meta?.seconds || 0;
  const progress = seek ?? (duration ? status.currentTime / duration : 0);
  const sec = Math.ceil(status.playing ? status.currentTime : duration);
  useEffect(() => {
    if (status.didJustFinish && !finished.current) {
      finished.current = true;
      if (desired.current && stopCurrent === current.current && nextVoice)
        DeviceEventEmitter.emit('rafeeq-next-note', nextVoice);
    }
  }, [status.didJustFinish, nextVoice]);
  useEffect(() => {
    if (!noteId) return;
    const sub = DeviceEventEmitter.addListener('rafeeq-next-note', (id: string) => {
      if (noteId !== id) return;
      silence();
      stopCurrent = current.current;
      desired.current = true;
      attempts.current = 0;
      fail(false);
      wait(true);
    });
    return () => sub.remove();
  }, [noteId]);
  useEffect(() => {
    stopped.current = false;
    const pause = () => {
      desired.current = false;
      wait(false);
      player.pause();
    };
    current.current = pause;
    return () => {
      stopped.current = true;
      if (stopCurrent === pause) stopCurrent = undefined;
    };
  }, [player]);
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(
      () => {
        if (stopped.current || !desired.current) return;
        if (player.playing) {
          wait(false);
          return;
        }
        if (renew && attempts.current++ === 0) {
          renew();
          return;
        }
        desired.current = false;
        player.pause();
        fail(true);
        wait(false);
      },
      status.error ? 350 : 8000,
    );
    return () => clearTimeout(timer);
  }, [waiting, player, renew, status.error, url]);
  useEffect(() => {
    if (!waiting || !desired.current || !status.isLoaded) return;
    let cancelled = false;
    async function begin() {
      try {
        await setIsAudioActiveAsync(true);
        await setAudioModeAsync({
          allowsRecording: false,
          playsInSilentMode: true,
          shouldRouteThroughEarpiece: false,
        });
        if (cancelled || !desired.current) return;
        if (finished.current || (player.currentTime >= player.duration && player.duration > 0))
          await player.seekTo(0);
        if (cancelled || !desired.current) return;
        finished.current = false;
        player.setPlaybackRate(rate);
        player.play();
      } catch {
        if (!cancelled) {
          fail(true);
          wait(false);
        }
      }
    }
    void begin();
    return () => {
      cancelled = true;
    };
  }, [waiting, status.isLoaded, player, rate, url]);
  useEffect(() => {
    if (!status.playing) return;
    const tick = setTimeout(() => {
      wait(false);
      fail(false);
      attempts.current = 0;
    }, 0);
    return () => clearTimeout(tick);
  }, [status.playing]);
  function toggle() {
    if (status.playing || waiting) {
      current.current();
      return;
    }
    silence();
    stopCurrent = current.current;
    desired.current = true;
    attempts.current = 0;
    if (status.error || failed) {
      if (renew) renew();
      else player.replace(url);
    }
    fail(false);
    wait(true);
  }
  return (
    <View style={{ maxWidth: '100%', width: 252 }}>
      <View style={{ flexDirection: 'row', direction: 'ltr', alignItems: 'center', gap: 6 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={ar ? 'تشغيل التسجيل' : 'Play recording'}
          onLongPress={hold}
          onPress={toggle}
          style={{
            width: 42,
            height: 42,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: '#CC95492B',
            borderRadius: 22,
            borderWidth: 1,
            borderColor: '#D3A874',
          }}
        >
          {waiting ? (
            <ActivityIndicator color={ink} />
          ) : status.playing ? (
            <View
              style={{
                width: 12,
                height: 15,
                borderLeftWidth: 4,
                borderRightWidth: 4,
                borderColor: ink,
              }}
            />
          ) : failed ? (
            <Text style={{ color: ink, fontSize: 19 }}>↻</Text>
          ) : (
            <View
              style={{
                marginLeft: 3,
                borderLeftWidth: 13,
                borderLeftColor: ink,
                borderTopWidth: 8,
                borderBottomWidth: 8,
                borderTopColor: 'transparent',
                borderBottomColor: 'transparent',
              }}
            />
          )}
        </Pressable>
        <View
          style={{ flex: 1, flexDirection: 'row', height: 44, alignItems: 'center', gap: 1 }}
          onLayout={(e) => {
            width.current = e.nativeEvent.layout.width;
          }}
          onStartShouldSetResponder={() => duration > 0}
          onResponderGrant={(e) =>
            setSeek(Math.max(0, Math.min(1, e.nativeEvent.locationX / width.current)))
          }
          onResponderMove={(e) =>
            setSeek(Math.max(0, Math.min(1, e.nativeEvent.locationX / width.current)))
          }
          onResponderTerminate={() => setSeek(null)}
          onResponderRelease={(e) => {
            finished.current = false;
            void player
              .seekTo(duration * Math.max(0, Math.min(1, e.nativeEvent.locationX / width.current)))
              .catch(() => fail(true));
            setSeek(null);
          }}
        >
          {(
            meta?.bars ?? [5, 12, 16, 10, 25, 8, 14, 27, 17, 22, 7, 18, 12, 27, 20, 11, 7, 17, 8, 4]
          ).map((height, i) => (
            <View
              key={i}
              pointerEvents="none"
              style={{
                flex: 1,
                height,
                borderRadius: 3,
                backgroundColor: i < 20 * progress ? (dark ? '#FFF1BB' : '#7E3B14') : '#BD976C',
              }}
            />
          ))}
        </View>
        <Text style={{ color: ink, fontSize: 11 }}>
          {duration ? Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0') : '–:––'}
        </Text>
        <Pressable
          accessibilityRole="button"
          hitSlop={4}
          style={{ minWidth: 32, paddingVertical: 11 }}
          onPress={() => {
            const r = rate === 1 ? 1.5 : rate === 1.5 ? 2 : 1;
            setRate(r);
            if (status.isLoaded) player.setPlaybackRate(r);
          }}
        >
          <Text style={{ color: ink, fontSize: 13, fontWeight: '700' }}>{rate}×</Text>
        </Pressable>
        {!!avatar && (
          <Image source={{ uri: avatar }} style={{ width: 25, height: 25, borderRadius: 13 }} />
        )}
      </View>
      {(failed || status.error) && !waiting && (
        <Text onPress={toggle} style={{ color: ink, fontSize: 12 }}>
          {ar ? 'تعذّر التشغيل · أعد المحاولة' : 'Playback failed · Retry'}
        </Text>
      )}
    </View>
  );
}
