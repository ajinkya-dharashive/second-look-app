import * as Clipboard from 'expo-clipboard';
import { ReactNode, useState } from 'react';
import { ActivityIndicator, Switch, Text, View } from 'react-native';
import { IconButton, ShareButton } from '../ui/IconButton';
import { fonts, makeStyles, useTheme } from '../ui/theme';
import { PdfOutcome, sharePdf } from './pdf';

interface Props {
  /** Builds the PDF page. `includeVin` is the switch on the left; leave `vinChoice` off for reports that never carry a VIN. */
  pdf: (includeVin: boolean) => string;
  /** Builds the text that Copy puts on the clipboard. */
  text: (includeVin: boolean) => string;
  vinChoice?: boolean;
  /** More buttons, such as Delete, placed after Copy and Share. */
  children?: ReactNode;
}

const MESSAGE: Record<PdfOutcome, string | null> = {
  shared: null,
  printed: null,
  unavailable: 'Sharing is not available on this device.',
  failed: 'Could not make the PDF. Try again.',
};

/** The report action bar: the VIN switch (off until chosen) on the left, Copy text and Share PDF on the right. */
export function ReportActions({ pdf, text, vinChoice = false, children }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [includeVin, setIncludeVin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function share() {
    setBusy(true);
    setNote(null);
    let outcome: PdfOutcome;
    try {
      outcome = await sharePdf(pdf(includeVin));
    } catch {
      outcome = 'failed';
    }
    setNote(MESSAGE[outcome]);
    setBusy(false);
  }

  async function copy() {
    try {
      await Clipboard.setStringAsync(text(includeVin));
      setNote('Copied to the clipboard.');
    } catch {
      setNote('Could not copy. Try again.');
    }
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        {vinChoice && (
          <View style={styles.vin}>
            <Switch value={includeVin} onValueChange={setIncludeVin} accessibilityLabel="Include VIN in the copy and the PDF" trackColor={{ true: colors.ink }} />
            <Text style={styles.muted}>VIN</Text>
          </View>
        )}
        <View style={styles.spacer} />
        {busy && <ActivityIndicator color={colors.muted} />}
        <IconButton icon="copy" label="Copy as text" onPress={copy} />
        <ShareButton label={busy ? 'Making PDF' : 'Share as PDF'} disabled={busy} onPress={share} />
        {children}
      </View>
      {note && (
        <Text style={styles.note} accessibilityLiveRegion="polite">
          {note}
        </Text>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    wrap: { gap: 8 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    spacer: { flex: 1 },
    vin: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    muted: { fontFamily: fonts.uiBold, fontSize: 14, color: c.muted },
    note: { fontFamily: fonts.ui, fontSize: 14, color: c.muted, textAlign: 'right' },
  } as const;
});
