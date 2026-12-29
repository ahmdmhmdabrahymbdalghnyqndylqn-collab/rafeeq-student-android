import {Text} from './Typography';
import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
import {
  Animated,
  Image,
  Keyboard,
  PanResponder,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type ImageSourcePropType,
} from 'react-native';
import { Tabs, router, type Href } from 'expo-router';
import { useAppearance } from '../lib/appearance';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
type TabProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];
type Entry = readonly [string, string, ImageSourcePropType];
export function LiquidTabs({ state, entries }: TabProps & { entries: readonly Entry[] }) {
  const { bottom } = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const densityScale = Math.max(0.68, Math.min(1, windowWidth / 390));
  const { dark } = useAppearance();
  const [width, setWidth] = useState(0),
    [hidden, setHidden] = useState(false);
  const selected = Math.max(
    0,
    entries.findIndex((e) => e[0] === state.routes[state.index]?.name),
  );
  const cell = width / entries.length;
  const [position] = useState(() => new Animated.Value(0));
  const [stretch] = useState(() => new Animated.Value(1));
  const [squash] = useState(() => new Animated.Value(1));
  const dragging = useRef(false),
    origin = useRef(0),
    lastSelected = useRef(selected);
  const current = useRef({ selected, cell, state, entries });
  useEffect(() => {
    current.current = { selected, cell, state, entries };
  }, [selected, cell, state, entries]);
  const move = useCallback((index: number) => {
    const d = current.current;
    const target = d.state.routes.find((r) => r.name === d.entries[index]?.[0]);
    if (!target) return;
    if (d.state.routes[d.state.index]?.key !== target.key)
      router.navigate((target.name === 'index' ? '/(tabs)' : '/(tabs)/' + target.name) as Href);
  }, []);
  const settle = useCallback(
    (x: number) => {
      Animated.parallel([
        Animated.spring(position, {
          toValue: x,
          useNativeDriver: true,
          tension: 120,
          friction: 17,
        }),
        Animated.spring(stretch, { toValue: 1, useNativeDriver: true, tension: 110, friction: 9 }),
        Animated.spring(squash, { toValue: 1, useNativeDriver: true, tension: 110, friction: 9 }),
      ]).start();
    },
    [position, stretch, squash],
  );
  useEffect(() => {
    if (dragging.current) return;
    if (cell > 0 && lastSelected.current !== selected) {
      stretch.setValue(1.07);
      squash.setValue(0.89);
    }
    lastSelected.current = selected;
    settle(selected * cell);
  }, [selected, cell, settle, stretch, squash]);
  useEffect(() => {
    const a = Keyboard.addListener('keyboardDidShow', () => setHidden(true));
    const b = Keyboard.addListener('keyboardDidHide', () => setHidden(false));
    return () => {
      a.remove();
      b.remove();
    };
  }, []);
  const [gesture, setGesture] = useState<ReturnType<typeof PanResponder.create> | null>(null);
  useEffect(() => {
    const responder = PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) =>
        Math.abs(g.dx) > 9 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
      onPanResponderGrant: () => {
        dragging.current = true;
        position.stopAnimation();
        stretch.stopAnimation();
        squash.stopAnimation();
        origin.current = current.current.selected * current.current.cell;
      },
      onPanResponderMove: (_, g) => {
        const d = current.current;
        position.setValue(
          Math.max(0, Math.min((d.entries.length - 1) * d.cell, origin.current + g.dx)),
        );
        const deformation = Math.min(
          0.72,
          Math.abs(g.dx) / (Math.max(d.cell, 1) * 1.65) + Math.abs(g.vx) * 0.12,
        );
        stretch.setValue(1 + deformation);
        squash.setValue(1 - deformation * 0.37);
      },
      onPanResponderRelease: (_, g) => {
        dragging.current = false;
        const d = current.current;
        const i = d.cell
          ? Math.max(
              0,
              Math.min(d.entries.length - 1, Math.round((origin.current + g.dx) / d.cell)),
            )
          : d.selected;
        move(i);
        settle(i * d.cell);
      },
      onPanResponderTerminate: () => {
        dragging.current = false;
        settle(current.current.selected * current.current.cell);
      },
    });
    const setup = setTimeout(() => setGesture(responder), 0);
    return () => clearTimeout(setup);
  }, [move, settle, position, stretch, squash]);
  if (hidden) return null;
  return (
    <View
      testID="liquid-tab-bar"
      style={[
        s.safe,
        { backgroundColor: dark ? '#031934' : '#C6E6FF', paddingBottom: Math.max(3, bottom) },
      ]}
    >
      <View
        style={[
          s.bar,
          {
            height: Math.max(windowWidth < 300 ? 53 : 57, 68 * densityScale),
            backgroundColor: dark ? '#092C50' : '#EFF9FF',
            borderColor: dark ? '#5DB8FF' : '#FFFFFF',
          },
        ]}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        {...gesture?.panHandlers}
      >
        {cell > 0 && (
          <Animated.View
            pointerEvents="none"
            testID="elastic-drop"
            style={[
              s.drop,
              {
                width:Math.min(cell-8,54),left:(cell-Math.min(cell-8,54))/2,top:4,height:32,bottom:undefined,borderRadius:18,backgroundColor:dark?'#1B5788':'#CAE5FF',
                transform: [{ translateX: position }, { scaleX: stretch }, { scaleY: squash }],
              },
            ]}
          />
        )}
        {entries.map(([name, label, icon], i) => (
          <Pressable
            key={name}
            testID={'liquid-tab-' + name}
            style={s.item}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: i === selected }}
            onPress={() => move(i)}
          >
            <Image
              accessible={false}
              source={symbols[name] ?? icon}
              style={{
                width: 22,
                height: 22,
                resizeMode: 'contain',
                tintColor: i===selected?(dark?'#9BE7FF':'#005ACE'):(dark?'#CEE5FA':'#274F77'),
              }}
            />
            <Text numberOfLines={1} adjustsFontSizeToFit style={[s.label,{marginTop:5,color:i===selected?(dark?'#9BE7FF':'#005ACE'):(dark?'#CEE5FA':'#274F77'),fontWeight:i===selected?'800':'600'}]}>{name==='teacher'?(label.match(/[ء-ي]/)?'المعلّم':'Tutor'):label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
const symbols: Record<string, ImageSourcePropType> = {
  index: require('../assets/crystal/index.png'),
  library: require('../assets/crystal/library.png'),
  competition: require('../assets/crystal/competition.png'),
  planner: require('../assets/crystal/planner.png'),
  teacher: require('../assets/crystal/teacher.png'),
};
const s = StyleSheet.create({
  safe: { backgroundColor: '#081318', paddingHorizontal: 0, paddingTop: 0 },
  bar: {
    height: 62,
    borderTopLeftRadius: 24,borderTopRightRadius:24,
    backgroundColor: '#0B1920',
    borderWidth: 1,
    borderColor: '#494949',
    flexDirection: 'row',
    direction: 'ltr',
    overflow: 'hidden',
  },
  gloss: {
    position: 'absolute',
    left: 5,
    right: 5,
    top: 2,
    height: 18,
    borderRadius: 22,
    backgroundColor: '#FFFFFF0B',
  },
  drop: {
    position: 'absolute',
    left: 4,
    top: 1,
    bottom: 1,
    borderRadius: 23,
    backgroundColor: 'transparent',
    overflow: 'visible',
    shadowColor: '#EAF6FF',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.27,
    shadowRadius: 9,
  },
  outerHalo: {
    position: 'absolute',
    top: -3,
    bottom: -3,
    left: -3,
    right: -3,
    borderRadius: 27,
    borderWidth: 2,
  },
  nearHalo: {
    position: 'absolute',
    top: -1,
    bottom: -1,
    left: -1,
    right: -1,
    borderRadius: 24,
    borderWidth: 2,
  },
  clearGlass: { flex: 1, borderRadius: 23, borderWidth: 1.5, overflow: 'hidden' },
  innerRim: {
    position: 'absolute',
    top: 2,
    bottom: 2,
    left: 2,
    right: 2,
    borderRadius: 20,
    borderWidth: 1,
  },
  dropHighlight: {
    position: 'absolute',
    top: 3,
    left: 6,
    right: 8,
    height: 16,
    borderTopLeftRadius: 17,
    borderTopRightRadius: 15,
    borderTopWidth: 2,
    borderLeftWidth: 1,
  },
  lowerReflection: {
    position: 'absolute',
    bottom: 2,
    left: 10,
    right: 6,
    height: 12,
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 14,
    borderBottomWidth: 1.5,
  },
  item: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
    paddingHorizontal: 2,
  },
  icon: { width: 26, height: 26, resizeMode: 'contain' },
  label: {
    color: '#C2C4C9',
    fontSize: 11,
    fontWeight: '500',
    textAlign: 'center',
    width: '100%',
    paddingHorizontal: 0,
  },
  selected: { color: '#FFFFFF', fontWeight: '600' },
});
