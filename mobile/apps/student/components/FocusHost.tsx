import { useEffect, useState } from 'react';
import { DeviceEventEmitter, Modal, Pressable, View } from 'react-native';
import { createAudioPlayer } from 'expo-audio';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GlassPanel, GlassPressable } from './AppSurface';
import { Text } from './Typography';
import { useLocale } from '../lib/locale';
import { useAppearance } from '../lib/appearance';
import { tap } from '../lib/feedback';

function Tone() {
  useEffect(() => {
    const player = createAudioPlayer(require('../assets/quiet.mp3'));
    player.loop = true;
    player.volume = 0.38;
    player.play();
    return () => player.remove();
  }, []);
  return null;
}
export function FocusHost() {
  const { locale, french } = useLocale(),
    { dark } = useAppearance(),
    { top } = useSafeAreaInsets();
  const [open, setOpen] = useState(false),
    [end, setEnd] = useState(0),
    [left, setLeft] = useState(0),
    [music, setMusic] = useState(false);
  const ink = dark ? '#FFF3D6' : '#372411',
    bg = dark ? '#352419' : '#FFF4E5';
  const t = (a: string, e: string, f: string) => (locale === 'ar' ? a : french ? f : e);
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('rafeeq.focus', () => setOpen(true));
    const mute = DeviceEventEmitter.addListener('rafeeq.live.open', () => setMusic(false));
    return () => {
      sub.remove();
      mute.remove();
    };
  }, []);
  useEffect(() => {
    if (!end) return;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(remaining);
      if (!remaining) {
        setEnd(0);
        setMusic(false);
        tap();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [end]);
  const time = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
  return (
    <>
      {!!end && music && <Tone />}
      {!!end && !open && (
        <Pressable
          onPress={() => setOpen(true)}
          style={{
            position: 'absolute',
            alignSelf: 'center',
            top: top + 2,
            paddingHorizontal: 15,
            paddingVertical: 7,
            borderRadius: 24,
            borderWidth: 1,
            borderColor: '#D6AC67',
            backgroundColor: bg,
          }}
        >
          <Text style={{ color: ink, fontWeight: '800' }}>{time}</Text>
        </Pressable>
      )}
      {open && (
        <Modal transparent animationType="fade" onRequestClose={() => setOpen(false)}>
          <View
            style={{
              flex: 1,
              justifyContent: 'flex-end',
              padding: 18,
              paddingBottom: 45,
              backgroundColor: '#24140666',
            }}
          >
            <Pressable style={{ flex: 1 }} onPress={() => setOpen(false)} />
            <GlassPanel style={{ backgroundColor: bg, borderRadius: 28, gap: 14, padding: 20 }}>
              <Text style={{ fontSize: 23, fontWeight: '800', textAlign: 'center', color: ink }}>
                {end ? time : t('وقت التركيز', 'Focus time', 'Concentration')}
              </Text>
              <GlassPressable onPress={() => setMusic(!music)} style={{ padding: 14, borderRadius: 19 }}>
                <Text style={{ color: ink, textAlign: 'center' }}>
                  {t('موسيقى هادئة', 'Quiet music', 'Musique douce')} ·{' '}
                  {music ? t('مفعلة', 'On', 'Oui') : t('متوقفة', 'Off', 'Non')}
                </Text>
              </GlassPressable>
              {end ? (
                <GlassPressable
                  onPress={() => {
                    setMusic(false);
                    setEnd(0);
                    setOpen(false);
                  }}
                  style={{ padding: 14, borderRadius: 19 }}
                >
                  <Text style={{ color: ink, textAlign: 'center' }}>{t('إنهاء', 'Finish', 'Fin')}</Text>
                </GlassPressable>
              ) : (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {[15, 25, 45].map((m) => (
                    <GlassPressable
                      key={m}
                      onPress={() => {
                        setLeft(m * 60);
                        setEnd(Date.now() + m * 60000);
                        setOpen(false);
                      }}
                      style={{ paddingVertical: 16, flex: 1, borderRadius: 20 }}
                    >
                      <Text style={{ color: ink, textAlign: 'center' }}>
                        {m} {t('دقيقة', 'min', 'min')}
                      </Text>
                    </GlassPressable>
                  ))}
                </View>
              )}
              <Pressable onPress={() => setOpen(false)} style={{ padding: 10 }}>
                <Text style={{ color: ink, textAlign: 'center' }}>{t('إغلاق', 'Close', 'Fermer')}</Text>
              </Pressable>
            </GlassPanel>
          </View>
        </Modal>
      )}
    </>
  );
}
