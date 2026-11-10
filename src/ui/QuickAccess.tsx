import { Text, View } from 'react-native';
import { Icon, IconName } from './icons';
import { Pressable } from './Pressable';
import { fonts, makeStyles, useTheme } from './theme';

export interface QuickTile {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}

/** Home's shortcuts to the tools used most, as a two-by-two grid of tiles. */
export function QuickAccess({ tiles }: { tiles: QuickTile[] }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View>
      <Text style={styles.overline}>QUICK ACCESS</Text>
      <View style={styles.grid}>
        {tiles.map((t) => (
          <Pressable
            key={t.label}
            onPress={t.onPress}
            disabled={t.disabled}
            accessibilityRole="button"
            accessibilityLabel={t.label}
            accessibilityState={{ disabled: !!t.disabled }}
            style={[styles.tile, t.disabled && styles.off]}
          >
            <View style={styles.icon}>
              <Icon name={t.icon} size={22} color={colors.lime} />
            </View>
            <Text style={styles.label}>{t.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    overline: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1.4, color: c.muted },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 },
    tile: { flexBasis: '47%', flexGrow: 1, minHeight: 88, backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 18, padding: 14, gap: 10, ...t.shadow },
    icon: { width: 40, height: 40, borderRadius: 10, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' },
    label: { fontFamily: fonts.uiBold, fontSize: 15, color: c.text },
    off: { opacity: 0.45 },
  } as const;
});
