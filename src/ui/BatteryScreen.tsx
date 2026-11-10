import { useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { BatteryLevel, batteryVerdict, EMPTY_READINGS } from '../obd/battery';
import { Urgency } from '../dtc/dtcDatabase';
import { fonts, makeStyles, useTheme } from './theme';

/** `volts` is null when the adapter does not report voltage; `error` is plain words to show. */
export type VoltageRead = { volts: number | null } | { error: string };

interface Props {
  /** True when an adapter (or the simulator) is chosen on Home. */
  ready: boolean;
  onRead: () => Promise<VoltageRead>;
  onGoHome: () => void;
}

type StepKey = 'off' | 'idle' | 'revved';

const STEPS: { key: StepKey; title: string; how: string }[] = [
  { key: 'off', title: '1. Engine off', how: 'Turn the engine off. The most honest reading comes after the car has stood for an hour or more.' },
  { key: 'idle', title: '2. Engine idling', how: 'Start the engine and let it idle.' },
  { key: 'revved', title: '3. Engine revved', how: 'Keep the engine at about 2,000 rpm (a helper can hold the pedal), then read.' },
];

const LEVEL_URGENCY: Record<BatteryLevel, Urgency> = { problem: 'Critical', watch: 'Moderate', ok: 'Low' };

/** A guided battery and charging test: three readings of the voltage, and what they say. */
export function BatteryScreen({ ready, onRead, onGoHome }: Props) {
  const styles = useStyles();
  const { urgency } = useTheme();
  const [readings, setReadings] = useState(EMPTY_READINGS);
  const [busy, setBusy] = useState<StepKey | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const verdict = batteryVerdict(readings);
  // Set at once, before the screen redraws, so two quick taps on different steps cannot both start a reading.
  const reading = useRef(false);

  async function read(key: StepKey) {
    if (reading.current) return;
    reading.current = true;
    setBusy(key);
    setNote(null);
    try {
      const result = await onRead();
      if ('error' in result) setNote(result.error);
      else if (result.volts === null) setNote("Your adapter doesn't report battery voltage, so this check can't run with it.");
      else setReadings((r) => ({ ...r, [key]: result.volts }));
    } finally {
      reading.current = false;
      setBusy(null);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={styles.page}>
        <Text style={styles.h1}>Battery check</Text>
        <Text style={styles.muted}>
          Measures the battery with the engine off, idling and revved. It tells a weak battery from a charging fault, the two usual reasons a car will not start.
        </Text>

        {verdict && (
          <Pressable accessibilityRole="button" onPress={() => setReadings(EMPTY_READINGS)} style={styles.outlined}>
            <Text style={styles.outlinedText}>Start over</Text>
          </Pressable>
        )}

        {!ready && (
          <View style={styles.card}>
            <Text style={styles.muted}>Choose your adapter on Home first, then come back here.</Text>
            <Pressable accessibilityRole="button" onPress={onGoHome} style={styles.outlined}>
              <Text style={styles.outlinedText}>Go to Home</Text>
            </Pressable>
          </View>
        )}

        {STEPS.map((s) => {
          const v = readings[s.key];
          return (
            <View key={s.key} style={styles.card}>
              <View style={styles.stepHead}>
                <Text style={styles.stepTitle}>{s.title}</Text>
                {v !== null && <Text style={styles.volts}>{v.toFixed(1)} V</Text>}
              </View>
              <Text style={styles.muted}>{s.how}</Text>
              <Pressable
                accessibilityRole="button"
                disabled={!ready || busy !== null}
                onPress={() => read(s.key)}
                style={[styles.read, (!ready || busy !== null) && styles.off]}
              >
                <Text style={styles.readText}>{busy === s.key ? 'Reading…' : v === null ? 'Read battery' : 'Read again'}</Text>
              </Pressable>
            </View>
          );
        })}

        {note && <Text style={styles.warn}>{note}</Text>}

        {verdict && (
          <View style={[styles.verdict, { backgroundColor: urgency[LEVEL_URGENCY[verdict.level]].bg }]} accessibilityRole="summary">
            <Text style={[styles.verdictHead, { color: urgency[LEVEL_URGENCY[verdict.level]].fg }]}>{verdict.headline}</Text>
            {verdict.advice.map((line) => (
              <Text key={line} style={[styles.verdictBody, { color: urgency[LEVEL_URGENCY[verdict.level]].fg }]}>
                {line}
              </Text>
            ))}
          </View>
        )}

        <Text style={styles.foot}>{"The adapter reads the voltage at the car's plug. Readings are not saved."}</Text>
      </View>
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    scroll: { flexGrow: 1 },
    page: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 22, gap: 14 },
    overline: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1.4, color: c.muted },
    h1: { fontFamily: fonts.uiBold, fontSize: 30, letterSpacing: -1, color: c.text },
    muted: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21, color: c.muted },
    card: { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 18, padding: 16, gap: 10, ...t.shadow },
    stepHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    stepTitle: { fontFamily: fonts.uiBold, fontSize: 17, color: c.text },
    volts: { fontFamily: fonts.mono, fontSize: 17, color: c.text },
    read: { backgroundColor: c.ink, borderRadius: 11, minHeight: 46, alignItems: 'center', justifyContent: 'center' },
    readText: { fontFamily: fonts.uiBold, fontSize: 16, color: c.lime },
    off: { opacity: 0.4 },
    outlined: { borderColor: c.line, borderWidth: 1, borderRadius: 11, minHeight: 46, alignItems: 'center', justifyContent: 'center' },
    outlinedText: { fontFamily: fonts.uiBold, fontSize: 15, color: c.text },
    warn: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21, color: c.danger },
    verdict: { borderRadius: 16, padding: 16, gap: 6 },
    verdictHead: { fontFamily: fonts.uiBold, fontSize: 18, letterSpacing: -0.4 },
    verdictBody: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21 },
    foot: { fontFamily: fonts.ui, fontSize: 12, color: c.muted, textAlign: 'center' },
  } as const;
});
