import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { codeNote, codeTimeline } from '../obd/codeHistory';
import { bySeverity } from '../obd/health';
import { ScanResult } from '../obd/scanner';
import { readDtcs } from '../obd/udsDtc';
import { checkKey, type SavedCheck } from '../storage/checkStore';
import { scansFor } from '../storage/scanStore';
import { Vehicle, vehicleLabel } from '../storage/vehicleStore';
import type { LiveLogSession } from '../storage/liveLogStore';
import { Checkbox } from './Checkbox';
import { Dropdown } from './Dropdown';
import { Icon } from './icons';
import { SelectionBar } from './SelectionBar';
import { allSelected, pruneSelection, toggle, toggleAll, type Selection } from './selection';
import { fonts, makeStyles, useTheme } from './theme';

interface Props {
  history: ScanResult[];
  /** Saved Full checks and other-computers scans. */
  checks: SavedCheck[];
  /** Saved live-data recordings. */
  recordings: LiveLogSession[];
  /** Shares a recording as a CSV file. */
  onShareRecording: (s: LiveLogSession) => void;
  vehicles: Vehicle[];
  onOpen: (scan: ScanResult) => void;
  onOpenCheck: (check: SavedCheck) => void;
  /** Removes the chosen entries after a question. Scans and recordings are named by time, saved checks by `checkKey`. */
  onDeleteMany: (chosen: { scans: number[]; checks: string[]; recordings: number[] }) => void;
  onGoHome: () => void;
}

type Kind = 'scan' | 'full' | 'modules' | 'live';
const KINDS: { id: Kind; label: string }[] = [
  { id: 'scan', label: 'Scans' },
  { id: 'full', label: 'Full checks' },
  { id: 'modules', label: 'Other computers' },
  { id: 'live', label: 'Live recordings' },
];

const scanId = (timestamp: number) => `scan${timestamp}`;
const liveId = (startedAt: number) => `live${startedAt}`;

type Item = { at: number; scan: ScanResult | null; check: SavedCheck | null; rec: LiveLogSession | null };

