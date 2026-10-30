import { useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { BackupFile, describeSummary, PROBLEM_TEXT, summarize } from '../backup/backup';
import { exportBackup, pickBackup, restoreBackup } from '../backup/backupFiles';
import { fonts, makeStyles } from './theme';

interface Props {
  /** Called after a restore, so the app reloads what it shows from storage. */
  onRestored: () => void;
}

type Busy = 'save' | 'restore' | null;

/** Save everything to one file, and bring it back on this or another phone. */
export function BackupScreen({ onRestored }: Props) {
  const styles = useStyles();
  const [busy, setBusy] = useState<Busy>(null);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);

  async function save() {
    setBusy('save');
    setNote(null);
    const result = await exportBackup();
    setBusy(null);
    if (result === 'shared') setNote({ text: 'Backup ready. Keep the file somewhere safe, like Files or your email.' });
    else if (result === 'unavailable') setNote({ text: "Sharing isn't available on this device.", bad: true });
    else setNote({ text: "The backup couldn't be made. Try again.", bad: true });
  }

  async function restore(file: BackupFile) {
    setBusy('restore');
    const ok = await restoreBackup(file);
    setBusy(null);
    if (ok) {
      onRestored();
      setNote({ text: 'Restored. Your vehicles, scans, service log and photos are back.' });
    } else {
      setNote({ text: "The backup couldn't be restored. Try again.", bad: true });
    }
  }

  async function choose() {
    setNote(null);
    setBusy('restore');
    const picked = await pickBackup();
    setBusy(null);
    if (!picked) return;
    if (!picked.ok) {
      setNote({ text: PROBLEM_TEXT[picked.problem], bad: true });
      return;
    }
    const when = picked.file.createdAt ? ` made on ${new Date(picked.file.createdAt).toLocaleDateString()}` : '';
    const message = `This backup${when} has ${describeSummary(summarize(picked.file))}. Restoring replaces everything now on this phone.`;
    if (Platform.OS === 'web') {
      if (window.confirm(`Restore this backup? ${message}`)) restore(picked.file);
      return;
    }
    Alert.alert('Restore this backup?', message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Restore', style: 'destructive', onPress: () => restore(picked.file) },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={styles.page}>
        <Text style={styles.overline}>SETTINGS</Text>
        <Text style={styles.h1}>Backup and restore</Text>
        <Text style={styles.muted}>Your data lives only on this phone. A backup file lets you move to a new phone, or recover after losing this one.</Text>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Save a backup</Text>
          <Text style={styles.muted}>
            One file with your vehicles, scans, service log, documents, photos and saved chats. It also holds your name and email, so keep it private.
          </Text>
          <Pressable accessibilityRole="button" disabled={busy !== null} onPress={save} style={[styles.primary, busy !== null && styles.off]}>
            <Text style={styles.primaryText}>{busy === 'save' ? 'Preparing…' : 'Save backup file'}</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Restore from a backup</Text>
          <Text style={styles.muted}>Choose a backup file you saved earlier. You will see what is in it before anything changes.</Text>
          <Pressable accessibilityRole="button" disabled={busy !== null} onPress={choose} style={[styles.outlined, busy !== null && styles.off]}>
            <Text style={styles.outlinedText}>{busy === 'restore' ? 'Working…' : 'Choose backup file'}</Text>
          </Pressable>
        </View>

        {note && <Text style={[styles.note, note.bad && styles.bad]}>{note.text}</Text>}
        <Text style={styles.foot}>The AI model is not part of a backup. Download it again from Manage AI.</Text>
      </View>
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    scroll: { flexGrow: 1 },
    page: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 22, gap: 14 },
    overline: { fontFamily: fonts.mono, fontSize: 11, letterSpacing: 1.4, color: c.muted },
    h1: { fontFamily: fonts.uiBold, fontSize: 30, letterSpacing: -1, color: c.text },
    muted: { fontFamily: fonts.ui, fontSize: 12, lineHeight: 18, color: c.muted },
    card: { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 18, padding: 16, gap: 12, ...t.shadow },
    cardTitle: { fontFamily: fonts.uiBold, fontSize: 15, color: c.text },
    primary: { backgroundColor: c.ink, borderRadius: 11, minHeight: 50, alignItems: 'center', justifyContent: 'center' },
    primaryText: { fontFamily: fonts.uiBold, fontSize: 14, color: c.lime },
    outlined: { borderColor: c.line, borderWidth: 1, borderRadius: 11, minHeight: 50, alignItems: 'center', justifyContent: 'center' },
    outlinedText: { fontFamily: fonts.uiBold, fontSize: 13, color: c.text },
    off: { opacity: 0.4 },
    note: { fontFamily: fonts.ui, fontSize: 12, lineHeight: 18, color: c.text, backgroundColor: c.raised, borderRadius: 12, padding: 12 },
    bad: { color: c.danger },
    foot: { fontFamily: fonts.ui, fontSize: 11, color: c.muted, textAlign: 'center' },
  } as const;
});
