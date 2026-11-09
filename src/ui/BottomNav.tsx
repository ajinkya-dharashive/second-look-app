import { Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, IconName } from './icons';
import { fonts, makeStyles, useTheme } from './theme';

// 'scan' is the Home tab; it sits in the center. Whichever tab is open gets the lime pill.
const INACTIVE = '#a9aca2';
export type Tab = 'assistant' | 'scan' | 'settings';

const ITEMS: { key: Tab; label: string; icon: IconName }[] = [
  { key: 'assistant', label: 'Ask AI', icon: 'spark' },
  { key: 'scan', label: 'Home', icon: 'home' },
  { key: 'settings', label: 'Settings', icon: 'settings' },
];

interface Props {
  active: Tab;
  onChange: (t: Tab) => void;
}

/** Floating dark bar with Home in the centre. The open tab gets a lime pill; the others stay plain. */
export function BottomNav({ active, onChange }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(14, insets.bottom) }]}>
      <View style={styles.bar}>
        {ITEMS.map((i) => {
          const on = active === i.key;
          return (
            <Pressable
              key={i.key}
              accessibilityRole="tab"
              accessibilityLabel={i.label}
              accessibilityState={{ selected: on }}
              onPress={() => onChange(i.key)}
              style={styles.item}
            >
              <View key={on ? 'on' : 'off'} style={[styles.pill, on && styles.pillOn]}>
                <Icon name={i.icon} size={22} color={on ? colors.onLime : INACTIVE} />
              </View>
              <Text maxFontSizeMultiplier={1.3} numberOfLines={1} style={[styles.label, on && styles.labelOn]}>
                {i.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    wrap: { paddingHorizontal: 14, paddingBottom: 14, paddingTop: 6, alignItems: 'center' },
    bar: {
      flexDirection: 'row',
      width: '100%',
      maxWidth: 500,
      backgroundColor: c.ink,
      borderColor: '#34372f',
      borderWidth: 1,
      borderRadius: 18,
      paddingVertical: 8,
      paddingHorizontal: 7,
      boxShadow: '0 20px 50px rgba(0,0,0,0.3)',
    },
    item: { flex: 1, alignItems: 'center', gap: 4, justifyContent: 'center' },
    // Always has a background colour (clear when closed): on Android, a view that only gains its background later can lose its rounded corners.
    pill: { width: 56, height: 34, borderRadius: 14, backgroundColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
    pillOn: { backgroundColor: c.lime },
    label: { fontFamily: fonts.ui, fontSize: 12, color: INACTIVE },
    labelOn: { fontFamily: fonts.uiBold, color: c.onInk },
  } as const;
});