export function HistoryScreen({ history, checks, recordings, onShareRecording, vehicles, onOpen, onOpenCheck, onDeleteMany, onGoHome }: Props) {
  const styles = useStyles();
  const { urgency } = useTheme();
  // Empty lists show everything; otherwise only the chosen vehicles and kinds.
  const [filterIds, setFilterIds] = useState<string[]>([]);
  const [kinds, setKinds] = useState<string[]>([]);
  // Picking entries to delete. Off until "Select" is tapped.
  const [choosing, setChoosing] = useState(false);
  const [picked, setPicked] = useState<Selection>(new Set<string>());
  const filtered = vehicles.filter((v) => filterIds.includes(v.id));
  const labels = filtered.map((v) => vehicleLabel(v));
  const shown = filtered.length
    ? [...new Map(filtered.flatMap((v) => scansFor(history, { id: v.id, label: vehicleLabel(v) })).map((s) => [s.timestamp, s])).values()]
    : history;
  // Codes are tracked per car, so only show them when the list is one car's scans.
  const tracks = filtered.length === 1 || (filtered.length === 0 && vehicles.length <= 1) ? codeTimeline(shown) : [];
  const shownChecks = filtered.length
    ? checks.filter((c) => filtered.some((v) => (c.vehicleId ? c.vehicleId === v.id : (c.vehicle ?? null) === vehicleLabel(v))))
    : checks;
  const shownRecordings = filtered.length ? recordings.filter((r) => labels.includes(r.vehicle ?? null)) : recordings;
  const wants = (k: Kind) => kinds.length === 0 || kinds.includes(k);
  const items: Item[] = [
    ...(wants('scan') ? shown.map((scan) => ({ at: scan.timestamp, scan, check: null, rec: null })) : []),
    ...shownChecks.filter((c) => wants(c.kind)).map((check) => ({ at: check.timestamp, scan: null, check, rec: null })),
    ...(wants('live') ? shownRecordings.map((rec) => ({ at: rec.startedAt, scan: null, check: null, rec })) : []),
  ].sort((a, b) => b.at - a.at);
  const idOf = (it: Item) => (it.scan ? scanId(it.scan.timestamp) : it.check ? checkKey(it.check) : liveId(it.rec!.startedAt));
  const ids = items.map(idOf);
  // What is ticked can only be what is shown, so changing a filter never deletes something out of sight.
  const chosen = pruneSelection(ids, picked);

  if (history.length === 0 && checks.length === 0 && recordings.length === 0) {
    return (
      <View style={styles.empty}>
        <View style={[styles.bigBubble, { backgroundColor: urgency.Informational.bg }]}>
          <Icon name="clock" size={30} color={urgency.Informational.accent} />
        </View>
        <Text style={styles.h2}>No scans yet</Text>
        <Text style={styles.muted}>Every scan and check you run is saved here.</Text>
        <Pressable style={styles.primary} onPress={onGoHome} accessibilityRole="button">
          <Text style={styles.primaryText}>Go to Home</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={styles.page}>
        <Text style={styles.overline}>SCAN HISTORY</Text>
        <View style={styles.titleRow}>
          <Text style={styles.h1}>History</Text>
          {items.length > 0 && !choosing && (
            <Pressable
              hitSlop={6}
              onPress={() => {
                setPicked(new Set<string>());
                setChoosing(true);
              }}
              accessibilityRole="button"
              style={styles.selectBtn}
            >
              <Text style={styles.selectText}>Select</Text>
            </Pressable>
          )}
        </View>
        <Text style={styles.muted}>
          {items.length} {items.length === 1 ? 'entry' : 'entries'} · tap one for details
        </Text>

        {choosing && (
          <SelectionBar
            count={chosen.size}
            total={ids.length}
            allSelected={allSelected(ids, chosen)}
            onCancel={() => setChoosing(false)}
            actionLabel="Delete"
            danger
            onAction={() => {
              const scans = items.filter((it) => it.scan && chosen.has(idOf(it))).map((it) => it.scan!.timestamp);
              const checkKeys = items.filter((it) => it.check && chosen.has(idOf(it))).map((it) => checkKey(it.check!));
              const recs = items.filter((it) => it.rec && chosen.has(idOf(it))).map((it) => it.rec!.startedAt);
              onDeleteMany({ scans, checks: checkKeys, recordings: recs });
              setChoosing(false);
              setPicked(new Set<string>());
            }}
          />
        )}

        {(checks.length > 0 || recordings.length > 0 || vehicles.length > 1) && (
          <View style={styles.filters}>
            {(checks.length > 0 || recordings.length > 0) && <Dropdown title="Type" allLabel="Everything" options={KINDS} value={kinds} onChange={setKinds} />}
            {vehicles.length > 1 && (
              <Dropdown
                title="Vehicle"
                allLabel="All vehicles"
                options={vehicles.map((v) => ({ id: v.id, label: vehicleLabel(v) ?? 'Unnamed' }))}
                value={filterIds}
                onChange={setFilterIds}
              />
            )}
          </View>
        )}

        {choosing && items.length > 0 && (
          <Pressable onPress={() => setPicked(toggleAll(ids, chosen))} accessibilityRole="button" style={styles.selectAll}>
            <Checkbox checked={allSelected(ids, chosen)} onToggle={() => setPicked(toggleAll(ids, chosen))} label={allSelected(ids, chosen) ? 'Deselect all' : 'Select all'} />
            <Text style={styles.selectAllText}>{allSelected(ids, chosen) ? 'Deselect all' : 'Select all'}</Text>
          </Pressable>
        )}

        {tracks.length > 0 && (
          <View style={styles.panel}>
            <Text style={styles.panelHead}>Code history</Text>
            {tracks.map((t) => (
              <View key={t.code} style={styles.track}>
                <View style={[styles.dot, { backgroundColor: urgency[t.urgency].accent, opacity: t.status === 'gone' ? 0.35 : 1 }]} />
                <View style={styles.rowMain}>
                  <Text style={[styles.rowTitle, t.status === 'gone' && styles.goneText]}>
                    {t.code} · {t.short_description}
                  </Text>
                  <Text style={styles.rowSub}>{codeNote(t)}</Text>
                </View>
              </View>
            ))}
          </View>
        )}

        <View style={styles.panel}>
          {items.length === 0 && <Text style={styles.muted}>Nothing here yet.</Text>}
          {items.map((it) =>
            it.scan ? (
              <Row
                key={`s${it.at}`}
                scan={it.scan}
                onPress={() => (choosing ? setPicked(toggle(chosen, idOf(it))) : onOpen(it.scan!))}
                selectable={choosing}
                selected={chosen.has(idOf(it))}
              />
            ) : it.check ? (
              <CheckRow
                key={`${it.check.kind}${it.at}`}
                check={it.check}
                onPress={() => (choosing ? setPicked(toggle(chosen, idOf(it))) : onOpenCheck(it.check!))}
                selectable={choosing}
                selected={chosen.has(idOf(it))}
              />
            ) : (
              it.rec && (
                <RecordingRow
                  key={`l${it.at}`}
                  rec={it.rec}
                  onPress={() => (choosing ? setPicked(toggle(chosen, idOf(it))) : onShareRecording(it.rec!))}
                  selectable={choosing}
                  selected={chosen.has(idOf(it))}
                />
              )
            ),
          )}
        </View>
      </View>
    </ScrollView>
  );
}

function CheckRow({ check, onPress, selectable, selected }: { check: SavedCheck; onPress: () => void; selectable: boolean; selected: boolean }) {
  const styles = useStyles();
  const { colors, urgency } = useTheme();
  const d = new Date(check.timestamp);
  let title: string;
  let bad: boolean;
  let pill: string;
  if (check.kind === 'full') {
    const n = check.result.stored.length + check.result.permanent.length;
    bad = n > 0 || !!check.result.status?.milOn;
    title = `Full check: ${n === 0 ? 'no problems' : `${n} ${n === 1 ? 'code' : 'codes'}`}`;
    pill = bad ? 'CHECK' : 'CLEAR';
  } else {
    const faults = check.result.modules.reduce((a, m) => a + readDtcs(m.read).length, 0);
    bad = faults > 0;
    title = check.result.scannable ? `Other computers: ${check.result.modules.length} found` : 'Other computers: not scanned';
    pill = faults > 0 ? `${faults} ${faults === 1 ? 'FAULT' : 'FAULTS'}` : 'CLEAR';
  }
  const u = bad ? urgency.Moderate : urgency.Low;
  return (
    <Pressable style={styles.row} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: selectable ? selected : undefined }}>
      {selectable && <Checkbox checked={selected} onToggle={onPress} label={selected ? 'Deselect' : 'Select'} />}
      <View style={[styles.bubble, { backgroundColor: u.bg }]}>
        <Icon name={bad ? 'warning' : 'check'} size={20} color={u.accent} />
      </View>
      <View style={styles.rowMain}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowSub} numberOfLines={1}>
          {d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })},{' '}
          {d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </Text>
        {!!check.vehicle && (
          <Text style={styles.rowSub} numberOfLines={1}>
            {check.vehicle}
          </Text>
        )}
      </View>
      <View style={[styles.pill, { backgroundColor: u.bg }]}>
        <Text style={[styles.pillText, { color: u.fg }]}>{pill}</Text>
      </View>
      {!selectable && <Icon name="chevron" size={16} color={colors.muted} />}
    </Pressable>
  );
}

