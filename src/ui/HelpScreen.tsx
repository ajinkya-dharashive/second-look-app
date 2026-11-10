import { useState } from 'react';
import { Linking, ScrollView, Text, View } from 'react-native';
import { FAQ, GLOSSARY, SUPPORT_EMAIL, supportMailto } from '../info/content';
import { deviceSummary } from '../log/share';
import { Icon } from './icons';
import { Pressable } from './Pressable';
import { ShareButton } from './IconButton';
import { TermLabel } from './TermLabel';
import { fonts, makeStyles, useTheme } from './theme';

interface Props {
  appVersion: string;
  /** Opens the share sheet with the diagnostic report. */
  onShareReport: () => void;
}

/** Answers to the questions people actually have, and a way to reach support. */
export function HelpScreen({ appVersion, onShareReport }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [open, setOpen] = useState<number | null>(null);
  const mailto = supportMailto(SUPPORT_EMAIL, appVersion, deviceSummary());

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={styles.page}>
        <Text style={styles.h1}>Help</Text>
        <Text style={styles.muted}>Quick answers about scanning, reminders and your data.</Text>

        <View style={styles.card}>
          {FAQ.map((f, i) => {
            const on = open === i;
            return (
              <View key={f.question} style={i > 0 && styles.divider}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: on }}
                  onPress={() => setOpen(on ? null : i)}
                  style={styles.question}
                >
                  <Text style={styles.questionText}>{f.question}</Text>
                  <View style={on && styles.chevronOpen}>
                    <Icon name="chevron" size={16} color={colors.muted} />
                  </View>
                </Pressable>
                {on && <Text style={styles.answer}>{f.answer}</Text>}
              </View>
            );
          })}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Words you may hear</Text>
          <Text style={[styles.muted, { paddingHorizontal: 10 }]}>The app uses everyday words and shows the standard name beside them. This is what each pair means.</Text>
          {GLOSSARY.map((t, i) => (
            <View key={t.plain} style={[styles.term, i > 0 && styles.divider]}>
              <TermLabel plain={t.plain} standard={t.standard} bold />
              <Text style={styles.answer}>{t.meaning}</Text>
            </View>
          ))}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Still stuck?</Text>
          <Text style={styles.muted}>
            {mailto
              ? 'Send us a message. It starts with your app version and phone model, and nothing personal.'
              : 'Share a diagnostic report. It holds your recent scans and the app log, with no name, email or number plate. Send it to whoever is helping you.'}
          </Text>
          {mailto ? (
            <Pressable accessibilityRole="button" onPress={() => Linking.openURL(mailto)} style={styles.primary}>
              <Text style={styles.primaryText}>Contact support</Text>
            </Pressable>
          ) : (
            <View style={{ alignItems: 'flex-start' }}>
              <ShareButton label="Share a report" onPress={onShareReport} />
            </View>
          )}
        </View>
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
    card: { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 18, padding: 6, gap: 4, ...t.shadow },
    cardTitle: { fontFamily: fonts.uiBold, fontSize: 17, color: c.text, paddingHorizontal: 10, paddingTop: 10 },
    term: { paddingHorizontal: 10, paddingVertical: 10, gap: 2 },
    divider: { borderTopColor: c.line, borderTopWidth: 1 },
    question: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 52, paddingHorizontal: 10, paddingVertical: 10 },
    questionText: { flex: 1, fontFamily: fonts.uiBold, fontSize: 16, lineHeight: 23, color: c.text },
    chevronOpen: { transform: [{ rotate: '90deg' }] },
    answer: { fontFamily: fonts.ui, fontSize: 15, lineHeight: 23, color: c.text, paddingHorizontal: 10, paddingBottom: 14 },
    primary: { backgroundColor: c.ink, borderRadius: 11, minHeight: 48, margin: 10, alignItems: 'center', justifyContent: 'center' },
    primaryText: { fontFamily: fonts.uiBold, fontSize: 16, color: c.lime },
  } as const;
});
