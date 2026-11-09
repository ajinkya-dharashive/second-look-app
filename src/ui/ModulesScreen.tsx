import { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import type { DtcEntry } from '../dtc/dtcDatabase';
import { MODULES_NOTE, moduleName, moduleStandardName, moduleSummary } from '../obd/modulesReport';
import type { ModuleProgress, ModulesResult } from '../obd/modulesScan';
import { describeStatus, describeStatusStandard, isActiveFault } from '../obd/udsDtc';
import { TermLabel } from './TermLabel';
import { fonts, makeStyles, useTheme } from './theme';

export type ModulesOutcome = { result: ModulesResult } | { error: string };

interface Props {
  /** True when an adapter (or the simulator) is chosen on Home. */
  ready: boolean;
  /** `signal` is the Stop button (keep what was found); `leave` fires when the owner leaves the screen. */
  onRun: (onProgress: (p: ModuleProgress) => void, signal: AbortSignal, leave: AbortSignal) => Promise<ModulesOutcome>;
  onShare: (r: ModulesResult) => void;
  /** Looks a code up in the app's own list. */
  lookup: (code: string) => DtcEntry;
  onGoHome: () => void;
}

/** Looks for the car's other control units and lists the faults each one has stored. Reads only. */
export function ModulesScreen({ ready, onRun, onShare, lookup, onGoHome }: Props) {
  const styles = useStyles();
  const { urgency } = useTheme();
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
        <Text style={styles.muted}>
          A normal scan only talks to the engine and gearbox computers. This also looks for the car&apos;s other computers, such as brakes (ABS), airbags, steering and the dashboard, and lists the problems each one has saved. It only looks. Nothing is changed or erased.
        </Text>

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
        {note && <Text style={styles.warn}>{note}</Text>}

        {result && !result.scannable && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Not scanned</Text>
            <Text style={styles.body}>
              This car&apos;s other computers talk in an older way that this scan cannot use. Older cars often use a slower single wire for them, which a plug-in Bluetooth scanner usually cannot reach.
            </Text>
          </View>
        )}

        {result?.scannable && (
          <>
            <Text style={styles.muted}>
              {result.modules.length} car computer{result.modules.length === 1 ? '' : 's'} answered{result.cancelled ? ' before you stopped it' : ''}. Connection type: {result.protocol ?? 'not known'}.
            </Text>
            {result.modules.map((m) => (
              <View key={m.requestId} style={styles.card}>
                <TermLabel plain={moduleName(m.requestId)} standard={moduleStandardName(m.requestId)} bold />
                <Text style={styles.muted}>
                  Address {m.responseId}
                </Text>
                <Text style={styles.body}>{moduleSummary(m)}</Text>
                {m.read.kind === 'faults' &&
                  m.read.dtcs.map((d) => {
                    const entry = lookup(d.sae);
                    const active = isActiveFault(d.status);
                    return (
                      <View key={d.raw + d.status} style={styles.fault}>
                        <View style={styles.faultHead}>
                          <Text style={styles.code}>{d.raw}</Text>
                          <Text style={[styles.pill, { color: active ? urgency.Critical.fg : urgency.Informational.fg }]}>{active ? 'HAPPENING NOW' : 'SAVED'}</Text>
                        </View>
                        <Text style={styles.body}>
                          {entry.source === 'unknown' ? `Code ${d.sae}. We do not have a description for it. Look up ${d.raw} for your car’s make.` : `${d.sae}: ${entry.short_description}`}
                        </Text>
                        <Text style={styles.muted}>{describeStatus(d.status).join(', ') || 'no extra notes'}</Text>
                        {describeStatusStandard(d.status).length > 0 && <Text style={styles.technical}>{describeStatusStandard(d.status).join(', ')}</Text>}
                      </View>
                    );
                  })}
              </View>
            ))}
            {result.modules.length <= 1 && (
              <Text style={styles.muted}>
                Only the engine computer answered. That is common: many cars hide their other computers from a plug-in scanner.
              </Text>
            )}
            <Pressable accessibilityRole="button" onPress={() => onShare(result)} style={styles.outlined}>
              <Text style={styles.outlinedText}>Share report</Text>
            </Pressable>
          </>
        )}
        <Text style={styles.foot}>{MODULES_NOTE}</Text>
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
    body: { fontFamily: fonts.ui, fontSize: 15, lineHeight: 22, color: c.text },
    card: { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 18, padding: 16, gap: 8, ...t.shadow },
    cardTitle: { fontFamily: fonts.uiBold, fontSize: 17, color: c.text },
    primary: { backgroundColor: c.ink, borderRadius: 11, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
    primaryText: { fontFamily: fonts.uiBold, fontSize: 16, color: c.lime },
    outlined: { borderColor: c.line, borderWidth: 1, borderRadius: 11, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
    outlinedText: { fontFamily: fonts.uiBold, fontSize: 15, color: c.text },
    off: { opacity: 0.4 },
    track: { height: 8, borderRadius: 999, backgroundColor: c.raised, overflow: 'hidden' },
    fill: { height: 8, backgroundColor: c.lime },
    warn: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21, color: c.danger },
    fault: { backgroundColor: c.raised, borderRadius: 12, padding: 12, gap: 4 },
    faultHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    code: { fontFamily: fonts.mono, fontSize: 14, letterSpacing: 1, color: c.text },
    pill: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.8 },
    technical: { fontFamily: fonts.ui, fontSize: 12, lineHeight: 16, color: c.muted },
    foot: { fontFamily: fonts.ui, fontSize: 12, lineHeight: 17, color: c.muted, textAlign: 'center' },
  } as const;
});
