import { Text, View } from 'react-native';
import { fitsMemory, formatSize, ModelSpec } from '../ai/models';
import { Pressable } from './Pressable';
import { fonts, makeStyles } from './theme';

interface Props {
  models: readonly ModelSpec[];
  selectedId: string;
  recommendedId: string;
  /** Total memory of this phone in bytes, or null when unknown. */
  ram: number | null;
  onSelect: (id: string) => void;
}

/** The AI models to choose from, smallest first. A model the phone does not have the memory for is shown but cannot be picked. */
export function ModelChoice({ models, selectedId, recommendedId, ram, onSelect }: Props) {
  const styles = useStyles();
  return (
    <View style={styles.list} accessibilityRole="radiogroup">
      {models.map((m) => {
        const fits = fitsMemory(m, ram);
        const on = m.id === selectedId;
        return (
          <Pressable
            key={m.id}
            accessibilityRole="radio"
            accessibilityState={{ selected: on, disabled: !fits }}
            disabled={!fits}
            onPress={() => onSelect(m.id)}
            style={[styles.option, on && styles.optionOn, !fits && styles.optionOff]}
          >
            <View style={[styles.radio, on && styles.radioOn]}>{on && <View style={styles.dot} />}</View>
            <View style={styles.text}>
              <View style={styles.nameRow}>
                <Text style={styles.name}>{m.label}</Text>
                {m.id === recommendedId && fits && (
                  <View style={styles.tag}>
                    <Text style={styles.tagText}>RECOMMENDED</Text>
                  </View>
                )}
              </View>
              <Text style={styles.blurb}>{m.blurb}</Text>
              <Text style={styles.meta}>{fits ? `${formatSize(m.sizeBytes)} download` : `Needs about ${formatSize(m.minRamBytes)} of memory; this phone has less.`}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    list: { gap: 8 },
    option: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', padding: 12, borderRadius: 14, borderWidth: 1, borderColor: c.line, backgroundColor: c.raised },
    optionOn: { borderColor: c.text, backgroundColor: c.surface },
    optionOff: { opacity: 0.55 },
    radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: c.muted, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
    radioOn: { borderColor: c.text },
    dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.text },
    text: { flex: 1, gap: 3 },
    nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
    name: { fontFamily: fonts.uiBold, fontSize: 16, color: c.text },
    tag: { backgroundColor: c.lime, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
    tagText: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.6, color: c.onLime },
    blurb: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21, color: c.text },
    meta: { fontFamily: fonts.ui, fontSize: 14, color: c.muted },
  } as const;
});
