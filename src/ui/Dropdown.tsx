import { useState } from 'react';
import { Modal, Pressable as RNPressable, ScrollView, Text, View } from 'react-native';
import { Checkbox } from './Checkbox';
import { Icon } from './icons';
import { dropdownSummary, nextValue, type DropdownOption } from './dropdownLogic';
import { Pressable } from './Pressable';
import { fonts, makeStyles, useTheme } from './theme';

interface Props {
  /** Shown on the trigger and as the dialog title, such as "Type" or "Vehicle". */
  title: string;
  options: DropdownOption[];
  /** Ticked ids. Empty means no restriction, shown as `allLabel`. */
  value: string[];
  onChange: (next: string[]) => void;
  allLabel: string;
  /** Pick one option at a time instead of several. */
  single?: boolean;
}

/** A button that opens a list to pick from. Several can be ticked unless `single` is set. */
export function Dropdown({ title, options, value, onChange, allLabel, single = false }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const summary = dropdownSummary(options, value, allLabel);
  const active = value.length > 0;

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${title}: ${summary}`}
        accessibilityHint="Opens a list"
        style={[styles.trigger, active && styles.triggerOn]}
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.triggerTitle}>{title.toUpperCase()}</Text>
          <Text style={[styles.triggerText, active && styles.triggerTextOn]} numberOfLines={1}>
            {summary}
          </Text>
        </View>
        <View style={{ transform: [{ rotate: '90deg' }] }}>
          <Icon name="chevron" size={14} color={active ? colors.onLime : colors.muted} />
        </View>
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <RNPressable style={styles.backdrop} onPress={() => setOpen(false)} accessibilityLabel={`Close ${title} list`}>
          <RNPressable style={styles.card} onPress={() => {}} accessibilityViewIsModal>
            <Text style={styles.title}>{title}</Text>
            <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 8 }}>
              <Pressable
                onPress={() => {
                  onChange([]);
                  if (single) setOpen(false);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: !active }}
                style={[styles.row, !active && styles.rowOn]}
              >
                <Text style={styles.rowText}>{allLabel}</Text>
                {!active && <Icon name="check" size={18} color={colors.text} />}
              </Pressable>
              {options.map((o) => {
                const on = value.includes(o.id);
                const toggleIt = () => {
                  onChange(nextValue(options, value, o.id, single));
                  if (single) setOpen(false);
                };
                return (
                  <Pressable key={o.id} onPress={toggleIt} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.row, on && styles.rowOn]}>
                    <Text style={[styles.rowText, { flex: 1 }]}>{o.label}</Text>
                    {single ? on && <Icon name="check" size={18} color={colors.text} /> : <Checkbox checked={on} onToggle={toggleIt} label={on ? `Remove ${o.label}` : `Add ${o.label}`} />}
                  </Pressable>
                );
              })}
            </ScrollView>
            {!single && (
              <Pressable onPress={() => setOpen(false)} accessibilityRole="button" style={styles.done}>
                <Text style={styles.doneText}>Done</Text>
              </Pressable>
            )}
          </RNPressable>
        </RNPressable>
      </Modal>
    </>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    trigger: { flex: 1, minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 6 },
    triggerOn: { backgroundColor: c.lime, borderColor: c.lime },
    triggerTitle: { fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1, color: c.muted },
    triggerText: { fontFamily: fonts.uiBold, fontSize: 14, color: c.text },
    triggerTextOn: { color: c.onLime },
    backdrop: { flex: 1, backgroundColor: 'rgba(23,25,21,0.55)', alignItems: 'center', justifyContent: 'center', padding: 20 },
    card: { width: '100%', maxWidth: 420, backgroundColor: c.surface, borderRadius: 18, padding: 18, gap: 10, boxShadow: '0 24px 60px rgba(0,0,0,0.35)' },
    title: { fontFamily: fonts.uiBold, fontSize: 17, letterSpacing: -0.3, color: c.text },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, backgroundColor: c.raised, borderColor: 'transparent', borderWidth: 1, borderRadius: 12, padding: 12, minHeight: 48 },
    rowOn: { borderColor: c.lime },
    rowText: { fontFamily: fonts.uiBold, fontSize: 15, color: c.text },
    done: { minHeight: 48, borderRadius: 11, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' },
    doneText: { fontFamily: fonts.uiBold, fontSize: 15, color: c.lime },
  } as const;
});
