import { ScrollView, Text, View } from 'react-native';
import type { DtcEntry } from '../dtc/dtcDatabase';
import type { FullCheckResult } from '../obd/fullScan';
import type { ModulesResult } from '../obd/modulesScan';
import type { SavedCheck } from '../storage/checkStore';
import { buildHtmlReport } from '../export/html';
import { buildModulesHtml } from '../export/modulesHtml';
import { SharePdfButton } from '../export/SharePdfButton';
import { FullCheckResultView } from './FullCheckResultView';
import { DeleteButton } from './IconButton';
import { ModulesResultView } from './ModulesResultView';
import { fonts, makeStyles } from './theme';

interface Props {
  check: SavedCheck;
  lookup: (code: string) => DtcEntry;
  onShareFull: (r: FullCheckResult) => void;
  onShareModules: (r: ModulesResult) => void;
  /** Removes this run from History, after a question. */
  onDelete: (check: SavedCheck) => void;
  /** Only for the newest full check: clearing acts on the car. Gets the codes ticked and how many could be ticked. */
  onClear?: (selected: string[], total: number) => void;
}

/** A saved Full check or other-computers scan, shown exactly as it was right after the run. */
export function CheckDetailScreen({ check, lookup, onShareFull, onShareModules, onDelete, onClear }: Props) {
  const styles = useStyles();
  const d = new Date(check.timestamp);
  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={styles.page}>
        <Text style={styles.overline}>{check.kind === 'full' ? 'FULL CHECK' : 'OTHER CAR COMPUTERS'}</Text>
        <Text style={styles.h1}>{check.kind === 'full' ? 'Full check' : 'Other car computers'}</Text>
        <Text style={styles.muted}>
          {d.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })}, {d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          {check.vehicle ? ` · ${check.vehicle}` : ''}
        </Text>
        <View style={styles.actions}>
          {check.kind === 'full' ? (
            <SharePdfButton vinChoice build={(vin) => buildHtmlReport(check.result, { vehicle: check.vehicle ?? null, now: d }, { includeVin: vin })} />
          ) : (
            <SharePdfButton build={() => buildModulesHtml(check.result, check.vehicle ?? null, d)} />
          )}
          <View style={{ flex: 1 }} />
          <DeleteButton label={`Delete this ${check.kind === 'full' ? 'check' : 'scan'}`} onPress={() => onDelete(check)} />
        </View>
        {check.kind === 'full' ? (
          <FullCheckResultView key={check.timestamp} result={check.result} onShare={onShareFull} onClear={onClear} />
        ) : (
          <ModulesResultView key={check.timestamp} result={check.result} onShare={onShareModules} lookup={lookup} />
        )}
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
    actions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    muted: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21, color: c.muted },
  } as const;
});
