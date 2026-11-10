import { Text, View } from 'react-native';
import { Icon } from './icons';
import { Pressable } from './Pressable';
import { fonts, makeStyles, useTheme } from './theme';

interface Props {
  /** How many are ticked and how many can be ticked. */
  count: number;
  total: number;
  /** True when everything is ticked, so the link reads "Deselect all". */
  allSelected: boolean;
  /** Leave out when Select all is offered elsewhere on the page. */
  onToggleAll?: () => void;
  onCancel: () => void;
  /** The main button, such as "Delete" or "Clear codes". The count is added to it. */
  actionLabel: string;
  onAction: () => void;
  /** Draws the main button in the warning colour (deleting). */
  danger?: boolean;
}

/** The strip shown while items are being picked: how many, Select all / Deselect all, Cancel and the action. */
export function SelectionBar({ count, total, allSelected, onToggleAll, onCancel, actionLabel, onAction, danger = false }: Props) {
  const styles = useStyles();
  const { urgency } = useTheme();
  const none = count === 0;
  return (
    <View style={styles.bar}>
      <View style={styles.top}>
        <Text style={styles.count} accessibilityLiveRegion="polite">
          {count} of {total} selected
        </Text>
        {onToggleAll && (
          <Pressable onPress={onToggleAll} accessibilityRole="button" hitSlop={8} style={styles.link} disabled={total === 0}>
            <Text style={styles.linkText}>{allSelected ? 'Deselect all' : 'Select all'}</Text>
          </Pressable>
        )}
      </View>
      <View style={styles.buttons}>
        <Pressable onPress={onCancel} accessibilityRole="button" style={[styles.btn, styles.cancel]}>
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
        <Pressable
          onPress={onAction}
          disabled={none}
          accessibilityRole="button"
          accessibilityLabel={`${actionLabel} ${count}`}
          accessibilityState={{ disabled: none }}
          style={[styles.btn, styles.goRow, danger ? { backgroundColor: urgency.Critical.bg, borderColor: urgency.Critical.accent, borderWidth: 1 } : styles.go, none && styles.off]}
        >
          {danger && <Icon name="trash" size={18} color={urgency.Critical.fg} />}
          <Text style={[styles.goText, danger && { color: urgency.Critical.fg }]}>{danger ? count : `${actionLabel} (${count})`}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    bar: { alignSelf: 'stretch', gap: 10, backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 16, padding: 12, ...t.shadow },
    top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
    count: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.6, color: c.muted },
    link: { minHeight: 44, justifyContent: 'center' },
    linkText: { fontFamily: fonts.uiBold, fontSize: 14, color: c.text, textDecorationLine: 'underline' },
    buttons: { flexDirection: 'row', gap: 10 },
    btn: { flex: 1, minHeight: 48, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
    cancel: { borderColor: c.line, borderWidth: 1 },
    cancelText: { fontFamily: fonts.uiBold, fontSize: 15, color: c.text },
    goRow: { flexDirection: 'row', gap: 8 },
    go: { backgroundColor: c.ink },
    goText: { fontFamily: fonts.uiBold, fontSize: 15, color: c.lime },
    off: { opacity: 0.4 },
  } as const;
});
