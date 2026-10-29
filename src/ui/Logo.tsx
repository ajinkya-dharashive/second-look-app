import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useTheme } from './theme';

/** Second Look mark: an eye (a second look) on the app's lime tile. */
export function Logo({ size = 34 }: { size?: number }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" accessibilityLabel="Second Look logo">
      <Rect width="32" height="32" rx="9" fill={colors.lime} />
      <Path
        d="M5 16c3-5 7-7.5 11-7.5S24 11 27 16c-3 5-7 7.5-11 7.5S8 21 5 16z"
        fill="none"
        stroke={colors.onLime}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Circle cx="16" cy="16" r="4" fill={colors.onLime} />
      <Circle cx="17.4" cy="14.6" r="1.2" fill={colors.lime} />
    </Svg>
  );
}
