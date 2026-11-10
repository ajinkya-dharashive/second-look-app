import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Platform, ScrollView, Text, View } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';
import { ObdTransport } from '../ble/transport';
import { CHART_WINDOW_MS, Point, pushPoint } from '../live/liveBuffer';
import { LiveSimTransport } from '../live/liveSim';
import { shareLiveCsv } from '../live/liveShare';
import { streamLive } from '../live/liveStream';
import { gaugeFraction, liveWarning } from '../live/liveWarnings';
import { LivePid } from '../obd/fullCheck';
import { ScanError } from '../obd/scanError';
import { withAdapter } from '../obd/session';
import { LiveLogSession, loadLiveLogs, MAX_SAMPLES, saveLiveLogs, withSession, withoutSessions } from '../storage/liveLogStore';
import { DeleteButton, ShareButton } from './IconButton';
import { Pressable } from './Pressable';
import { fonts, makeStyles, useTheme } from './theme';
import { useReduceMotion } from './useReduceMotion';

const MAX_PICKS = 6;
const DEFAULT_PICKS = [0x0c, 0x0d, 0x05, 0x11];

interface Props {
  /** True when an adapter (or the simulator) is chosen on Home. */
  ready: boolean;
  /** True when Home is set to the built-in simulator: a moving pretend car is used. */
  simulated: boolean;
  makeTransport: () => ObdTransport;
  vehicle: string | null;
  onGoHome: () => void;
}

type Phase = 'idle' | 'connecting' | 'ready' | 'lost' | 'error';

interface Track {
  points: Point[];
  value: number | null;
}

const ERRORS: Record<string, string> = {
  connect: "Device not found. Make sure it's plugged in and powered.",
  init: "The adapter didn't respond. Unplug it, plug it back in, and try again.",
  permission: 'Bluetooth permission is needed to find your adapter. Allow it in Settings, then try again.',
  bluetooth: 'Bluetooth is turned off or not allowed for this app. Turn it on in Settings, then try again.',
  busy: 'Another check is still using the adapter. Wait for it to finish, then try again.',
  refused: 'The car did not accept the request. Turn the ignition on, then try again.',
};

const EMPTY: Point[] = [];

function format(v: number | null): string {
  if (v === null) return '--';
  return Math.abs(v) >= 100 ? String(Math.round(v)) : String(Math.round(v * 10) / 10);
}

const CHART_W = 300;
const CHART_H = 56;

/** The last minute of one reading as a line. Redrawn only when its own points change. */
const Chart = memo(function Chart({ points, color }: { points: Point[]; color: string }) {
  if (points.length < 2) return <View style={{ height: CHART_H }} />;
  const last = points[points.length - 1].t;
  let lo = Infinity;
  let hi = -Infinity;
  for (const p of points) {
    if (p.v < lo) lo = p.v;
    if (p.v > hi) hi = p.v;
  }
  const span = hi - lo || 1;
  const pts = points.map((p) => `${(CHART_W - ((last - p.t) / CHART_WINDOW_MS) * CHART_W).toFixed(1)},${(CHART_H - 4 - ((p.v - lo) / span) * (CHART_H - 8)).toFixed(1)}`).join(' ');
  return (
    <Svg width="100%" height={CHART_H} viewBox={`0 0 ${CHART_W} ${CHART_H}`} preserveAspectRatio="none">
      <Polyline points={pts} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
    </Svg>
  );
});

interface GaugeProps {
  def: LivePid;
  track: Track | undefined;
}

/** One reading: a big number, a bar, a warning in plain words when something looks wrong, and the minute chart. */
const Gauge = memo(
  function Gauge({ def, track }: GaugeProps) {
    const styles = useStyles();
    const { colors } = useTheme();
    const value = track?.value ?? null;
    const frac = gaugeFraction(def.pid, value);
    const warning = liveWarning(def.pid, value);
    return (
      <View style={styles.card} accessible accessibilityLabel={`${def.label}: ${format(value)} ${def.unit}`}>
        <Text style={styles.cardLabel}>{def.label}</Text>
        <Text style={styles.cardStd}>{def.standard}</Text>
        <Text style={styles.value}>
          {format(value)}
          <Text style={styles.unit}> {def.unit}</Text>
        </Text>
        {frac !== null && (
          <View style={styles.barTrack}>
            <View style={[styles.barFill, { width: `${Math.round(frac * 100)}%`, backgroundColor: warning ? colors.danger : colors.blue }]} />
          </View>
        )}
        {warning && <Text style={styles.warn}>{warning}</Text>}
        <Chart points={track?.points ?? EMPTY} color={warning ? colors.danger : colors.blue} />
      </View>
    );
  },
  (a, b) => a.def === b.def && a.track?.points === b.track?.points && a.track?.value === b.track?.value,
);

