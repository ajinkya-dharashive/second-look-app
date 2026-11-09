import { Fragment, useState } from 'react';
import { Text, View } from 'react-native';
import { Pressable } from './Pressable';
import type { FullCheckResult } from '../obd/fullScan';
import { ExpandAll } from './Collapsible';
import { RESULT_SECTIONS, useResultStyles } from './fullResultSections';
import { useTheme } from './theme';

/** One finished Full check: summary, Share at the top, then sections that open and close. Used live and from History. */
export function FullCheckResultView({ result, onShare }: { result: FullCheckResult; onShare: (r: FullCheckResult) => void }) {
  const styles = useResultStyles();
  const { urgency } = useTheme();
  const problems = result.stored.length + result.permanent.length;
  const tone = problems > 0 || result.status?.milOn ? 'Moderate' : 'Low';

  // Sections that hold problems start open; the rest start closed.
  const [open, setOpen] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(RESULT_SECTIONS.filter((s) => s.collapsible).map((s) => [s.id, s.defaultOpen?.(result) ?? false])),
  );
  const ids = Object.keys(open);
  const allOpen = ids.every((i) => open[i]);
  const toggle = (id: string) => setOpen((o) => ({ ...o, [id]: !o[id] }));
  const setAll = () => setOpen(Object.fromEntries(ids.map((i) => [i, !allOpen])));

  return (
    <>
      <View style={[styles.summary, { backgroundColor: urgency[tone].bg }]} accessibilityRole="summary">
        <Text style={[styles.summaryHead, { color: urgency[tone].fg }]}>
          {problems === 0 && !result.status?.milOn ? 'No engine or exhaust problems' : `${result.stored.length} saved, ${result.permanent.length} that stay until fixed`}
        </Text>
        <Text style={[styles.summaryBody, { color: urgency[tone].fg }]}>
          {result.status ? `Check-engine light is ${result.status.milOn ? 'ON' : 'off'}. ` : ''}
          {result.pending.length > 0 ? `${result.pending.length} possible problem${result.pending.length > 1 ? 's' : ''} building up.` : 'Nothing is building up.'}
        </Text>
      </View>

      <Pressable accessibilityRole="button" onPress={() => onShare(result)} style={styles.outlined}>
        <Text style={styles.outlinedText}>Share report</Text>
      </Pressable>
      <ExpandAll allOpen={allOpen} onPress={setAll} />

      {RESULT_SECTIONS.map((sec) => (
        <Fragment key={sec.id}>{sec.render(result, { styles, urgency, open: !!open[sec.id], toggle: () => toggle(sec.id) })}</Fragment>
      ))}
    </>
  );
}
