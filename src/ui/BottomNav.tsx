import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, IconName } from './icons';
import { fonts, makeStyles, useTheme } from './theme';

// 'scan' is the Home tab; it sits in the center.
export type Tab = 'history' | 'scan' | 'assistant' | 'settings';

const ITEMS: { key: Tab; label: string; icon: IconName }[] = [
  { key: 'history', label: 'History', icon: 'clock' },
  { key: 'scan', label: 'Home', icon: 'home' },
  { key: 'assistant', label: 'Ask AI', icon: 'spark' },
  { key: 'settings', label: 'Settings', icon: 'settings' },
];

interface Props {
  active: Tab;
  onChange: (t: Tab) => void;
}

/** Floating dark bar, as in the reference's mobile nav, with Home as the lime center button. */
export function BottomNav({ active, onChange }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(14, insets.bottom) }]}>
      <View style={styles.bar}>
        {ITEMS.map((i) => {
          const on = active === i.key;
          const center = i.key === 'scan';
          return (
            <Pressable
              key={i.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => onChange(i.key)}
              style={styles.item}
            >
              <View style={center ? [styles.centerBtn, !on && styles.centerBtnIdle] : styles.iconBox}>
                <Icon name={i.icon} size={center ? 22 : 19} color={center ? colors.onLime : on ? colors.lime : '#a9aca2'} />
              </View>
              <Text style={[styles.label, on && styles.labelOn]}>{i.label}</Text>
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
    iconBox: { height: 34, alignItems: 'center', justifyContent: 'center' },
    centerBtn: { width: 50, height: 34, borderRadius: 12, backgroundColor: c.lime, alignItems: 'center', justifyContent: 'center' },
    centerBtnIdle: { opacity: 0.8 },
    label: { fontFamily: fonts.ui, fontSize: 10, color: '#a9aca2' },
    labelOn: { color: c.onInk },
  } as const;
});
