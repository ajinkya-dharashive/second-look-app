import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import type { DtcEntry, Urgency } from '../dtc/dtcDatabase';
import { Finding, FindingLevel, fullVerdict } from '../obd/fullVerdict';
import type { FullCheckResult } from '../obd/fullScan';
import { DtcModal } from './DtcModal';
import type { ResultSection } from './fullResultSections';
import { Pressable } from './Pressable';
import { fonts, makeStyles, useTheme } from './theme';

const LEVEL_URGENCY: Record<FindingLevel, Urgency> = { stop: 'Critical', careful: 'Moderate', note: 'Informational', good: 'Low' };
const LEVEL_WORD: Record<FindingLevel, string> = { stop: 'STOP', careful: 'CAREFUL', note: 'NOTE', good: 'GOOD' };
const MARK = { stop: '!', careful: '!', ok: '✓' } as const;

/** The overall answer for a Full check, then what was found, most important first. */
export function FullVerdictCard({ result }: { result: FullCheckResult }) {
  const styles = useStyles();
  const { urgency } = useTheme();
  const v = useMemo(() => fullVerdict(result), [result]);
  const [entry, setEntry] = useState<DtcEntry | null>(null);
  const u = urgency[v.level === 'stop' ? 'Critical' : v.level === 'careful' ? 'Moderate' : 'Low'];
  const byCode = (code: string) => [...result.stored, ...result.permanent, ...result.pending].find((e) => e.code === code) ?? null;

  const row = (f: Finding) => {
    const fu = urgency[LEVEL_URGENCY[f.level]];
    const only = f.related.length === 1 ? byCode(f.related[0]) : null;
    const body = (
      <>
        <View style={styles.rowHead}>
          <View style={[styles.tag, { backgroundColor: fu.bg }]}>
            <Text style={[styles.tagText, { color: fu.fg }]}>{LEVEL_WORD[f.level]}</Text>
          </View>
          <Text style={styles.rowTitle}>{f.title}</Text>
        </View>
        <Text style={styles.why}>{f.why}</Text>
        <Text style={styles.action}>What to do: {f.action}</Text>
      </>
    );
    return (
      <View key={f.id} style={styles.row}>
        {only ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`${f.title}. Open details`} onPress={() => setEntry(only)} style={styles.rowBody}>
            {body}
          </Pressable>
        ) : (
          <View style={styles.rowBody}>{body}</View>
        )}
        {f.related.length > 1 && (
          <View style={styles.chips}>
            {f.related.map((c) => {
              const e = byCode(c);
              return (
                <Pressable key={c} accessibilityRole="button" accessibilityLabel={`Details for ${c}`} disabled={!e} onPress={() => e && setEntry(e)} style={styles.chip}>
                  <Text style={styles.chipText}>{c}</Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={styles.wrap}>
      <View style={[styles.card, { backgroundColor: u.bg }]} accessibilityRole="summary" accessibilityLabel={`${v.headline}. ${v.advice}. Health score ${v.score} out of 100.`}>
        <View style={[styles.mark, { borderColor: u.accent }]}>
          <Text style={[styles.markText, { color: u.accent }]}>{MARK[v.level]}</Text>
        </View>
        <View style={styles.text}>
          <Text style={[styles.overline, { color: u.fg }]}>WHAT SHOULD I DO NOW?</Text>
          <Text style={[styles.headline, { color: u.fg }]}>{v.headline}</Text>
          <Text style={[styles.advice, { color: u.fg }]}>{v.advice}</Text>
          <Text style={[styles.score, { color: u.fg }]}>Health score {v.score}/100 (estimate)</Text>
        </View>
      </View>
      {v.findings.map(row)}
      <DtcModal entry={entry} onClose={() => setEntry(null)} />
    </View>
  );
}

export const verdictResultSection: ResultSection = {
  id: 'verdict',
  order: 50,
  render: (r) => <FullVerdictCard result={r} />,
};

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    wrap: { gap: 10, alignSelf: 'stretch' },
    card: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderRadius: 16, padding: 16 },
    mark: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
    markText: { fontFamily: fonts.uiBold, fontSize: 18 },
    text: { flex: 1, gap: 3 },
    overline: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1.2, opacity: 0.8 },
    headline: { fontFamily: fonts.uiBold, fontSize: 18, letterSpacing: -0.4 },
    advice: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21 },
    score: { fontFamily: fonts.mono, fontSize: 12, marginTop: 4, opacity: 0.8 },
    row: { backgroundColor: c.raised, borderRadius: 12, padding: 12, gap: 8 },
    rowBody: { gap: 6, minHeight: 44 },
    rowHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
    tag: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
    tagText: { fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },
    rowTitle: { flex: 1, fontFamily: fonts.uiBold, fontSize: 15, lineHeight: 21, color: c.text },
    why: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21, color: c.muted },
    action: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21, color: c.text },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: { borderColor: c.line, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, minHeight: 36, justifyContent: 'center' },
    chipText: { fontFamily: fonts.mono, fontSize: 13, color: c.text },
  } as const;
});