function Row({ scan, onPress, selectable, selected }: { scan: ScanResult; onPress: () => void; selectable: boolean; selected: boolean }) {
  const styles = useStyles();
  const { colors, urgency } = useTheme();
  const n = scan.codes.length;
  const worst = n > 0 ? bySeverity(scan.codes)[0].urgency : null;
  const u = worst ? urgency[worst] : urgency.Low;
  const d = new Date(scan.timestamp);

  return (
    <Pressable style={styles.row} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: selectable ? selected : undefined }}>
      {selectable && <Checkbox checked={selected} onToggle={onPress} label={selected ? 'Deselect' : 'Select'} />}
      <View style={[styles.bubble, { backgroundColor: u.bg }]}>
        <Icon name={n === 0 ? 'check' : 'warning'} size={20} color={u.accent} />
      </View>
      <View style={styles.rowMain}>
        <Text style={styles.rowTitle}>{n === 0 ? 'No codes found' : `${n} ${n === 1 ? 'code' : 'codes'} found`}</Text>
        <Text style={styles.rowSub} numberOfLines={1}>
          {d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })},{' '}
          {d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </Text>
        {!!scan.vehicle && (
          <Text style={styles.rowSub} numberOfLines={1}>
            {scan.vehicle}
          </Text>
        )}
      </View>
      <View style={[styles.pill, { backgroundColor: u.bg }]}>
        <Text style={[styles.pillText, { color: u.fg }]}>{worst ? worst.toUpperCase() : 'CLEAR'}</Text>
      </View>
      {!selectable && <Icon name="chevron" size={16} color={colors.muted} />}
    </Pressable>
  );
}

