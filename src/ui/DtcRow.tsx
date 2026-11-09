import { useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { DIY_LABEL, rupees } from '../dtc/adviceText';
import { isGeneralGuidance } from '../dtc/derive';
import type { DtcEntry } from '../dtc/dtcDatabase';
import { Checkbox } from './Checkbox';
import { EntryNotes } from './EntryNotes';
import { Pressable } from './Pressable';
import { fonts, makeStyles, useTheme } from './theme';

interface Props {
  entry: DtcEntry;
  /** A note such as "seen again in 3 scans". */
  note?: string | null;
  /** Replaces the usual "what this means" sentence, for example for a code we have no description for. */
  explanation?: string;
  /** Extra lines under the explanation when the row is open, such as a control unit's own status for the fault. */
  children?: ReactNode;
  /** When set, a tick box shows on the left. Tapping the row still opens and closes its details. */
  selectable?: boolean;
  selected?: boolean;
  onToggle?: () => void;
  /** Start with the details showing. */
  defaultOpen?: boolean;
}

/**
 * One fault code, with its urgency; tap to open what it means, the likely causes and, when we have them, what to try,
 * whether you can do it yourself and a rough cost. Used by the scan result, the Full check and the other-computers scan.
 */
export function DtcRow({ entry, note, explanation, children, selectable = false, selected = false, onToggle, defaultOpen = false }: Props) {
  const styles = useStyles();
  const { urgency } = useTheme();
  const [open, setOpen] = useState(defaultOpen);
  const u = urgency[entry.urgency];
  return (
    <View>
      <View style={styles.rowWrap}>
        {selectable && <Checkbox checked={selected} onToggle={onToggle ?? (() => {})} label={`Select ${entry.code}`} />}
        <Pressable style={styles.row} onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: open }}>
          <View style={[styles.bubble, { backgroundColor: u.bg }]}>
            <Text style={[styles.bubbleText, { color: u.accent }]}>!</Text>
          </View>
          <View style={styles.rowMain}>
            <Text style={[styles.code, { color: u.fg }]}>{entry.code}</Text>
            <Text style={styles.rowTitle}>{entry.short_description}</Text>
            <Text style={styles.rowSub} numberOfLines={open ? undefined : 1}>
              {entry.likely_causes[0] ?? entry.category}
            </Text>
            {!!note && <Text style={styles.rowNote}>{note}</Text>}
          </View>
          <View style={[styles.pill, { backgroundColor: u.bg }]}>
            <Text style={[styles.pillText, { color: u.fg }]}>{entry.urgency.toUpperCase()}</Text>
          </View>
          <Text style={[styles.chevron, open && styles.chevronOpen]}>›</Text>
        </Pressable>
      </View>
      {open && (
        <View style={styles.detail}>
          {entry.do_not_drive === true && (
            <View style={[styles.banner, { backgroundColor: u.bg, borderColor: u.accent }]} accessibilityRole="alert">
              <Text style={[styles.bannerTitle, { color: u.fg }]}>Do not keep driving</Text>
              <Text style={[styles.bannerText, { color: u.fg }]}>Driving with this fault could harm you or the car, or leave you stuck. Get it checked first.</Text>
            </View>
          )}
          <Text style={styles.detailHead}>What this means</Text>
          <Text style={styles.detailBody}>{explanation ?? entry.explanation}</Text>
          {entry.likely_causes.length > 0 && (
            <>
              <Text style={[styles.detailHead, { marginTop: 10 }]}>Likely causes</Text>
              {entry.likely_causes.map((cause) => (
                <Text key={cause} style={styles.detailBody}>
                  • {cause}
                </Text>
              ))}
            </>
          )}
          {entry.fix_steps && entry.fix_steps.length > 0 && (
            <>
              <Text style={[styles.detailHead, { marginTop: 10 }]}>What to try</Text>
              {entry.fix_steps.map((step, i) => (
                <Text key={step} style={styles.detailBody}>
                  {i + 1}. {step}
                </Text>
              ))}
              {isGeneralGuidance(entry) && <Text style={styles.small}>General guidance for this kind of fault, not written for this exact code.</Text>}
            </>
          )}
          {entry.diy && (
            <>
              <Text style={[styles.detailHead, { marginTop: 10 }]}>Can I do it myself?</Text>
              <Text style={styles.detailBody}>{DIY_LABEL[entry.diy]}</Text>
            </>
          )}
          {entry.cost_inr && (
            <>
              <Text style={[styles.detailHead, { marginTop: 10 }]}>Rough cost</Text>
              <Text style={styles.detailBody}>
                About {rupees(entry.cost_inr.low)} to {rupees(entry.cost_inr.high)}. An estimate; your car and city can change it a lot.
              </Text>
            </>
          )}
          <EntryNotes entry={entry} />
          {children}
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    rowWrap: { flexDirection: 'row', alignItems: 'center', gap: 2 },
    row: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.raised, borderRadius: 12, padding: 12 },
    bubble: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    bubbleText: { fontFamily: fonts.uiBold, fontSize: 18 },
    rowMain: { flex: 1, gap: 2 },
    code: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1 },
    rowTitle: { fontFamily: fonts.uiBold, fontSize: 15, color: c.text },
    rowSub: { fontFamily: fonts.ui, fontSize: 12, color: c.muted },
    rowNote: { fontFamily: fonts.uiBold, fontSize: 12, color: t.urgency.Moderate.fg },
    pill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
    pillText: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.8 },
    chevron: { fontSize: 20, color: c.muted },
    chevronOpen: { transform: [{ rotate: '90deg' }] },
    detail: { borderLeftWidth: 1, borderLeftColor: c.line, marginLeft: 20, marginTop: 8, marginBottom: 4, paddingLeft: 18, paddingVertical: 2, gap: 4 },
    detailHead: { fontFamily: fonts.uiBold, fontSize: 12, color: c.text },
    detailBody: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 22, color: c.muted },
    small: { fontFamily: fonts.ui, fontSize: 12, lineHeight: 17, color: c.muted },
    banner: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 4, marginBottom: 8 },
    bannerTitle: { fontFamily: fonts.uiBold, fontSize: 15 },
    bannerText: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20 },
  } as const;
});
