import { View } from 'react-native';
import { Text } from './Typography';
import { useAppearance } from '../lib/appearance';

export function Ring({ value, label, size = 88 }: { value: number; label?: string; size?: number }) {
  const { dark } = useAppearance();
  const color = dark ? '#E5BE92' : '#B57732';
  const degrees = Math.min(100, Math.max(0, value)) * 3.6;
  return (
    <View
      style={{
        direction: 'ltr',
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: size / 2,
        backgroundColor: dark ? '#3D2B16' : '#FBF6F1',
      }}
    >
      <View
        style={{
          position: 'absolute',
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: 7,
          borderColor: dark ? '#6B563F' : '#F5E8D9',
        }}
      />
      {[0, 180].map((start) => (
        <View
          key={start}
          style={{
            position: 'absolute',
            left: start ? 0 : size / 2,
            top: 0,
            width: size / 2,
            height: size,
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              position: 'absolute',
              left: start ? 0 : -size / 2,
              width: size,
              height: size,
              borderRadius: size / 2,
              borderWidth: 7,
              borderColor: 'transparent',
              borderTopColor: color,
              borderLeftColor: color,
              transform: [{ rotate: 45 + start + Math.min(180, Math.max(0, degrees - start)) + 'deg' }],
            }}
          />
        </View>
      ))}
      <Text style={{ fontSize: label ? 18 : 22, fontWeight: '900', color }}>{label ?? value + '%'}</Text>
    </View>
  );
}
