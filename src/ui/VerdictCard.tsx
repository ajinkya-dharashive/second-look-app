import { Text, View } from 'react-native';
import { DtcEntry, Urgency } from '../dtc/dtcDatabase';
import { verdict, VerdictLevel } from '../obd/health';
import { fonts, makeStyles, useTheme } from './theme';

const LEVEL_URGENCY: Record<VerdictLevel, Urgency> = { stop: 'Critical', careful: 'Moderate', ok: 'Low' };
const LEVEL_MARK: Record<VerdictLevel, string> = { stop: '!', careful: '!', ok: '✓' };

/** The one plain answer after a scan: can I drive, and what should I do about it. */
export function VerdictCard({ codes }: { codes: DtcEntry[] }) {
  const styles = useStyles();
  const { urgency } = useTheme();
  const v = verdict(codes);
  const u = urgency[LEVEL_URGENCY[v.level]];
  return (
    <View style={[styles.card, { backgroundColor: u.bg }]} accessibilityRole="summary" accessibilityLabel={`${v.headline}. ${v.advice}`}>
      <View style={[styles.mark, { borderColor: u.accent }]}>
        <Text style={[styles.markText, { color: u.accent }]}>{LEVEL_MARK[v.level]}</Text>
      </View>
      <View style={styles.text}>
        <Text style={[styles.overline, { color: u.fg }]}>WHAT SHOULD I DO NOW?</Text>
        <Text style={[styles.headline, { color: u.fg }]}>{v.headline}</Text>
        <Text style={[styles.advice, { color: u.fg }]}>{v.advice}</Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  card: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderRadius: 16, padding: 16, alignSelf: 'stretch' },
  mark: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  markText: { fontFamily: fonts.uiBold, fontSize: 17 },
  text: { flex: 1, gap: 3 },
  overline: { fontFamily: fonts.mono, fontSize: 11, letterSpacing: 1.2, opacity: 0.8 },
  headline: { fontFamily: fonts.uiBold, fontSize: 17, letterSpacing: -0.4 },
  advice: { fontFamily: fonts.ui, fontSize: 12, lineHeight: 18 },
}));
