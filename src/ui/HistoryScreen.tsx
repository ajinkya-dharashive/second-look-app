import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { codeNote, codeTimeline } from '../obd/codeHistory';
import { bySeverity } from '../obd/health';
import { ScanResult } from '../obd/scanner';
import { scansFor } from '../storage/scanStore';
import { Vehicle, vehicleLabel } from '../storage/vehicleStore';
import { Icon } from './icons';
import { fonts, makeStyles, useTheme } from './theme';

interface Props {
  history: ScanResult[];
  vehicles: Vehicle[];
  onOpen: (scan: ScanResult) => void;
  onGoHome: () => void;
}

export function HistoryScreen({ history, vehicles, onOpen, onGoHome }: Props) {
  const styles = useStyles();
  const { urgency } = useTheme();
  // null shows every scan; otherwise only the chosen vehicle's.
  const [filterId, setFilterId] = useState<string | null>(null);
  const filter = vehicles.find((v) => v.id === filterId) ?? null;
  const shown = filter ? scansFor(history, { id: filter.id, label: vehicleLabel(filter) }) : history;
  // Codes are tracked per car, so only show them when the list is one car's scans.
  const tracks = filter || vehicles.length <= 1 ? codeTimeline(shown) : [];

  if (history.length === 0) {
    return (
      <View style={styles.empty}>
        <View style={[styles.bigBubble, { backgroundColor: urgency.Informational.bg }]}>
          <Icon name="clock" size={30} color={urgency.Informational.accent} />
        </View>
        <Text style={styles.h2}>No scans yet</Text>
        <Text style={styles.muted}>Every scan you run is saved here.</Text>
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
        <Text style={styles.h1}>History</Text>
        <Text style={styles.muted}>
          {shown.length} {shown.length === 1 ? 'scan' : 'scans'} · tap one for details
        </Text>

        {vehicles.length > 1 && (
          <View style={styles.chips}>
            {[{ id: null, label: 'All vehicles' }, ...vehicles.map((v) => ({ id: v.id, label: vehicleLabel(v) ?? 'Unnamed' }))].map((o) => (
              <Pressable hitSlop={2}
                key={o.id ?? 'all'}
                onPress={() => setFilterId(o.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: filterId === o.id }}
                style={[styles.chip, filterId === o.id && styles.chipOn]}
              >
                <Text style={[styles.chipText, filterId === o.id && styles.chipTextOn]}>{o.label}</Text>
              </Pressable>
            ))}
          </View>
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
          {shown.length === 0 &&<Text style={styles.muted}>No scans for this vehicle yet.</Text>}
          {shown.map((scan) => (
            <Row key={scan.timestamp} scan={scan} onPress={() => onOpen(scan)} />
          ))}
        </View>
      </View>
    </ScrollView>
  );
}

function Row({ scan, onPress }: { scan: ScanResult; onPress: () => void }) {
  const styles = useStyles();
  const { colors, urgency } = useTheme();
  const n = scan.codes.length;
  const worst = n > 0 ? bySeverity(scan.codes)[0].urgency : null;
  const u = worst ? urgency[worst] : urgency.Low;
  const d = new Date(scan.timestamp);

  return (
    <Pressable style={styles.row} onPress={onPress} accessibilityRole="button">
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
      <Icon name="chevron" size={16} color={colors.muted} />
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
    h2: { fontFamily: fonts.uiBold, fontSize: 24, letterSpacing: -0.8, color: c.text },
    muted: { fontFamily: fonts.ui, fontSize: 14, color: c.muted },

    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
    chip: { borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, minHeight: 44, justifyContent: 'center' },
    chipOn: { backgroundColor: c.lime, borderColor: c.lime },
    chipText: { fontFamily: fonts.mono, fontSize: 12, color: c.text },
    chipTextOn: { color: c.onLime },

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
