import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, makeStyles } from './theme';

/** A short message that floats above the tab bar and goes away by itself. Read aloud when it appears. */
export function Toast({ message }: { message: string | null }) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  if (!message) return null;
  return (
    <View pointerEvents="none" style={[styles.wrap, { bottom: Math.max(14, insets.bottom) + 84 }]}>
      <View style={styles.pill} accessibilityLiveRegion="polite" accessible accessibilityRole="alert">
        <Text style={styles.text}>{message}</Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: 20 },
  pill: { backgroundColor: t.colors.ink, borderRadius: 999, paddingHorizontal: 18, paddingVertical: 11, maxWidth: 440 },
  text: { fontFamily: fonts.uiBold, fontSize: 15, color: t.colors.onInk, textAlign: 'center' },
}));
