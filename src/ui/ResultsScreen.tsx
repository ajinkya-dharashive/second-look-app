import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { CodeTrack, recurringNote } from '../obd/codeHistory';
import { ScanResult } from '../obd/scanner';
import { DtcRow } from './DtcRow';
import { selectAll, toggle, toggleAll, allSelected, type Selection } from './selection';
import { FreezeFrameCard, PendingPanel } from './ExtraReadings';
import { SelectionBar } from './SelectionBar';
import { VerdictCard } from './VerdictCard';
import { fonts, makeStyles, useTheme } from './theme';

interface Props {
  result: ScanResult | null;
  error: string | null;
  onScanAgain: () => void;
  /**
   * Omitted for older runs: clearing codes acts on the car, so it's only offered for the latest scan. Gets the codes
   * the owner ticked; the car still clears all of them at once, and the question says so.
   */
  onClear?: (selected: string[]) => void;
  /** Removes this scan from History, after a question. Omitted for the sample scan. */
  onDelete?: () => void;
  /** Shown on the error page, so a failed scan can be sent along with its log. */
  onShareReport?: () => void;
  /** Opens the offline assistant with this scan's codes and readings as context. */
  onAskAi?: () => void;
  /** How each code has behaved across this car's scans, so repeats can be pointed out. */
  tracks?: CodeTrack[];
  /** The sample demo scan: made-up codes, shown with a banner and never saved. */
  demo?: boolean;
}

