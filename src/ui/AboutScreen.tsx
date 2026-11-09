import { Linking, ScrollView, Text, View } from 'react-native';
import { LICENCES, PRIVACY_POLICY_URL } from '../info/content';
import { Logo } from './Logo';
import { Pressable } from './Pressable';
import { fonts, makeStyles } from './theme';

/** What the app is, which version this is, and the credits for what is inside it. */
export function AboutScreen({ appVersion }: { appVersion: string }) {
  const styles = useStyles();
  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={styles.page}>
        <View style={styles.hero}>
          <Logo size={64} />
          <Text style={styles.name}>Second Look</Text>
          <Text style={styles.version}>Version {appVersion}</Text>
        </View>
        <Text style={styles.body}>
          A second opinion on your car. Second Look reads fault codes through a small OBD2 adapter and explains them in plain words, keeps a record of your scans and services, and works offline.
        </Text>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Made with</Text>
          {LICENCES.map((l, i) => (
            <View key={l.name} style={[styles.row, i > 0 && styles.divider]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{l.name}</Text>
                <Text style={styles.rowSub}>{l.use}</Text>
              </View>
              <Text style={styles.licence}>{l.licence}</Text>
            </View>
          ))}
        </View>

        {!!PRIVACY_POLICY_URL && (
          <Pressable accessibilityRole="link" onPress={() => Linking.openURL(PRIVACY_POLICY_URL)} style={styles.outlined}>
            <Text style={styles.outlinedText}>Privacy policy</Text>
          </Pressable>
        )}
        <Text style={styles.foot}>Second Look gives estimates to help you talk to a mechanic. It is not a substitute for a professional inspection.</Text>
      </View>
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    scroll: { flexGrow: 1 },
    page: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 22, gap: 16 },
    hero: { alignItems: 'center', gap: 8, paddingVertical: 8 },
    name: { fontFamily: fonts.uiBold, fontSize: 26, letterSpacing: -0.8, color: c.text },
    version: { fontFamily: fonts.mono, fontSize: 14, color: c.muted },
    body: { fontFamily: fonts.ui, fontSize: 16, lineHeight: 24, color: c.text, textAlign: 'center' },
    card: { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 18, padding: 16, gap: 4, ...t.shadow },
    cardTitle: { fontFamily: fonts.uiBold, fontSize: 17, color: c.text, marginBottom: 6 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
    divider: { borderTopColor: c.line, borderTopWidth: 1 },
    rowTitle: { fontFamily: fonts.uiBold, fontSize: 15, color: c.text },
    rowSub: { fontFamily: fonts.ui, fontSize: 14, color: c.muted },
    licence: { fontFamily: fonts.mono, fontSize: 12, color: c.muted, textAlign: 'right', maxWidth: 130 },
    outlined: { borderColor: c.line, borderWidth: 1, borderRadius: 11, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
    outlinedText: { fontFamily: fonts.uiBold, fontSize: 15, color: c.text },
    foot: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21, color: c.muted, textAlign: 'center' },
  } as const;
});
