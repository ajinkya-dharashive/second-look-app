import { Platform, Pressable as RNPressable, PressableProps, StyleProp, ViewStyle } from 'react-native';
import { useTheme } from './theme';

/**
 * The app's Pressable: the same as React Native's, plus each platform's own touch feedback. Android gets
 * the Material ripple; iPhone gets the brief dimming standard controls have. Use the plain one from
 * react-native where feedback would look wrong, such as a full-screen dimmed backdrop.
 */
export function Pressable({ style, android_ripple, disabled, ...rest }: PressableProps) {
  const { scheme } = useTheme();
  const ripple =
    Platform.OS === 'android' && !disabled ? { color: scheme === 'dark' ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.10)', ...android_ripple } : undefined;
  return (
    <RNPressable
      {...rest}
      disabled={disabled}
      android_ripple={ripple}
      style={(state): StyleProp<ViewStyle> => [typeof style === 'function' ? style(state) : style, Platform.OS === 'ios' && state.pressed && { opacity: 0.65 }]}
    />
  );
}