export function ResultsScreen({ result, error, onScanAgain, onClear, onDelete, onShareReport, onAskAi, tracks = [], demo = false }: Props) {
  const styles = useStyles();
  const { urgency: urgencyStyle } = useTheme();
  // Choosing which codes to clear. Off until "Clear codes" is tapped; then every code starts ticked.
  const [choosing, setChoosing] = useState(false);
  const [picked, setPicked] = useState<Selection>(new Set<string>());
  const codeIds = (result?.codes ?? []).map((c) => c.code);
  if (error) {
    return (
      <Page center>
        <View style={[styles.bigBubble, { backgroundColor: urgencyStyle.Critical.bg }]}>
          <Text style={[styles.bigBubbleText, { color: urgencyStyle.Critical.accent }]}>!</Text>
        </View>
        <Text style={styles.h2}>Couldn&apos;t read the vehicle</Text>
        <Text style={[styles.muted, styles.centerText]}>{error}</Text>
        <Pressable style={styles.outlined} onPress={onScanAgain} accessibilityRole="button">
          <Text style={styles.outlinedText}>Try again</Text>
        </Pressable>
        {onShareReport && (
          <Pressable style={styles.outlined} onPress={onShareReport} accessibilityRole="button">
            <Text style={styles.outlinedText}>Share report</Text>
          </Pressable>
        )}
      </Page>
    );
  }
  if (!result) {
    return (
      <Page center>
        <View style={[styles.bigBubble, { backgroundColor: urgencyStyle.Informational.bg }]}>
          <Text style={[styles.bigBubbleText, { color: urgencyStyle.Informational.accent }]}>⌖</Text>
        </View>
        <Text style={styles.h2}>No scan yet</Text>
        <Text style={[styles.muted, styles.centerText]}>Run a vehicle scan to see fault codes here.</Text>
        <Pressable style={styles.primary} onPress={onScanAgain} accessibilityRole="button">
          <Text style={styles.primaryText}>Go to scan</Text>
        </Pressable>
      </Page>
    );
  }

  if (result.codes.length === 0) {
    return (
      <Page center>
        {demo && <DemoBanner />}
        <View style={[styles.bigBubble, { backgroundColor: urgencyStyle.Low.bg }]}>
          <Text style={[styles.bigBubbleText, { color: urgencyStyle.Low.accent }]}>✓</Text>
        </View>
        <Text style={styles.h2}>No codes found</Text>
        <Text style={[styles.muted, styles.centerText]}>{when(result.timestamp)}</Text>
        <VerdictCard codes={result.codes} />
        <PendingPanel entries={result.pending ?? []} />
        <LiveTiles result={result} />
        <Pressable style={styles.primary} onPress={onScanAgain} accessibilityRole="button">
          <Text style={styles.primaryText}>Scan again</Text>
        </Pressable>
        {onAskAi && (
          <Pressable style={styles.outlined} onPress={onAskAi} accessibilityRole="button">
            <Text style={styles.outlinedText}>Ask AI about this scan</Text>
          </Pressable>
        )}
        {onDelete && (
          <Pressable style={[styles.outlined, { borderColor: urgencyStyle.Critical.accent }]} onPress={onDelete} accessibilityRole="button">
            <Text style={[styles.outlinedText, { color: urgencyStyle.Critical.fg }]}>Delete this scan</Text>
          </Pressable>
        )}
      </Page>
    );
  }

  return (
    <Page>
      {demo && <DemoBanner />}
      <View style={styles.header}>
        <View>
          <Text style={styles.overline}>DIAGNOSTICS</Text>
          <Text style={styles.h2}>Needs attention</Text>
        </View>
        <View style={styles.count}>
          <Text style={styles.countText}>{result.codes.length} ACTIVE</Text>
        </View>
      </View>
      <Text style={styles.muted}>{when(result.timestamp)}</Text>

      <VerdictCard codes={result.codes} />
      <LiveTiles result={result} />

      <View style={styles.panel}>
        {result.codes.map((c) => (
          <DtcRow
            key={c.code}
            entry={c}
            note={recurringNote(tracks, c.code)}
            selectable={choosing}
            selected={picked.has(c.code)}
            onToggle={() => setPicked((p) => toggle(p, c.code))}
          />
        ))}
      </View>
      <FreezeFrameCard freeze={result.freeze} />
      <PendingPanel entries={result.pending ?? []} />

      <Pressable style={styles.primary} onPress={onScanAgain} accessibilityRole="button">
        <Text style={styles.primaryText}>Scan again</Text>
      </Pressable>
      {onAskAi && (
        <Pressable style={styles.outlined} onPress={onAskAi} accessibilityRole="button">
          <Text style={styles.outlinedText}>Ask AI about this scan</Text>
        </Pressable>
      )}
      {onClear && !choosing && (
        <Pressable
          style={styles.outlined}
          onPress={() => {
            setPicked(selectAll(codeIds));
            setChoosing(true);
          }}
          accessibilityRole="button"
        >
          <Text style={styles.outlinedText}>Clear codes</Text>
        </Pressable>
      )}
      {onClear && choosing && (
        <SelectionBar
          count={picked.size}
          total={codeIds.length}
          allSelected={allSelected(codeIds, picked)}
          onToggleAll={() => setPicked((p) => toggleAll(codeIds, p))}
          onCancel={() => setChoosing(false)}
          actionLabel="Clear codes"
          onAction={() => {
            const chosen = codeIds.filter((id) => picked.has(id));
            setChoosing(false);
            onClear(chosen);
          }}
        />
      )}
      {onDelete && !choosing && (
        <Pressable style={[styles.outlined, { borderColor: urgencyStyle.Critical.accent }]} onPress={onDelete} accessibilityRole="button">
          <Text style={[styles.outlinedText, { color: urgencyStyle.Critical.fg }]}>Delete this scan</Text>
        </Pressable>
      )}
    </Page>
  );
}

/** Marks the sample scan so nobody mistakes its made-up codes for their own car. */
function DemoBanner() {
  const styles = useStyles();
  const { urgency } = useTheme();
  return (
    <View style={[styles.demoBanner, { backgroundColor: urgency.Informational.bg }]} accessibilityRole="summary">
      <Text style={[styles.demoText, { color: urgency.Informational.fg }]}>DEMO · Sample codes, not your car. Nothing is saved.</Text>
    </View>
  );
}

