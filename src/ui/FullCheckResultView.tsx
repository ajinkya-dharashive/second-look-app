import { Fragment, useState } from 'react';
import { Text, View } from 'react-native';
import { ShareButton } from './IconButton';
import { Pressable } from './Pressable';
import type { FullCheckResult } from '../obd/fullScan';
import { ExpandAll } from './Collapsible';
import { RESULT_SECTIONS, useResultStyles } from './fullResultSections';
import { SelectionBar } from './SelectionBar';
import { allSelected, selectAll, toggle as toggleId, toggleAll, type Selection } from './selection';
import { useTheme } from './theme';

/** One finished Full check: summary, Share at the top, then sections that open and close. Used live and from History. */
export function FullCheckResultView({
  result,
  onShare,
  onClear,
}: {
  result: FullCheckResult;
  /** Leave out when the page offers its own share button. */
  onShare?: (r: FullCheckResult) => void;
  /** Offered only for the newest check: clearing acts on the car. Gets the codes ticked and how many could be ticked. */
  onClear?: (selected: string[], total: number) => void;
}) {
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

  // Choosing which codes to clear. The car clears all of them at once; the question afterwards says so.
  const clearable = [...new Set([...result.stored, ...result.pending].map((c) => c.code))];
  const [choosing, setChoosing] = useState(false);
  const [picked, setPicked] = useState<Selection>(new Set<string>());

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

      {onShare && (
        <View style={{ alignItems: 'flex-end' }}>
          <ShareButton label="Share report" onPress={() => onShare(result)} />
        </View>
      )}
      {onClear && clearable.length > 0 && !choosing && (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setPicked(selectAll(clearable));
            setChoosing(true);
          }}
          style={styles.outlined}
        >
          <Text style={styles.outlinedText}>Clear codes</Text>
        </Pressable>
      )}
      {onClear && choosing && (
        <SelectionBar
          count={picked.size}
          total={clearable.length}
          allSelected={allSelected(clearable, picked)}
          onToggleAll={() => setPicked((p) => toggleAll(clearable, p))}
          onCancel={() => setChoosing(false)}
          actionLabel="Clear codes"
          onAction={() => {
            const chosen = clearable.filter((c) => picked.has(c));
            setChoosing(false);
            onClear(chosen, clearable.length);
          }}
        />
      )}
      <ExpandAll allOpen={allOpen} onPress={setAll} />

      {RESULT_SECTIONS.map((sec) => (
        <Fragment key={sec.id}>
          {sec.render(result, {
            styles,
            urgency,
            open: !!open[sec.id],
            toggle: () => toggle(sec.id),
            selection: choosing ? { selected: picked, toggle: (code) => setPicked((p) => toggleId(p, code)) } : undefined,
          })}
        </Fragment>
      ))}
    </>
  );
}
