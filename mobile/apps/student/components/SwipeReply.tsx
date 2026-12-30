import { useState, useEffect, useRef, type ReactNode } from 'react';
import { Animated, PanResponder, View } from 'react-native';
import { Text } from './Typography';
import { replyDrag } from '../lib/chat-gesture';

export function SwipeReply({
  children,
  onReply,
  ar,
  mine,
}: {
  children: ReactNode;
  onReply: () => void;
  ar: boolean;
  mine: boolean;
}) {
  const [x] = useState(() => new Animated.Value(0));
  const action = useRef(onReply);
  useEffect(() => {
    action.current = onReply;
  }, [onReply]);
  const reset = () =>
    Animated.spring(x, { toValue: 0, useNativeDriver: true, speed: 28, bounciness: 4 }).start();
  // PanResponder registers callbacks here. Refs are only read on touch events.
  // eslint-disable-next-line react-hooks/refs
  const [handler] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) =>
        Math.abs(g.dx) > 11 && Math.abs(g.dx) > Math.abs(g.dy) * 1.8,
      onPanResponderMove: (_, g) => x.setValue(Math.max(-75, Math.min(75, g.dx))),
      onPanResponderRelease: (_, g) => {
        if (replyDrag(g.dx, g.dy)) action.current();
        reset();
      },
      onPanResponderTerminate: reset,
    }),
  );
  return (
    <View style={{ justifyContent: 'center' }}>
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          alignSelf: mine ? 'flex-start' : 'flex-end',
          padding: 8,
          borderRadius: 20,
          backgroundColor: '#fff2db',
          opacity: x.interpolate({
            inputRange: [-55, 0, 55],
            outputRange: [1, 0, 1],
            extrapolate: 'clamp',
          }),
        }}
      >
        <Text style={{ color: '#684020', fontSize: 20 }}>↩</Text>
      </Animated.View>
      <Animated.View
        {...handler.panHandlers}
        accessibilityActions={[{ name: 'reply', label: ar ? 'رد' : 'Reply' }]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'reply') action.current();
        }}
        style={{ transform: [{ translateX: x }] }}
      >
        {children}
      </Animated.View>
    </View>
  );
}