function Page({ children, center }: { children: React.ReactNode; center?: boolean }) {
  const styles = useStyles();
  return (
    <ScrollView contentContainerStyle={[styles.scroll, center && styles.scrollCenter]}>
      <View style={[styles.page, center && styles.pageCenter]}>{children}</View>
    </ScrollView>
  );
}

function LiveTiles({ result }: { result: ScanResult }) {
  const styles = useStyles();
  const { rpm, coolantC, speedKmh } = result.live;
  const tiles = [
    { label: 'ENGINE SPEED', value: rpm === null ? '—' : `${rpm}`, unit: 'RPM', bg: 'rgba(255,158,88,0.16)', fg: '#d56b20' },
    { label: 'ENGINE TEMP', value: coolantC === null ? '—' : `${coolantC}`, unit: '°C', bg: 'rgba(92,158,255,0.14)', fg: '#367bdc' },
    { label: 'SPEED', value: speedKmh === null ? '—' : `${speedKmh}`, unit: 'km/h', bg: 'rgba(191,231,34,0.18)', fg: '#789500' },
  ];
  return (
    <View style={styles.tiles}>
      {tiles.map((t) => (
        <View key={t.label} style={styles.tile}>
          <View style={[styles.tileDot, { backgroundColor: t.bg }]}>
            <View style={[styles.tileDotInner, { backgroundColor: t.fg }]} />
          </View>
          <Text style={styles.tileLabel}>{t.label}</Text>
          <Text style={styles.tileValue}>
            {t.value} <Text style={styles.tileUnit}>{t.unit}</Text>
          </Text>
        </View>
      ))}
    </View>
  );
}

const when = (ts: number) => `Scanned ${new Date(ts).toLocaleString()}`;

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    scroll: { flexGrow: 1 },
    scrollCenter: { justifyContent: 'center' },
    page: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 22, gap: 14 },
    pageCenter: { alignItems: 'center' },
    centerText: { textAlign: 'center' },

    overline: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1.4, color: c.muted, marginBottom: 6 },
    h2: { fontFamily: fonts.uiBold, fontSize: 24, letterSpacing: -0.8, color: c.text },
    muted: { fontFamily: fonts.ui, fontSize: 14, color: c.muted },

    demoBanner: { alignSelf: 'stretch', borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14 },
    demoText: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.6, textAlign: 'center' },
    header: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
    count: { backgroundColor: t.urgency.Critical.bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
    countText: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.8, color: t.urgency.Critical.fg },

    tiles: { flexDirection: 'row', gap: 10, alignSelf: 'stretch' },
    tile: { flex: 1, backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 16, padding: 12, gap: 3, ...t.shadow },
    tileDot: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
    tileDotInner: { width: 8, height: 8, borderRadius: 4 },
    tileLabel: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1, color: c.muted },
    tileValue: { fontFamily: fonts.uiBold, fontSize: 18, letterSpacing: -0.6, color: c.text },
    tileUnit: { fontFamily: fonts.ui, fontSize: 12, color: c.muted, letterSpacing: 0 },

    panel: { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 18, padding: 12, gap: 8, ...t.shadow },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.raised, borderRadius: 12, padding: 12 },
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

    bigBubble: { width: 64, height: 64, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
    bigBubbleText: { fontFamily: fonts.uiBold, fontSize: 30 },

    primary: { backgroundColor: c.ink, borderRadius: 11, minHeight: 50, alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch' },
    primaryText: { fontFamily: fonts.uiBold, fontSize: 16, color: c.lime },
    outlined: { borderColor: c.line, borderWidth: 1, borderRadius: 11, minHeight: 48, alignItems: 'center', justifyContent: 'center', alignSelf: 'stretch' },
    outlinedText: { fontFamily: fonts.uiBold, fontSize: 15, color: c.text },
  };
});
