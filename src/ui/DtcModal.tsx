import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { DIY_LABEL, rupees } from '../dtc/adviceText';
import { isGeneralGuidance } from '../dtc/derive';
import { DtcEntry } from '../dtc/dtcDatabase';
import { EntryNotes } from './EntryNotes';
import { Icon } from './icons';
import { fonts, makeStyles, useTheme } from './theme';

interface Props {
  entry: DtcEntry | null;
  onClose: () => void;
  /** Offered when the offline assistant is available; the caller closes this dialog and opens the chat. */
  onAsk?: (entry: DtcEntry) => void;
}

/** Centered dialog with one fault code's explanation and likely causes. */
export function DtcModal({ entry, onClose, onAsk }: Props) {
  const styles = useStyles();
  const { colors, urgency } = useTheme();
  const u = entry ? urgency[entry.urgency] : null;

  return (
    <Modal visible={!!entry} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close details">
        {/* Inner Pressable swallows taps so touching the card doesn't dismiss it. */}
        {entry && u && (
          <Pressable style={styles.card} onPress={() => {}} accessibilityViewIsModal>
            <View style={styles.head}>
              <View style={[styles.bubble, { backgroundColor: u.bg }]}>
                <Icon name="warning" size={22} color={u.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.code, { color: u.fg }]}>{entry.code}</Text>
                <Text style={styles.title}>{entry.short_description}</Text>
              </View>
              <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} style={styles.close}>
                <Icon name="close" size={18} color={colors.text} />
              </Pressable>
            </View>

            <View style={[styles.pill, { backgroundColor: u.bg }]}>
              <Text style={[styles.pillText, { color: u.fg }]}>{entry.urgency.toUpperCase()}</Text>
            </View>

            {/* The code, title and urgency above and the Ask button below stay put; only this part scrolls. */}
            <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} showsVerticalScrollIndicator persistentScrollbar>
              {entry.do_not_drive === true && (
                <View style={[styles.banner, { backgroundColor: u.bg, borderColor: u.accent }]} accessibilityRole="alert">
                  <Text style={[styles.bannerTitle, { color: u.fg }]}>Do not keep driving</Text>
                  <Text style={[styles.bannerText, { color: u.fg }]}>
                    Driving with this fault could harm you or the car, or leave you stuck. Get it checked first.
                  </Text>
                </View>
              )}
              <Text style={styles.head2}>What this means</Text>
              <Text style={styles.text}>{entry.explanation}</Text>

              {entry.likely_causes.length > 0 && (
                <>
                  <Text style={[styles.head2, { marginTop: 14 }]}>Likely causes</Text>
                  {entry.likely_causes.map((cause) => (
                    <Text key={cause} style={styles.text}>
                      • {cause}
                    </Text>
                  ))}
                </>
              )}
              {entry.fix_steps && entry.fix_steps.length > 0 && (
                <>
                  <Text style={[styles.head2, { marginTop: 14 }]}>What to try</Text>
                  {entry.fix_steps.map((step, i) => (
                    <Text key={step} style={styles.text}>
                      {i + 1}. {step}
                    </Text>
                  ))}
                  {isGeneralGuidance(entry) && <Text style={styles.small}>General guidance for this kind of fault, not written for this exact code.</Text>}
                </>
              )}

              {entry.diy && (
                <>
                  <Text style={[styles.head2, { marginTop: 14 }]}>Can I do it myself?</Text>
                  <View style={styles.chip}>
                    <Text style={styles.chipText}>{DIY_LABEL[entry.diy]}</Text>
                  </View>
                </>
              )}

              {entry.cost_inr && (
                <>
                  <Text style={[styles.head2, { marginTop: 14 }]}>Rough cost</Text>
                  <Text style={styles.text}>
                    About {rupees(entry.cost_inr.low)} to {rupees(entry.cost_inr.high)}
                  </Text>
                  <Text style={styles.small}>An estimate for a workshop bill with parts. Your car and city can change it a lot.</Text>
                </>
              )}
              <EntryNotes entry={entry} />
            </ScrollView>

            {onAsk && (
              <Pressable onPress={() => onAsk(entry)} accessibilityRole="button" style={styles.ask}>
                <Text style={styles.askText}>{entry.plain === false ? 'Explain in simple words' : 'Ask AI about this code'}</Text>
              </Pressable>
            )}
          </Pressable>
        )}
      </Pressable>
    </Modal>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    backdrop: { flex: 1, backgroundColor: 'rgba(23,25,21,0.55)', alignItems: 'center', justifyContent: 'center', padding: 20 },
    card: {
      width: '100%',
      maxWidth: 420,
      maxHeight: '80%',
      backgroundColor: c.surface,
      borderRadius: 18,
      padding: 20,
      gap: 12,
      boxShadow: '0 24px 60px rgba(0,0,0,0.35)',
    },
    head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    bubble: { width: 44, height: 44, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
    code: { fontFamily: fonts.mono, fontSize: 14, letterSpacing: 1.2 },
    title: { fontFamily: fonts.uiBold, fontSize: 17, letterSpacing: -0.3, color: c.text, marginTop: 2 },
    close: { width: 32, height: 32, borderRadius: 10, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' },
    pill: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
    pillText: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.9 },
    // flexShrink lets the scroll area give way to the card's maximum height, so long text scrolls instead of being cut off.
    body: { flexGrow: 0, flexShrink: 1 },
    bodyContent: { paddingBottom: 4 },
    head2: { fontFamily: fonts.uiBold, fontSize: 14, color: c.text, marginBottom: 4 },
    text: { fontFamily: fonts.ui, fontSize: 16, lineHeight: 24, color: c.muted },
    banner: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 4, marginBottom: 12 },
    bannerTitle: { fontFamily: fonts.uiBold, fontSize: 15 },
    bannerText: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20 },
    chip: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: c.raised, borderColor: c.line, borderWidth: 1 },
    chipText: { fontFamily: fonts.uiBold, fontSize: 13, color: c.text },
    small: { fontFamily: fonts.ui, fontSize: 12, lineHeight: 17, color: c.muted, marginTop: 4 },
    ask: { alignItems: 'center', backgroundColor: c.lime, borderRadius: 999, paddingVertical: 12 },
    askText: { fontFamily: fonts.uiBold, fontSize: 15, color: c.onLime },
  } as const;
});