function RecordingRow({ rec, onPress, selectable, selected }: { rec: LiveLogSession; onPress: () => void; selectable: boolean; selected: boolean }) {
  const styles = useStyles();
  const { colors, urgency } = useTheme();
  const d = new Date(rec.startedAt);
  const u = urgency.Informational;
  const last = rec.samples.length ? rec.samples[rec.samples.length - 1].t : 0;
  const secs = Math.round(last / 1000);
  return (
    <Pressable style={styles.row} onPress={onPress} accessibilityRole="button" accessibilityHint={selectable ? undefined : 'Shares the recording as a CSV file'} accessibilityState={{ selected: selectable ? selected : undefined }}>
      {selectable && <Checkbox checked={selected} onToggle={onPress} label={selected ? 'Deselect' : 'Select'} />}
      <View style={[styles.bubble, { backgroundColor: u.bg }]}>
        <Icon name="activity" size={20} color={u.accent} />
      </View>
      <View style={styles.rowMain}>
        <Text style={styles.rowTitle}>Live recording</Text>
        <Text style={styles.rowSub} numberOfLines={1}>
          {d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })},{' '}
          {d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {secs >= 60 ? `${Math.floor(secs / 60)} min ${secs % 60} s` : `${secs} s`}
        </Text>
        <Text style={styles.rowSub} numberOfLines={1}>
          {rec.columns.map((c) => c.label).join(', ')}
        </Text>
        {!!rec.vehicle && (
          <Text style={styles.rowSub} numberOfLines={1}>
            {rec.vehicle}
          </Text>
        )}
      </View>
      {!selectable && <Icon name="share" size={18} color={colors.muted} />}
    </Pressable>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    scroll: { flexGrow: 1 },
    page: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 22, gap: 10 },
    overline: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1.4, color: c.muted },
    h1: { fontFamily: fonts.uiBold, fontSize: 30, letterSpacing: -1, color: c.text },
    titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    selectBtn: { minHeight: 44, minWidth: 44, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
    selectText: { fontFamily: fonts.uiBold, fontSize: 14, color: c.text },
    h2: { fontFamily: fonts.uiBold, fontSize: 24, letterSpacing: -0.8, color: c.text },
    muted: { fontFamily: fonts.ui, fontSize: 14, color: c.muted },

    filters: { flexDirection: 'row', gap: 10, marginTop: 4 },
    selectAll: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44 },
    selectAllText: { fontFamily: fonts.uiBold, fontSize: 14, color: c.text },

    panel: { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 18, padding: 12, gap: 8, marginTop: 8, ...t.shadow },
    panelHead: { fontFamily: fonts.uiBold, fontSize: 15, color: c.text, paddingHorizontal: 4 },
    track: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.raised, borderRadius: 12, padding: 12 },
    dot: { width: 10, height: 10, borderRadius: 5 },
    goneText: { textDecorationLine: 'line-through', color: c.muted },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.raised, borderRadius: 12, padding: 12 },
    bubble: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    rowMain: { flex: 1, gap: 2 },
    rowTitle: { fontFamily: fonts.uiBold, fontSize: 15, color: c.text },
    rowSub: { fontFamily: fonts.ui, fontSize: 12, color: c.muted },
    pill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
    pillText: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.8 },

    empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
    bigBubble: { width: 64, height: 64, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
    primary: { backgroundColor: c.ink, borderRadius: 11, minHeight: 50, paddingHorizontal: 32, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
    primaryText: { fontFamily: fonts.uiBold, fontSize: 16, color: c.lime },
  };
});
