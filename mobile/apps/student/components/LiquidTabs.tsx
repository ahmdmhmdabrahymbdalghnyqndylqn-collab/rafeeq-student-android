import {Text} from './Typography';
import { GlassSheen } from './AppSurface';
import { useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
import {
  Animated, AccessibilityInfo, Vibration, Platform,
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
  const reduce=useRef(false);
  useEffect(()=>{
    void AccessibilityInfo.isReduceMotionEnabled().then(v=>{reduce.current=v});
    const sub=AccessibilityInfo.addEventListener('reduceMotionChanged',v=>{reduce.current=v});
    return ()=>sub.remove();
  },[]);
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
      if(reduce.current){position.setValue(x);stretch.setValue(1);squash.setValue(1);return;}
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
      if(!reduce.current&&Platform.OS==="android")Vibration.vibrate(9);
      stretch.setValue(1.33);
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
        position.setValue(Math.max(0, Math.min((d.entries.length - 1) * d.cell, origin.current + g.dx)));
        const deformation = reduce.current?0:Math.min(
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
          ? Math.max(0, Math.min(d.entries.length - 1, Math.round((origin.current + g.dx) / d.cell)))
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
        { backgroundColor: dark ? '#211913' : '#F3E1D2',paddingHorizontal:9, paddingBottom: Math.max(6, bottom) },
      ]}
    >
      <View
        style={[
          s.bar,
          {
            height: Math.max(windowWidth < 300 ? 53 : 57, 68 * densityScale),
            borderRadius:36,borderWidth:1,backgroundColor:dark?'#412E2288':'#FFFAF380',experimental_backgroundImage:dark?'linear-gradient(160deg,#D4AB753D,#281D1566,#BA88542E)':'linear-gradient(165deg,#FFFFFF88,#FFF6ED3D,#F6DBB944,#FFFFFF8F)',
            borderColor: dark ? '#DFB17D' : '#FFFFFF',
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
                width: 42,
                left: (cell - 42) / 2,
                top: 3,
                height: 38*densityScale,
                bottom: undefined,
                borderRadius: 25,
                borderWidth: 1,
                borderColor: dark ? '#FFDEAB' : '#FFF9F5',
                backgroundColor: dark ? '#FFF5DA27' : '#FFFEF994',experimental_backgroundImage:'linear-gradient(135deg,#FFFFFFAB,#F7D18D28,#C287354F,#FFFFFF85)',
                transform: [{ translateX: position }, { scaleX: stretch }, { scaleY: squash }],
              },
            ]}
          >
            <GlassSheen radius={25} dark={dark} />
          </Animated.View>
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
              source={name==='index'?symbols.index:icon}
              style={{
                width: 33*densityScale,
                height: 33*densityScale,
                resizeMode: 'contain',
                ...(name==='index'?{width:23,height:33*densityScale,tintColor: dark ? '#FFF5DD' : '#663508'}:{}),
              }}
            />
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.76} style={[s.label,{fontSize:Math.max(10,12*densityScale),fontWeight:i===selected?'900':'600',color:dark?'#FFF4DC':i===selected?'#864608':'#332217'}]}>{label}</Text>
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
  safe: { backgroundColor: '#15100B', paddingHorizontal: 0, paddingTop: 0 },
  bar: {
    height: 62,

    backgroundColor: '#1C160F',
    borderWidth: 0,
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
    backgroundColor:'transparent',
    overflow: 'visible',
    shadowColor: '#FBF5EE',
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
    color: '#C8C6C3',
    fontSize: 11,
    fontWeight: '500',
    textAlign: 'center',
    width: '100%',
    paddingHorizontal: 0,
  },
  selected: { color: '#FFFFFF', fontWeight: '600' },
});
