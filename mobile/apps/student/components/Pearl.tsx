import { useEffect, useState } from 'react';
import { Animated, AccessibilityInfo, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useLocale } from '../lib/locale';
import { GlassPanel, GlassPressable } from './AppSurface';
import { Text } from './Typography';
import { useAppearance } from '../lib/appearance';

export function Shine({ trigger }: { trigger: number }) {
  const [phase] = useState(() => new Animated.Value(0));
  useEffect(() => {
    let active = true;
    phase.setValue(0);
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (active && !reduce && trigger > 0)
        Animated.timing(phase, { toValue: 1, duration: 860, useNativeDriver: true }).start();
    });
    return () => {
      active = false;
      phase.stopAnimation();
    };
  }, [phase, trigger]);
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { overflow: 'hidden', borderRadius: 32 }]}
    >
      <Animated.View
        style={{
          position: 'absolute',
          width: 51,
          height: '220%',
          top: '-60%',
          left: '50%',
          experimental_backgroundImage: 'linear-gradient(90deg, #FFFFFF00, #FFEDB970, #FFFFFF00)',
          opacity: phase.interpolate({ inputRange: [0, 0.2, 0.75, 1], outputRange: [0, 1, 1, 0] }),
          transform: [
            { translateX: phase.interpolate({ inputRange: [0, 1], outputRange: [-280, 260] }) },
            { rotate: '25deg' },
          ],
        }}
      />
    </View>
  );
}
export function AchievementBar({
  score,
  ar,
  open,
  size,
}: {
  score: number | null;
  ar: boolean;
  open: () => void;
  size: number;
}) {
  const { dark } = useAppearance();
  const ink = dark ? '#FFF2D9' : '#38200E';
  const { french } = useLocale();
  const level = Math.floor((score ?? 0) / 100);
  const n = (v: number) => v.toLocaleString(ar ? 'ar-EG' : 'en-US');
  return (
    <GlassPanel
      style={{
        minHeight: 86 * size,
        paddingHorizontal: 8 * size,
        paddingVertical: 4,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        borderRadius: 27,
        marginVertical: 10 * size,
      }}
    >
      <GlassPressable
        testID="daily-entry"
        accessibilityRole="button"
        onPress={() => router.push('/daily')}
        style={{
          borderRadius: 21,
          minHeight: 52,
          width: Math.max(76, 90 * size),
          justifyContent: 'center',
          alignItems: 'center',
          backgroundColor: dark ? '#674421' : '#FFE1A8',
        }}
      >
        <Text style={{ fontSize: 14 * size, fontWeight: '800', color: ink, textAlign: 'center' }}>
          {ar ? 'سؤال اليوم' : french ? 'Défi du jour' : 'Daily quiz'}
        </Text>
      </GlassPressable>
      <GlassPressable
        accessibilityRole="button"
        onPress={open}
        style={{
          flex: 1,
          paddingHorizontal: 5,
          paddingVertical: 5,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          borderRadius: 20,
        }}
      >
        <View
          style={{
            width: 36 * size,
            height: 36 * size,
            backgroundColor: dark ? '#F8CB81' : '#F3D499',
            borderRadius: 36,
            borderWidth: 2,
            borderColor: '#FDF3DA',
            experimental_backgroundImage: 'linear-gradient(140deg,#FFFFFF,#E0A751,#FFF7D7,#BB7C2A)',
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          <Text style={{ color: '#72410B', fontSize: 21 * size }}>★</Text>
        </View>
        <View style={{ flex: 1, gap: 5 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ fontSize: 15 * size, fontWeight: '800', color: ink }}>
              {ar ? 'إنجازاتي' : french ? 'Réussites' : 'Achievements'}
            </Text>
            <Text style={{ fontSize: 13 * size, fontWeight: '700', color: ink }}>
              {score === null ? '—' : n(score) + (ar ? ' نقطة' : ' pts')}
            </Text>
          </View>
          <View
            style={{ height: 6, borderRadius: 5, backgroundColor: dark ? '#FFF2CB38' : '#81511D33' }}
          >
            <View
              style={{
                height: 6,
                borderRadius: 5,
                width: `${(score ?? 0) % 100}%`,
                backgroundColor: dark ? '#FFDA87' : '#A96210',
              }}
            />
          </View>
          <Text style={{ fontSize: 12 * size, color: ink }}>
            {score === null
              ? ar
                ? 'تفاصيل اليوم'
                : 'Today'
              : score
                ? ar
                  ? 'المستوى ' + n(level) + ' · متبقّي ' + n(100 - (score % 100)) + ' نقطة'
                  : 'Level ' + level + ' · ' + (100 - (score % 100)) + ' pts to go'
                : ar
                  ? 'أكمل أول مهمة لتحصل على ١٠ نقاط'
                  : 'Finish a task for 10 points'}
          </Text>
        </View>

        <Shine trigger={score ?? 0} />
      </GlassPressable>
    </GlassPanel>
  );
}
