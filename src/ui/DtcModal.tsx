import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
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
                <Text style={[styles.code, { color: u.accent }]}>{entry.code}</Text>
                <Text style={styles.title}>{entry.short_description}</Text>
              </View>
              <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} style={styles.close}>
                <Icon name="close" size={18} color={colors.text} />
              </Pressable>
            </View>

            <View style={[styles.pill, { backgroundColor: u.bg }]}>
              <Text style={[styles.pillText, { color: u.fg }]}>{entry.urgency.toUpperCase()}</Text>
            </View>

            <ScrollView style={styles.body} showsVerticalScrollIndicator={false}>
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
    code: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1.2 },
    title: { fontFamily: fonts.uiBold, fontSize: 16, letterSpacing: -0.3, color: c.text, marginTop: 2 },
    close: { width: 32, height: 32, borderRadius: 10, backgroundColor: c.raised, alignItems: 'center', justifyContent: 'center' },
    pill: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
    pillText: { fontFamily: fonts.mono, fontSize: 9, letterSpacing: 0.9 },
    body: { flexGrow: 0 },
    head2: { fontFamily: fonts.uiBold, fontSize: 12, color: c.text, marginBottom: 4 },
    text: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21, color: c.muted },
    ask: { alignItems: 'center', backgroundColor: c.lime, borderRadius: 999, paddingVertical: 12 },
    askText: { fontFamily: fonts.uiBold, fontSize: 13, color: c.onLime },
  } as const;
});
