import { Animated } from 'react-native';
import { useEffect, useRef, useState } from 'react';
import { Text } from './Typography';
export function ChatTicks({
  label,
  level,
  light,
}: {
  label: string;
  level: number;
  light: boolean;
}) {
  const [scale] = useState(() => new Animated.Value(1));
  const last = useRef(level);
  useEffect(() => {
    if (level > last.current) {
      Animated.sequence([
        Animated.timing(scale, { toValue: 1.18, duration: 105, useNativeDriver: true }),
        Animated.spring(scale, { toValue: 1, speed: 28, bounciness: 5, useNativeDriver: true }),
      ]).start();
    }
    last.current = level;
  }, [level, scale]);
  return (
    <Animated.View style={{ transform: [{ scale }], width: 25 }}>
      <Text
        accessible
        accessibilityLabel={label}
        style={{
          textAlign: 'center',
          fontSize: 16,
          fontWeight: '800',
          letterSpacing: -3,
          color: level === 3 ? (light ? '#58FFA9' : '#007E44') : light ? '#FFFFFF' : '#554634',
        }}
      >
        {level > 1 ? '✓✓' : '✓'}
      </Text>
    </Animated.View>
  );
}
