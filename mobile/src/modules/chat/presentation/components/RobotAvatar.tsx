import { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import { ROBOT_IMAGE_URI } from '../../../../shared/assets/robotImage';
import { colors } from '../../../../shared/theme/theme';

type Mood = 'idle' | 'thinking' | 'talking';
type Props = { size?: number; mood: Mood };

// Eye and mouth geometry measured on the 192px source image, as fractions of its size.
const EYES = [
  { left: 0.333, top: 0.458, width: 0.115, height: 0.115 },
  { left: 0.542, top: 0.458, width: 0.115, height: 0.115 },
];
const MOUTH = { centerX: 0.5, top: 0.585, width: 0.12, height: 0.018 };
const FACE_COLOR = '#050605';

export function RobotAvatar({ size = 120, mood }: Props) {
  const float = useLoop(2600, true);
  const pulse = useLoop(mood === 'idle' ? 2400 : 700, mood !== 'idle');
  const lids = useBlink();
  const mouth = useLoop(260, mood === 'talking');

  const glowOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: mood === 'idle' ? [0.15, 0.3] : [0.25, 0.65] });
  const lift = float.interpolate({ inputRange: [0, 1], outputRange: [0, -6] });
  const mouthWidth = mouth.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] });

  return (
    <Animated.View
      accessibilityLabel="uz0 robot"
      style={{ width: size, height: size, transform: [{ translateY: lift }] }}
    >
      <Animated.View
        style={[styles.glow, { borderRadius: size, opacity: glowOpacity, transform: [{ scale: 1.08 }] }]}
      />
      <Image source={{ uri: ROBOT_IMAGE_URI }} style={{ width: size, height: size, borderRadius: size * 0.22 }} />
      {EYES.map((eye, index) => (
        <View
          key={index}
          pointerEvents="none"
          style={[
            styles.lidFrame,
            { left: eye.left * size, top: eye.top * size, width: eye.width * size, height: eye.height * size },
          ]}
        >
          <Animated.View style={[styles.lid, { transform: [{ scaleY: lids }] }]} />
        </View>
      ))}
      {mood === 'talking' ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.mouth,
            {
              left: (MOUTH.centerX - MOUTH.width / 2) * size,
              top: MOUTH.top * size,
              width: MOUTH.width * size,
              height: Math.max(2, MOUTH.height * size),
              transform: [{ scaleX: mouthWidth }],
            },
          ]}
        />
      ) : null}
    </Animated.View>
  );
}

/** 0→1→0 loop that rests at 0 when disabled. */
function useLoop(duration: number, enabled: boolean): Animated.Value {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!enabled) {
      value.setValue(0);
      return;
    }
    const half = { duration: duration / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true };
    const loop = Animated.loop(
      Animated.sequence([Animated.timing(value, { toValue: 1, ...half }), Animated.timing(value, { toValue: 0, ...half })]),
    );
    loop.start();
    return () => loop.stop();
  }, [duration, enabled, value]);
  return value;
}

/** Eyelid scale: 0 = open, 1 = closed. Blinks every few seconds. */
function useBlink(): Animated.Value {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const blink = () => {
      Animated.sequence([
        Animated.timing(value, { toValue: 1, duration: 80, useNativeDriver: true }),
        Animated.timing(value, { toValue: 0, duration: 120, useNativeDriver: true }),
      ]).start();
      timer = setTimeout(blink, 2500 + Math.random() * 2500);
    };
    timer = setTimeout(blink, 1500);
    return () => clearTimeout(timer);
  }, [value]);
  return value;
}

const styles = StyleSheet.create({
  glow: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.accent },
  lidFrame: { position: 'absolute', overflow: 'hidden', justifyContent: 'flex-start' },
  lid: { width: '100%', height: '100%', backgroundColor: FACE_COLOR },
  mouth: { position: 'absolute', borderRadius: 4, backgroundColor: colors.accent },
});
