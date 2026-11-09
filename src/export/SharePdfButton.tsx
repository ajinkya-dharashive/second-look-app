import { useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { fonts, makeStyles, useTheme } from '../ui/theme';
import { sharePdf, PdfOutcome } from './pdf';

interface Props {
  /** Builds the page. `includeVin` is the switch below; modules reports ignore it (they never carry a VIN). */
  build: (includeVin: boolean) => string;
  /** Show the "Include VIN" switch. */
  vinChoice?: boolean;
}

const MESSAGE: Record<PdfOutcome, string | null> = {
  shared: null,
  printed: null,
  unavailable: 'Sharing is not available on this device.',
  failed: 'Could not make the PDF. Try again.',
};

/** "Share as PDF" button with an "Include VIN" switch. Builds the document on demand, offline. */
export function SharePdfButton({ build, vinChoice = false }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [includeVin, setIncludeVin] = useState(true);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function go() {
    setBusy(true);
    setNote(null);
    let outcome: PdfOutcome;
    try {
      outcome = await sharePdf(build(includeVin));
    } catch {
      outcome = 'failed';
    }
    setNote(MESSAGE[outcome]);
    setBusy(false);
  }

  return (
    <View style={styles.wrap}>
      <Pressable accessibilityRole="button" disabled={busy} onPress={go} style={[styles.outlined, busy && styles.off]}>
        <Text style={styles.outlinedText}>{busy ? 'Making PDF…' : 'Share as PDF'}</Text>
      </Pressable>
      {vinChoice && (
        <View style={styles.row}>
          <Text style={styles.muted}>Include VIN</Text>
          <Switch value={includeVin} onValueChange={setIncludeVin} accessibilityLabel="Include VIN in the PDF" trackColor={{ true: colors.ink }} />
        </View>
      )}
      {note && <Text style={styles.warn}>{note}</Text>}
    </View>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    wrap: { gap: 8 },
    outlined: { borderColor: c.line, borderWidth: 1, borderRadius: 11, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
    outlinedText: { fontFamily: fonts.uiBold, fontSize: 15, color: c.text },
    off: { opacity: 0.4 },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    muted: { fontFamily: fonts.ui, fontSize: 14, color: c.muted },
    warn: { fontFamily: fonts.ui, fontSize: 14, color: c.danger },
  } as const;
});
