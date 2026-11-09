import { useState } from 'react';
import { Text, View } from 'react-native';
import { decodeVin } from '../vehicle/vinDecode';
import { setPendingVin } from '../vehicle/vinFill';
import { Pressable } from './Pressable';
import { fonts, makeStyles } from './theme';

/** What the VIN tells us about the car, worked out on the phone, with a button that carries it to the vehicle form. */
export function VinCard({ vin }: { vin: string | null }) {
  const styles = useStyles();
  const [queued, setQueued] = useState(false);
  const info = decodeVin(vin);
  if (!info || !info.valid) return null;

  const rows: [string, string][] = [
    ['Year', info.year ? String(info.year) : 'Not known'],
    ['Make', info.make ?? 'Not known'],
    ['Made in', info.country ?? 'Not known'],
  ];

  return (
    <View style={styles.card}>
      <Text style={styles.title}>What the VIN says</Text>
      <Text style={styles.muted}>
        {info.check === 'ok'
          ? 'Worked out on your phone from the chassis number (VIN). Its check digit adds up.'
          : 'Worked out on your phone from the chassis number (VIN). Many cars made outside North America do not use the check digit, so treat this as a guide.'}
      </Text>
      {rows.map(([k, v]) => (
        <View key={k} style={styles.line}>
          <Text style={styles.label}>{k}</Text>
          <Text style={styles.value}>{v}</Text>
        </View>
      ))}
      <Pressable
        accessibilityRole="button"
        disabled={queued}
        onPress={() => {
          setPendingVin(info);
          setQueued(true);
        }}
        style={[styles.button, queued && styles.off]}
      >
        <Text style={styles.buttonText}>{queued ? 'Ready' : 'Use for my vehicle'}</Text>
      </Pressable>
      {queued && <Text style={styles.muted}>Open your vehicle details. Empty year, make and chassis number fill in. Nothing you typed is changed.</Text>}
    </View>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    card: { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 18, padding: 16, gap: 8, ...t.shadow },
    title: { fontFamily: fonts.uiBold, fontSize: 17, letterSpacing: -0.3, color: c.text },
    muted: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21, color: c.muted },
    line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 8 },
    label: { fontFamily: fonts.ui, fontSize: 15, color: c.text },
    value: { fontFamily: fonts.mono, fontSize: 14, color: c.text, textAlign: 'right', flexShrink: 1 },
    button: { borderColor: c.line, borderWidth: 1, borderRadius: 11, minHeight: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: c.raised },
    buttonText: { fontFamily: fonts.uiBold, fontSize: 15, color: c.text },
    off: { opacity: 0.6 },
  } as const;
});
