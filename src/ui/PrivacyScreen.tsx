import { useState } from 'react';
import { Alert, Linking, Platform, ScrollView, Text, View } from 'react-native';
import { PRIVACY, PRIVACY_POLICY_URL } from '../info/content';
import { wipeAllData } from '../storage/wipeData';
import { Pressable } from './Pressable';
import { Icon } from './icons';
import { fonts, makeStyles, useTheme } from './theme';

interface Props {
  /** Called after everything is deleted, so the app reloads what it shows. */
  onDeleted: () => void;
}

/** Plain-words account of what the app keeps, what leaves the phone, and a way to delete it all. */
export function PrivacyScreen({ onDeleted }: Props) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);

  async function run() {
    setBusy(true);
    const ok = await wipeAllData();
    setBusy(false);
    if (ok) {
      onDeleted();
      setNote({ text: 'Everything was deleted from this phone.' });
    } else {
      setNote({ text: "Some data couldn't be deleted. Try again.", bad: true });
    }
  }

  function confirmDelete() {
    setNote(null);
    const message = 'This deletes your vehicles, scans, service log, documents, photos, reminders, saved chats and profile from this phone. It cannot be undone. The AI model file stays; remove it in Manage AI.';
    if (Platform.OS === 'web') {
      if (window.confirm(`Delete all my data? ${message}`)) run();
      return;
    }
    Alert.alert('Delete all my data?', message, [
      { text: 'Keep my data', style: 'cancel' },
      { text: 'Delete everything', style: 'destructive', onPress: run },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={styles.page}>
        <Text style={styles.h1}>Privacy</Text>
        <Text style={styles.muted}>{"Second Look is built to keep your car's story on your phone. Here is exactly what that means."}</Text>

        {PRIVACY.map((s) => (
          <View key={s.heading} style={styles.card}>
            <Text style={styles.cardTitle}>{s.heading}</Text>
            {s.lines.map((line) => (
              <Text key={line} style={styles.body}>
                {line}
              </Text>
            ))}
          </View>
        ))}

        {!!PRIVACY_POLICY_URL && (
          <Pressable accessibilityRole="link" onPress={() => Linking.openURL(PRIVACY_POLICY_URL)} style={styles.outlined}>
            <Text style={styles.outlinedText}>Read the full privacy policy</Text>
          </Pressable>
        )}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Delete my data</Text>
          <Text style={styles.body}>Remove everything Second Look has saved on this phone in one step. Make a backup first if you may want it back.</Text>
          <Pressable accessibilityRole="button" disabled={busy} onPress={confirmDelete} style={[styles.danger, busy && styles.off]}>
            <Icon name="trash" size={18} color={colors.danger} />
            <Text style={styles.dangerText}>{busy ? 'Deleting…' : 'Delete all my data'}</Text>
          </Pressable>
        </View>
        {note && <Text style={[styles.note, note.bad && styles.bad]}>{note.text}</Text>}
      </View>
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    scroll: { flexGrow: 1 },
    page: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 22, gap: 14 },
    h1: { fontFamily: fonts.uiBold, fontSize: 30, letterSpacing: -1, color: c.text },
    muted: { fontFamily: fonts.ui, fontSize: 15, lineHeight: 22, color: c.muted },
    card: { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 18, padding: 16, gap: 10, ...t.shadow },
    cardTitle: { fontFamily: fonts.uiBold, fontSize: 17, color: c.text },
    body: { fontFamily: fonts.ui, fontSize: 15, lineHeight: 23, color: c.text },
    outlined: { borderColor: c.line, borderWidth: 1, borderRadius: 11, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
    outlinedText: { fontFamily: fonts.uiBold, fontSize: 15, color: c.text },
    danger: { borderColor: c.danger, borderWidth: 1, borderRadius: 11, minHeight: 48, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
    dangerText: { fontFamily: fonts.uiBold, fontSize: 16, color: c.danger },
    off: { opacity: 0.4 },
    note: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21, color: c.text, backgroundColor: c.raised, borderRadius: 12, padding: 12 },
    bad: { color: c.danger },
  } as const;
});