/** Watches readings from the car as they change: pick up to six, see them as numbers and a chart, and record a session as a CSV file. */
export function LiveScreen({ ready, simulated, makeTransport, vehicle, onGoHome }: Props) {
  const styles = useStyles();
  const reduceMotion = useReduceMotion();
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [supported, setSupported] = useState<LivePid[]>([]);
  const [picked, setPicked] = useState<readonly LivePid[]>([]);
  const [running, setRunning] = useState(false);
  const [recording, setRecording] = useState(false);
  const [rate, setRate] = useState(0);
  const [tracks, setTracks] = useState<Record<number, Track>>({});
  const [saved, setSaved] = useState<LiveLogSession[]>([]);
  const [note, setNote] = useState<string | null>(null);

  // Everything that changes many times a second lives in refs; the screen redraws on a timer, not on each reading.
  const data = useRef<Record<number, Track>>({});
  const pickedRef = useRef<readonly LivePid[]>([]);
  const runningRef = useRef(false);
  const abort = useRef<AbortController | null>(null);
  const rec = useRef<{ session: LiveLogSession; latest: (number | null)[] } | null>(null);
  const savedRef = useRef<LiveLogSession[]>([]);
  const rateRef = useRef(0);
  const alive = useRef(true);
  const how = useRef({ simulated, makeTransport, vehicle });
  useEffect(() => {
    how.current = { simulated, makeTransport, vehicle };
  });

  useEffect(() => {
    alive.current = true;
    loadLiveLogs().then((l) => {
      if (alive.current) {
        savedRef.current = l;
        setSaved(l);
      }
    });
    return () => {
      alive.current = false;
    };
  }, []);

  const finishRecording = useCallback(() => {
    const r = rec.current;
    rec.current = null;
    setRecording(false);
    if (!r || r.session.samples.length === 0) return;
    const next = withSession(savedRef.current, r.session);
    savedRef.current = next;
    setSaved(next);
    saveLiveLogs(next).catch(() => setNote("Couldn't keep this recording on the phone."));
  }, []);

  const connect = useCallback(() => {
    const ctl = new AbortController();
    abort.current = ctl;
    setPhase('connecting');
    setError(null);
    data.current = {};
    const t = how.current.simulated ? new LiveSimTransport() : how.current.makeTransport();
    withAdapter(() =>
      streamLive(
        t,
        {
          onSupported: (list) => {
            if (!alive.current || ctl.signal.aborted) return;
            setSupported(list);
            const first = list.filter((p) => DEFAULT_PICKS.includes(p.pid)).slice(0, MAX_PICKS);
            const start = first.length ? first : list.slice(0, 3);
            pickedRef.current = start;
            setPicked(start);
            setPhase('ready');
          },
          onSample: (pid, value, at) => {
            const cur = data.current[pid];
            data.current[pid] = { value, points: value === null ? (cur?.points ?? EMPTY) : pushPoint(cur?.points ?? EMPTY, { t: at, v: value }) };
            const r = rec.current;
            if (r) {
              const i = r.session.columns.findIndex((c) => c.pid === pid);
              if (i >= 0) {
                r.latest[i] = value;
                r.session.samples.push({ t: Date.now() - r.session.startedAt, values: r.latest.slice() });
                if (r.session.samples.length > MAX_SAMPLES + 200) r.session.samples.splice(0, r.session.samples.length - MAX_SAMPLES);
              }
            }
          },
          onRate: (n) => {
            rateRef.current = n;
          },
          selection: () => pickedRef.current,
          running: () => runningRef.current,
        },
        ctl.signal,
      ),
    )
      .then((end) => {
        if (!alive.current || ctl.signal.aborted) return;
        if (end === 'lost') {
          setPhase('lost');
          runningRef.current = false;
          setRunning(false);
          finishRecording();
        }
      })
      .catch((e) => {
        if (!alive.current || ctl.signal.aborted) return;
        setError(e instanceof ScanError ? (ERRORS[e.kind] ?? 'Something went wrong. Try again.') : 'Something went wrong. Try again.');
        setPhase('error');
        runningRef.current = false;
        setRunning(false);
      });
  }, [finishRecording]);

  // Connect when the screen opens; let go of the adapter when it closes.
  useEffect(() => {
    if (!ready) return;
    const id = setTimeout(connect, 0);
    return () => {
      clearTimeout(id);
      abort.current?.abort();
      runningRef.current = false;
    };
  }, [ready, connect]);

  // Redraw a few times a second while running.
  useEffect(() => {
    if (!running) return;
    const id = setInterval(
      () => {
        setTracks({ ...data.current });
        setRate(rateRef.current);
      },
      reduceMotion ? 500 : 250,
    );
    return () => clearInterval(id);
  }, [running, reduceMotion]);

  function toggleRun() {
    const next = !runningRef.current;
    runningRef.current = next;
    setRunning(next);
    if (!next) {
      setTracks({ ...data.current });
      finishRecording();
    }
  }

  function toggleRecord() {
    if (recording) {
      finishRecording();
      return;
    }
    if (picked.length === 0) return;
    rec.current = {
      session: { startedAt: Date.now(), vehicle: how.current.vehicle, columns: picked.map((p) => ({ pid: p.pid, label: p.label, unit: p.unit })), samples: [] },
      latest: picked.map(() => null),
    };
    setRecording(true);
    setNote(null);
    if (!runningRef.current) toggleRun();
  }

  function togglePick(p: LivePid) {
    if (recording) return;
    const has = pickedRef.current.some((x) => x.pid === p.pid);
    const next = has ? pickedRef.current.filter((x) => x.pid !== p.pid) : pickedRef.current.length < MAX_PICKS ? [...pickedRef.current, p] : pickedRef.current;
    pickedRef.current = next;
    setPicked(next);
  }

  async function share(s: LiveLogSession) {
    const r = await shareLiveCsv(s);
    setNote(r === 'failed' ? "Couldn't share the file. Try again." : r === 'copied' ? 'Copied to the clipboard.' : null);
  }

  function removeSaved(s: LiveLogSession) {
    const go = () => {
      const next = withoutSessions(savedRef.current, [s.startedAt]);
      savedRef.current = next;
      setSaved(next);
      saveLiveLogs(next).catch(() => setNote("Couldn't remove this recording."));
    };
    if (Platform.OS === 'web') {
      if (window.confirm('Delete this recording? It cannot be brought back.')) go();
      return;
    }
    Alert.alert('Delete this recording?', 'It cannot be brought back.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: go },
    ]);
  }

  if (!ready) {
    return (
      <View style={styles.page}>
        <Text style={styles.h1}>Live data</Text>
        <View style={styles.panel}>
          <Text style={styles.muted}>Choose your adapter on Home first, then come back here.</Text>
          <Pressable accessibilityRole="button" onPress={onGoHome} style={styles.outlined}>
            <Text style={styles.outlinedText}>Go to Home</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const connected = phase === 'ready';
  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={styles.page}>
        <Text style={styles.h1}>Live data</Text>
        <Text style={styles.muted}>Watch what your car is reporting as it happens. Pick up to {MAX_PICKS} readings. Start the engine for real numbers.</Text>

        {phase === 'connecting' && <Text style={styles.muted}>Connecting to the car…</Text>}
        {(phase === 'lost' || phase === 'error') && (
          <View style={styles.panel}>
            <Text style={styles.warnText}>{phase === 'lost' ? 'Connection lost. Check the adapter and try again.' : error}</Text>
            <Pressable accessibilityRole="button" onPress={connect} style={styles.outlined}>
              <Text style={styles.outlinedText}>Try again</Text>
            </Pressable>
          </View>
        )}

        {connected && supported.length === 0 && <Text style={styles.muted}>This car did not offer any live readings.</Text>}

        {connected && supported.length > 0 && (
          <>
            <View style={styles.chips}>
              {supported.map((p) => {
                const on = picked.some((x) => x.pid === p.pid);
                return (
                  <Pressable
                    key={p.pid}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on, disabled: recording }}
                    onPress={() => togglePick(p)}
                    style={[styles.chip, on && styles.chipOn]}
                  >
                    <Text style={[styles.chipText, on && styles.chipTextOn]}>{p.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.row}>
              <Pressable accessibilityRole="button" onPress={toggleRun} disabled={picked.length === 0} style={[styles.primary, picked.length === 0 && styles.busy]}>
                <Text style={styles.primaryText}>{running ? 'Stop' : 'Start'}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: recording }}
                onPress={toggleRecord}
                disabled={picked.length === 0}
                style={[styles.outlined, styles.grow, recording && styles.recOn]}
              >
                <Text style={styles.outlinedText}>{recording ? 'Recording… tap to save' : 'Record'}</Text>
              </Pressable>
            </View>
            {running && <Text style={styles.rate}>{rate > 0 ? `${rate.toFixed(1)} readings a second` : 'Measuring speed…'}</Text>}
            {recording && <Text style={styles.muted}>The latest {MAX_SAMPLES.toLocaleString()} readings are kept.</Text>}

            {picked.map((p) => (
              <Gauge key={p.pid} def={p} track={tracks[p.pid]} />
            ))}
          </>
        )}

        {note && <Text style={styles.muted}>{note}</Text>}

        {saved.length > 0 && (
          <View style={styles.panel}>
            <Text style={styles.h2}>Recent recordings</Text>
            {saved.map((s) => (
              <View key={s.startedAt} style={styles.savedRow}>
                <View style={styles.grow}>
                  <Text style={styles.savedTitle}>{new Date(s.startedAt).toLocaleString()}</Text>
                  <Text style={styles.muted}>
                    {s.columns.map((c) => c.label).join(', ')} · {s.samples.length} readings
                  </Text>
                </View>
                <ShareButton label="Share recording as CSV" onPress={() => share(s)} />
                <DeleteButton label="Delete this recording" onPress={() => removeSaved(s)} />
              </View>
            ))}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  scroll: { paddingBottom: 40 },
  page: { padding: 22, gap: 14 },
  h1: { fontFamily: fonts.uiBold, fontSize: 28, color: t.colors.text },
  h2: { fontFamily: fonts.uiBold, fontSize: 18, color: t.colors.text },
  muted: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: t.colors.muted },
  panel: { backgroundColor: t.colors.surface, borderRadius: 16, borderWidth: 1, borderColor: t.colors.line, padding: 16, gap: 12 },
  warnText: { fontFamily: fonts.uiBold, fontSize: 15, color: t.colors.danger },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: t.colors.line, backgroundColor: t.colors.surface, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 8 },
  chipOn: { backgroundColor: t.colors.ink, borderColor: t.colors.ink },
  chipText: { fontFamily: fonts.ui, fontSize: 13, color: t.colors.text },
  chipTextOn: { color: t.colors.onInk },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  grow: { flex: 1 },
  primary: { backgroundColor: t.colors.lime, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 28, alignItems: 'center' },
  busy: { backgroundColor: t.colors.limeBusy },
  primaryText: { fontFamily: fonts.uiBold, fontSize: 16, color: t.colors.onLime },
  outlined: { borderWidth: 1, borderColor: t.colors.line, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 16, alignItems: 'center' },
  outlinedText: { fontFamily: fonts.uiBold, fontSize: 14, color: t.colors.text },
  recOn: { borderColor: t.colors.danger },
  rate: { fontFamily: fonts.mono, fontSize: 12, color: t.colors.muted },
  card: { backgroundColor: t.colors.surface, borderRadius: 16, borderWidth: 1, borderColor: t.colors.line, padding: 16, gap: 6 },
  cardLabel: { fontFamily: fonts.uiBold, fontSize: 15, color: t.colors.text },
  cardStd: { fontFamily: fonts.ui, fontSize: 12, color: t.colors.muted },
  value: { fontFamily: fonts.mono, fontSize: 44, lineHeight: 52, color: t.colors.text },
  unit: { fontFamily: fonts.ui, fontSize: 16, color: t.colors.muted },
  barTrack: { height: 8, borderRadius: 4, backgroundColor: t.colors.raised, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4 },
  warn: { fontFamily: fonts.uiBold, fontSize: 14, lineHeight: 20, color: t.colors.danger },
  savedRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  savedTitle: { fontFamily: fonts.uiBold, fontSize: 14, color: t.colors.text },
}) as const);
