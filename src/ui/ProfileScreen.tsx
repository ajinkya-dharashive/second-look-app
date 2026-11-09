import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { initials, isValidEmail, Profile } from '../storage/profileStore';
import { Field } from './Field';
import { fonts, makeStyles } from './theme';

interface Props {
  profile: Profile;
  onSave: (p: Profile) => void;
}

export function ProfileScreen({ profile, onSave }: Props) {
  const styles = useStyles();
  const [draft, setDraft] = useState(profile);
  const [saved, setSaved] = useState(false);
  // Start from the saved profile again whenever it changes (for example after a restore).
  const [seen, setSeen] = useState(profile);
  if (profile !== seen) {
    setSeen(profile);
    setDraft(profile);
  }

  const set = (k: keyof Profile) => (text: string) => {
    setSaved(false);
    setDraft((d) => ({ ...d, [k]: text }));
  };
  const emailOk = isValidEmail(draft.email.trim());

  return (
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <View style={styles.page}>
        <Text style={styles.overline}>SETTINGS</Text>
        <Text style={styles.h1}>Profile</Text>

        <View style={styles.summary}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials(draft)}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.summaryTitle}>{draft.name.trim() || 'Add your name'}</Text>
            <Text style={styles.summarySub}>{draft.email.trim() || 'No email added'}</Text>
          </View>
        </View>

        <View style={styles.card}>
          <Field label="NAME" value={draft.name} onChangeText={set('name')} placeholder="Your name" autoCapitalize="words" />
          <Field
            label="EMAIL"
            value={draft.email}
            onChangeText={set('email')}
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            error={!emailOk ? 'Enter a valid email address' : undefined}
          />
        </View>

        <Pressable
          accessibilityRole="button"
          disabled={!emailOk}
          onPress={() => {
            onSave({ name: draft.name.trim(), email: draft.email.trim() });
            setSaved(true);
          }}
          style={[styles.save, !emailOk && styles.saveOff]}
        >
          <Text style={styles.saveText}>{saved ? 'Saved ✓' : 'Save profile'}</Text>
        </Pressable>
        <Text style={styles.note}>Stored on this device only. No account needed.</Text>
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
    h1: { fontFamily: fonts.uiBold, fontSize: 30, letterSpacing: -1, color: c.text, marginBottom: 6 },

    summary: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: c.ink, borderRadius: 18, padding: 18, ...t.shadow },
    avatar: { width: 46, height: 46, borderRadius: 12, backgroundColor: c.lime, alignItems: 'center', justifyContent: 'center' },
    avatarText: { fontFamily: fonts.uiBold, fontSize: 17, color: c.onLime },
    summaryTitle: { fontFamily: fonts.uiBold, fontSize: 18, letterSpacing: -0.4, color: c.onInk },
    summarySub: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.6, color: '#9ca094', marginTop: 3 },

    card: { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 18, padding: 16, gap: 14, ...t.shadow },
    save: { backgroundColor: c.lime, borderRadius: 11, minHeight: 50, alignItems: 'center', justifyContent: 'center' },
    saveOff: { opacity: 0.45 },
    saveText: { fontFamily: fonts.uiBold, fontSize: 16, color: c.onLime },
    note: { fontFamily: fonts.ui, fontSize: 12, color: c.muted, textAlign: 'center' },
  };
});
