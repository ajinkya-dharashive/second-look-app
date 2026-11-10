import { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import type { DtcEntry } from '../dtc/dtcDatabase';
import { MODULES_NOTE } from '../obd/modulesReport';
import type { ModuleProgress, ModulesResult } from '../obd/modulesScan';
import { buildModulesHtml } from '../export/modulesHtml';
import { ReportActions } from '../export/ReportActions';
import { buildModulesReport } from '../obd/modulesReport';
import { ModulesResultView } from './ModulesResultView';
import { fonts, makeStyles } from './theme';

export type ModulesOutcome = { result: ModulesResult } | { error: string };

interface Props {
  /** Name of the active vehicle, put on the copied text and the PDF. */
  vehicle: string | null;
  /** True when an adapter (or the simulator) is chosen on Home. */
  ready: boolean;
  /** `signal` is the Stop button (keep what was found); `leave` fires when the owner leaves the screen. */
  onRun: (onProgress: (p: ModuleProgress) => void, signal: AbortSignal, leave: AbortSignal) => Promise<ModulesOutcome>;
  /** Looks a code up in the app's own list. */
  lookup: (code: string) => DtcEntry;
  onGoHome: () => void;
}

/** Looks for the car's other control units and lists the faults each one has stored. Reads only. */
export function ModulesScreen({ ready, onRun, lookup, vehicle, onGoHome }: Props) {
  const styles = useStyles();
  const [progress, setProgress] = useState<ModuleProgress | null>(null);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<ModulesResult | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const stop = useRef<AbortController | null>(null);

  // Leaving the screen stops the scan and lets go of the adapter, so nothing else is blocked.
  const leave = useRef(new AbortController());
  useEffect(() => {
    // A fresh one per mount, so a remount (such as React's development double run) is not left stopped.
    const controller = new AbortController();
    leave.current = controller;
    return () => controller.abort();
  }, []);

  async function run() {
    stop.current = new AbortController();
    setRunning(true);
    setNote(null);
    setProgress({ probed: 0, total: 1, found: 0 });
    const outcome = await onRun((p) => !leave.current.signal.aborted && setProgress(p), stop.current.signal, leave.current.signal);
    if (leave.current.signal.aborted) return;
    setRunning(false);
    setProgress(null);
    if ('error' in outcome) setNote(outcome.error);
    else setResult(outcome.result);
  }

  const pct = progress ? Math.round((progress.probed / Math.max(1, progress.total)) * 100) : 0;

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={styles.page}>
        <Text style={styles.beta}>BETA</Text>
        <Text style={styles.h1}>Other car computers</Text>
        <Text style={styles.technical}>Other control units (UDS)</Text>
        {!ready && (
          <View style={styles.card}>
            <Text style={styles.muted}>Choose your adapter on Home first, then come back here.</Text>
            <Pressable accessibilityRole="button" onPress={onGoHome} style={styles.outlined}>
              <Text style={styles.outlinedText}>Go to Home</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.muted}>
            Run it with the engine running, or the battery on a charger. A weak battery makes car computers behave strangely. Keep the car parked. It takes one to two minutes.
          </Text>
          {!running ? (
            <Pressable accessibilityRole="button" disabled={!ready} onPress={run} style={[styles.primary, !ready && styles.off]}>
              <Text style={styles.primaryText}>{result ? 'Look again' : 'Look for car computers'}</Text>
            </Pressable>
          ) : (
            <View style={{ gap: 8 }} accessibilityLiveRegion="polite">
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${pct}%` }]} />
              </View>
              <Text style={styles.muted}>
                {progress && progress.probed === 0 ? 'Connecting…' : `Checked ${progress?.probed ?? 0} of ${progress?.total ?? 0} places. Found ${progress?.found ?? 0}.`}
              </Text>
              <Pressable accessibilityRole="button" onPress={() => stop.current?.abort()} style={styles.outlined}>
                <Text style={styles.outlinedText}>Stop</Text>
              </Pressable>
            </View>
          )}
        </View>
        <Text style={styles.muted}>
          A normal scan only talks to the engine and gearbox computers. This also looks for the car&apos;s other computers, such as brakes (ABS), airbags, steering and the dashboard, and lists the problems each one has saved. It only looks. Nothing is changed or erased.
        </Text>

        {note && <Text style={styles.warn}>{note}</Text>}

        {result && <ReportActions pdf={() => buildModulesHtml(result, vehicle)} text={() => buildModulesReport(result, vehicle)} />}
        {result ? <ModulesResultView key={result.timestamp} result={result} lookup={lookup} /> : <Text style={styles.foot}>{MODULES_NOTE}</Text>}
      </View>
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    scroll: { flexGrow: 1 },
    page: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 22, gap: 14 },
    beta: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1.4, color: c.muted },
    h1: { fontFamily: fonts.uiBold, fontSize: 30, letterSpacing: -1, color: c.text },
    muted: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21, color: c.muted },
    card: { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 18, padding: 16, gap: 8, ...t.shadow },
    primary: { backgroundColor: c.ink, borderRadius: 11, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
    primaryText: { fontFamily: fonts.uiBold, fontSize: 16, color: c.lime },
    outlined: { borderColor: c.line, borderWidth: 1, borderRadius: 11, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
    outlinedText: { fontFamily: fonts.uiBold, fontSize: 15, color: c.text },
    off: { opacity: 0.4 },
    track: { height: 8, borderRadius: 999, backgroundColor: c.raised, overflow: 'hidden' },
    fill: { height: 8, backgroundColor: c.lime },
    warn: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21, color: c.danger },
    technical: { fontFamily: fonts.ui, fontSize: 12, lineHeight: 16, color: c.muted },
    foot: { fontFamily: fonts.ui, fontSize: 12, lineHeight: 17, color: c.muted, textAlign: 'center' },
  } as const;
});
