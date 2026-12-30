import { useCallback, useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Image, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useFeedback, reduceSystem } from '../lib/feedback';

export function PearlBot({ size,best=0, mood = 'idle' }: { best?:number;size: number; mood?: string }) {
  const [phase] = useState(() => new Animated.Value(0));
  const [pulse] = useState(() => new Animated.Value(0));
  const [quiet, setQuiet] = useState(true);
  const [active, setActive] = useState(AppState.currentState !== 'background');
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const { motion } = useFeedback();
  const listening = mood === 'listening',
    talk = mood === 'speaking' || mood === 'win' || mood === 'happy';
  useEffect(() => {
    void reduceSystem().then(setQuiet);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setQuiet);
    const state = AppState.addEventListener('change', (s) => setActive(s === 'active'));
    return () => {
      sub.remove();
      state.remove();
    };
  }, []);
  useEffect(() => {
    phase.setValue(0);
    pulse.setValue(0);
    if (!active || !focused || !motion || quiet) return;
    const cycle = (v: Animated.Value, duration: number) =>
      Animated.loop(
        Animated.timing(v, { toValue: 1, duration, isInteraction: false, useNativeDriver: true }),
      );
    const a = cycle(phase, talk ? 2100 : 5300),
      b = cycle(pulse, talk ? 380 : 1850);
    a.start();
    b.start();
    return () => {
      a.stop();
      b.stop();
    };
  }, [active, focused, motion, phase, pulse, quiet, talk]);
  const wave = pulse.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 0] });
  const eye = phase.interpolate({ inputRange: [0, 0.69, 0.72, 0.75, 1], outputRange: [0, 0, 1, 0, 0] });
  return (
    <Animated.View
      accessible={false}
      pointerEvents="none"
      style={{
        width: size,
        height: size,
        transform: [
          { translateY: Animated.multiply(wave, -size * (talk ? 0.055 : 0.026)) },
          {
            rotate: phase.interpolate({
              inputRange: [0, 0.27, 0.73, 1],
              outputRange: listening
                ? ['8deg', '11deg', '5deg', '8deg']
                : ['0deg', '5deg', '-5deg', '0deg'],
            }),
          },
        ],
      }}
    >
      <Image
        source={require('../assets/pearl/bot.png')}
        style={{ width: size, height: size, resizeMode: 'contain' }}
      />
      {best>=7&&<View style={{position:'absolute',bottom:1,right:1,width:15,height:15,borderRadius:9,backgroundColor:'#A76513',borderColor:'#FFF2CB',borderWidth:1,alignItems:'center',justifyContent:'center'}}>
        <Text style={{fontSize:10,color:'#FFF8DE'}}>{best>=30?'♛':'★'}</Text></View>}
      {(best>=15||mood==='review')&&[.292,.58].map(x=><View key={x} style={{position:'absolute',left:size*x,top:size*.493,width:size*.26,height:size*.23,borderRadius:60,borderWidth:1.3,borderColor:'#FFD57D',backgroundColor:'#FFD57D15'}}/>)}
      {size > 40 && (
        <>
          <Animated.View
            style={{
              position: 'absolute',
              backgroundColor: '#3D2114',
              left: '32%',
              top: '55%',
              width: '19%',
              height: '13%',
              borderRadius: size,
              opacity: eye,
              justifyContent: 'center',
            }}
          >
            <View style={{ height: size * 0.022, backgroundColor: '#FFF5C9', borderRadius: size }} />
          </Animated.View>
          {talk && (
            <Animated.View
              style={{
                position: 'absolute',
                left: '53%',
                top: '68%',
                width: '8%',
                height: '6%',
                borderRadius: size,
                backgroundColor: '#FFF1B9',
                transform: [{ scaleY: Animated.add(1, wave) }],
              }}
            />
          )}
          {(listening || talk) &&
            [0.02, 0.87].map((x) => (
              <Animated.View
                key={x}
                style={{
                  position: 'absolute',
                  left: size * x,
                  top: '49%',
                  width: '11%',
                  height: '26%',
                  borderRadius: size,
                  borderColor: '#FFF4BB',
                  borderWidth: 2,
                  opacity: wave,
                }}
              />
            ))}
          {mood === 'thinking' &&
            [0, 120, 240].map((a) => (
              <Animated.View
                key={a}
                style={{
                  position: 'absolute',
                  width: size,
                  height: size,
                  alignItems: 'center',
                  transform: [
                    {
                      rotate: pulse.interpolate({
                        inputRange: [0, 1],
                        outputRange: [a + 'deg', a + 360 + 'deg'],
                      }),
                    },
                  ],
                }}
              >
                <View
                  style={{
                    width: size * 0.07,
                    height: size * 0.07,
                    borderRadius: size,
                    backgroundColor: '#FFF3D8',
                    borderWidth: 1,
                    borderColor: '#D2A867',
                  }}
                />
              </Animated.View>
            ))}
        </>
      )}
    </Animated.View>
  );
}
