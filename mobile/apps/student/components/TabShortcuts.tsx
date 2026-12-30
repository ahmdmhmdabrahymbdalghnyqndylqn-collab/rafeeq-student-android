import { Modal, Pressable, View, DeviceEventEmitter } from 'react-native';
import { router, type Href } from 'expo-router';
import { useLocale } from '../lib/locale';
import { useAppearance } from '../lib/appearance';
import { GlassPanel, GlassPressable } from './AppSurface';
import { Text } from './Typography';

const items: Record<string, string[][]> = {
  teacher: [
    ['voice', 'اسأل بصوتك', 'Voice', 'Voix'],
    ['board', 'السبورة', 'Board', 'Tableau'],
    ['long', 'امتحان طويل', 'Long exam', 'Examen long'],
    ['lesson', 'شرح درس', 'Lesson', 'Leçon'],
  ],
  library: [
    ['last', 'آخر كتاب', 'Last book', 'Dernier livre'],
    ['saved', 'محفوظاتي', 'Saved', 'Favoris'],
  ],
  competition: [
    ['setup', 'منافسة جديدة', 'New match', 'Nouveau défi'],
    ['messages', 'الرسائل', 'Messages', 'Messages'],
  ],
  planner: [
    ['add', 'إضافة جلسة', 'Add session', 'Ajouter une séance'],
    ['focus', 'وقت التركيز', 'Focus', 'Concentration'],
  ],
  index: [
    ['achievements', 'إنجازاتي', 'Achievements', 'Réussites'],
    ['report', 'تقريري الأسبوعي', 'Weekly report', 'Bilan hebdomadaire'],
    ['daily', 'سؤال اليوم', 'Daily question', 'Question du jour'],
  ],
};
export function TabShortcuts({ name, close }: { name: string; close: () => void }) {
  const { locale, french } = useLocale();
  const { dark } = useAppearance();
  function open(tool: string, nonce: string) {
    close();
    if (tool === 'voice') return DeviceEventEmitter.emit('rafeeq.live.open');
    if (tool === 'daily') return router.push('/daily');
    if (tool === 'focus') return DeviceEventEmitter.emit('rafeeq.focus');
    const path = ['saved', 'report'].includes(tool) ? 'teacher' : name === 'index' ? '' : name;
    router.navigate({ pathname: '/(tabs)/' + path, params: { tool, nonce } } as Href);
  }
  if (!name) return null;
  return (
    <Modal transparent animationType="fade" onRequestClose={close}>
      <View
        style={{
          flex: 1,
          justifyContent: 'flex-end',
          backgroundColor: '#21120766',
          padding: 16,
          paddingBottom: 42,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={locale === 'ar' ? 'إغلاق' : french ? 'Fermer' : 'Close'}
          onPress={close}
          style={{ flex: 1 }}
        />
        <GlassPanel
          style={{
            borderRadius: 30,
            padding: 14,
            gap: 9,
            backgroundColor: dark ? '#352619' : '#FBF1E7',
          }}
        >
          {(items[name] || []).map((entry) => (
            <GlassPressable
              key={entry[0]}
              onPress={() => open(entry[0], String(Date.now()))}
              style={{ borderRadius: 22, padding: 14 }}
            >
              <Text
                style={{
                  textAlign: 'center',
                  fontWeight: '700',
                  color: dark ? '#FFF3D7' : '#462C12',
                  fontSize: 17,
                }}
              >
                {entry[locale === 'ar' ? 1 : french ? 3 : 2]}
              </Text>
            </GlassPressable>
          ))}
        </GlassPanel>
      </View>
    </Modal>
  );
}
