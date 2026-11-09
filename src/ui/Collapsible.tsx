import { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { Icon } from './icons';
import { Pressable } from './Pressable';
import { TermLabel } from './TermLabel';
import { fonts, makeStyles, useTheme } from './theme';

interface Props {
  plain: string;
  standard?: string;
  /** Short line shown on the right while closed, such as "None" or "2 faults". */
  summary?: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}

/** A card whose heading opens and closes its content. */
export function Collapsible({ plain, standard, summary, open, onToggle, children }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={summary ? `${plain}, ${summary}` : plain}
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        style={styles.head}
      >
        <TermLabel plain={plain} standard={standard} bold />
        <View style={styles.right}>
          {!!summary && <Text style={styles.summary}>{summary}</Text>}
          <View style={open && styles.chevronOpen}>
            <Icon name="chevron" size={16} color={colors.muted} />
          </View>
        </View>
      </Pressable>
      {open && <View style={styles.body}>{children}</View>}
    </View>
  );
}

/** Expand all / Collapse all link. */
export function ExpandAll({ allOpen, onPress }: { allOpen: boolean; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.expandAll}>
      <Text style={styles.expandAllText}>{allOpen ? 'Collapse all' : 'Expand all'}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    card: { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 18, overflow: 'hidden', ...t.shadow },
    head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: 16, minHeight: 56 },
    right: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 0 },
    summary: { fontFamily: fonts.mono, fontSize: 12, color: c.muted },
    chevronOpen: { transform: [{ rotate: '90deg' }] },
    body: { paddingHorizontal: 16, paddingBottom: 16, gap: 8 },
    expandAll: { alignSelf: 'flex-end', minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
    expandAllText: { fontFamily: fonts.uiBold, fontSize: 14, color: c.text, textDecorationLine: 'underline' },
  } as const;
});
