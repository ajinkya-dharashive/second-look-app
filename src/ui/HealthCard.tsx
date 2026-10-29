import { Pressable, Text, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { bySeverity, healthScore } from '../obd/health';
import { ScanResult } from '../obd/scanner';
import { Icon } from './icons';
import { fonts, makeStyles, useTheme } from './theme';

interface Props {
  result: ScanResult | null;
  onViewReport: () => void;
}

const CIRC = 2 * Math.PI * 50;

/** Dark "vehicle health" hero from the reference: copy, score ring, car, last-scan footer. */
export function HealthCard({ result, onViewReport }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const n = result?.codes.length ?? 0;
  const score = result ? healthScore(result.codes) : null;
  const worst = result && n > 0 ? bySeverity(result.codes)[0].urgency : null;

  const title = !result ? 'Run your first scan' : n === 0 ? 'Your car is doing great' : `${n} ${n === 1 ? 'item needs' : 'items need'} attention`;
  const body = !result
    ? 'Scan your vehicle to see its fault codes and an estimated health score.'
    : n === 0
      ? 'No fault codes were found on the last scan.'
      : worst === 'Critical'
        ? 'At least one critical code was found. Review it before driving.'
        : 'Review the codes below. None are marked critical.';

  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <View style={{ flex: 1 }}>
          <Text style={styles.overline}>VEHICLE HEALTH</Text>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.body}>{body}</Text>
        </View>
        <View style={styles.ring} accessibilityLabel={score === null ? 'Health score unavailable' : `Health score ${score} out of 100`}>
          <Svg width={96} height={96} viewBox="0 0 120 120">
            <Circle cx="60" cy="60" r="50" stroke="#33362f" strokeWidth={7} fill="none" />
            {score !== null && (
              <Circle
                cx="60"
                cy="60"
                r="50"
                stroke={colors.lime}
                strokeWidth={7}
                fill="none"
                strokeLinecap="round"
                strokeDasharray={`${CIRC}`}
                strokeDashoffset={CIRC * (1 - score / 100)}
                transform="rotate(-90 60 60)"
              />
            )}
          </Svg>
          <View style={styles.ringText}>
            <Text style={styles.score}>{score ?? '—'}</Text>
            <Text style={styles.outOf}>/ 100</Text>
          </View>
        </View>
      </View>

      <View style={styles.car}>
        <Svg width="100%" height="100%" viewBox="0 0 620 220" preserveAspectRatio="xMidYMid meet">
          <Path
            d="M54 145c7-25 25-38 57-43l104-12 57-50c17-15 33-19 61-19h84c26 0 46 8 67 29l39 41 54 19c19 7 30 21 33 41l2 22h-55c-4-29-23-46-50-46s-47 18-51 46H192c-3-29-23-46-50-46s-47 18-51 46H45z"
            fill="#444840"
            stroke="#6a6f63"
            strokeWidth={2}
          />
          <Path d="m247 87 48-42c9-8 17-10 35-10h28v50z" fill="#191b18" stroke="#62675c" strokeWidth={2} />
          <Path d="M374 35h37c19 0 33 5 49 20l28 29-114 1z" fill="#191b18" stroke="#62675c" strokeWidth={2} />
          <Path d="M215 92h290M359 38v49M474 94l28 18M75 143h24" fill="none" stroke="#777d70" strokeWidth={2} />
          <Path d="m526 112 39 13" fill="none" stroke={colors.lime} strokeWidth={5} strokeLinecap="round" />
          {[142, 507].map((cx) => (
            <G key={cx}>
              <Circle cx={cx} cy="171" r="37" fill="#0c0d0c" stroke="#3a3d37" strokeWidth={4} />
              <Circle cx={cx} cy="171" r="21" fill="#363a33" stroke="#777d70" strokeWidth={2} />
              <Circle cx={cx} cy="171" r="7" fill={colors.lime} />
            </G>
          ))}
        </Svg>
      </View>

      <View style={styles.bottom}>
        <View style={styles.when}>
          <Icon name="clock" size={15} color="#888c81" />
          <Text style={styles.whenText}>{result ? `Last scan: ${formatWhen(result.timestamp)}` : 'No scans yet'}</Text>
        </View>
        {result && (
          <Pressable onPress={onViewReport} accessibilityRole="button" style={styles.report}>
            <Text style={styles.reportText}>View report</Text>
            <Icon name="arrow" size={16} color={colors.onInk} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

function formatWhen(ts: number): string {
  const d = new Date(ts);
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? `Today, ${time}` : `${d.toLocaleDateString()}, ${time}`;
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    card: { backgroundColor: c.ink, borderRadius: 18, padding: 22, ...t.shadow },
    top: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    overline: { fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.4, color: '#9ca094', marginBottom: 7 },
    title: { fontFamily: fonts.uiBold, fontSize: 20, letterSpacing: -0.6, color: c.onInk },
    body: { fontFamily: fonts.ui, fontSize: 12, lineHeight: 19, color: '#a8aca0', marginTop: 8 },
    ring: { width: 96, height: 96 },
    ringText: { position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' },
    score: { fontFamily: fonts.uiBold, fontSize: 26, letterSpacing: -1.5, color: c.onInk },
    outOf: { fontFamily: fonts.ui, fontSize: 9, color: '#888c81' },
    car: { width: '100%', aspectRatio: 620 / 220, marginTop: 6 },
    bottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
    when: { flexDirection: 'row', alignItems: 'center', gap: 7, flexShrink: 1 },
    whenText: { fontFamily: fonts.ui, fontSize: 10, color: '#888c81' },
    report: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6 },
    reportText: { fontFamily: fonts.uiBold, fontSize: 11, color: c.onInk },
  } as const;
});
