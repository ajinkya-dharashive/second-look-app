import { Text, View } from 'react-native';
import { isWeak, sortWorstFirst, testMargin } from '../obd/mode06';
import type { Mode06Test } from '../obd/mode06Types';
import { Collapsible } from './Collapsible';
import type { ResultSection } from './fullResultSections';
import { fonts, makeStyles, useTheme } from './theme';

const useStyles = makeStyles((t) => ({
  group: { gap: 8, borderTopWidth: 1, borderTopColor: t.colors.line, paddingTop: 10 },
  name: { fontFamily: fonts.uiBold, fontSize: 14, color: t.colors.text },
  row: { gap: 4 },
  rowHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  rowValue: { fontFamily: fonts.mono, fontSize: 14, color: t.colors.text, flexShrink: 1, textAlign: 'right' },
  track: { height: 8, borderRadius: 4, backgroundColor: t.colors.raised, borderColor: t.colors.line, borderWidth: 1, overflow: 'hidden' },
  limits: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
  limitText: { fontFamily: fonts.mono, fontSize: 11, color: t.colors.muted },
  flag: { fontFamily: fonts.uiBold, fontSize: 12 },
}));

const withUnit = (n: number, unit: string) => `${n}${unit ? ` ${unit}` : ''}`;

/** A bar from the lower limit to the upper limit, filled up to the value. Only drawn when both limits make a range. */
function RangeBar({ test, color }: { test: Mode06Test; color: string }) {
  const styles = useStyles();
  if (test.min === null || test.max === null || test.max <= test.min) return null;
  const at = Math.min(1, Math.max(0, (test.value - test.min) / (test.max - test.min)));
  return (
    <View>
      <View style={styles.track}>
        <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: `${at * 100}%`, backgroundColor: color }} />
      </View>
      <View style={styles.limits}>
        <Text style={styles.limitText}>{withUnit(test.min, test.unit)}</Text>
        <Text style={styles.limitText}>{withUnit(test.max, test.unit)}</Text>
      </View>
    </View>
  );
}

function TestRow({ test }: { test: Mode06Test }) {
  const styles = useStyles();
  const { urgency } = useTheme();
  const weak = isWeak(test);
  const failed = test.pass === false;
  const color = failed ? urgency.Critical.fg : weak ? urgency.Moderate.fg : urgency.Low.accent;
  const status = failed ? 'Failed' : weak ? 'Getting weak' : test.pass ? 'Passed' : 'No limits given';
  return (
    <View style={styles.row} accessible accessibilityLabel={`Test ${test.tid.toString(16).toUpperCase()}: ${withUnit(test.value, test.unit)}. ${status}.`}>
      <View style={styles.rowHead}>
        <Text style={[styles.flag, { color: test.pass === null ? urgency.Informational.fg : failed || weak ? color : urgency.Low.fg }]}>{status}</Text>
        <Text style={styles.rowValue}>{withUnit(test.value, test.unit)}</Text>
      </View>
      <RangeBar test={test} color={color} />
    </View>
  );
}

function Group({ name, tests }: { name: string; tests: Mode06Test[] }) {
  const styles = useStyles();
  return (
    <View style={styles.group}>
      <Text style={styles.name}>{name}</Text>
      {tests.map((t) => (
        <TestRow key={`${t.mid}-${t.tid}`} test={t} />
      ))}
    </View>
  );
}

/** Tests grouped by monitor, the monitor with the closest-to-failing test first. */
function groupByMonitor(tests: readonly Mode06Test[]): { mid: number; name: string; tests: Mode06Test[] }[] {
  const margin = (t: Mode06Test) => (t.pass === false ? -1 : (testMargin(t) ?? Infinity));
  const groups = new Map<number, Mode06Test[]>();
  for (const t of tests) groups.set(t.mid, [...(groups.get(t.mid) ?? []), t]);
  return [...groups.entries()]
    .map(([mid, list]) => ({ mid, name: list[0].name, tests: sortWorstFirst(list) }))
    .sort((a, b) => margin(a.tests[0]) - margin(b.tests[0]) || a.mid - b.mid);
}

export const mode06ResultSections: ResultSection[] = [
  {
    id: 'mode06',
    order: 150,
    collapsible: true,
    // Open when anything failed or is getting weak.
    defaultOpen: (r) => !!r.mode06?.tests.some((t) => t.pass === false || isWeak(t)),
    render: (r, { styles, open, toggle }) => {
      // Checks saved before Mode 06 existed have no result: nothing to show.
      if (!r.mode06) return null;
      const { supported, tests } = r.mode06;
      const bad = tests.filter((t) => t.pass === false).length;
      const weak = tests.filter(isWeak).length;
      const summary = !supported ? 'Not offered' : tests.length === 0 ? 'None' : bad > 0 ? `${bad} failed` : weak > 0 ? `${weak} getting weak` : 'All fine';
      return (
        <Collapsible plain="How close parts are to failing" standard="Mode 06 test results" summary={summary} open={open} onToggle={toggle}>
          {!supported && <Text style={styles.muted}>This car does not share these test results. Many cars do not, especially older ones. That is normal and not a fault.</Text>}
          {supported && tests.length === 0 && <Text style={styles.muted}>The car did not give any test results.</Text>}
          {tests.length > 0 && <Text style={styles.muted}>The car tests its own parts and keeps the score. A bar near either end means the part is close to the limit the maker set.</Text>}
          {groupByMonitor(tests).map((g) => (
            <Group key={g.mid} name={g.name} tests={g.tests} />
          ))}
        </Collapsible>
      );
    },
  },
];
