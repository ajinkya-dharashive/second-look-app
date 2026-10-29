import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { daysUntil, describeExpiry, expiryStatus, formatDate, maskDate, parseDate, REMINDER_DAYS } from '../reminders/expiry';
import { SyncResult } from '../reminders/notifications';
import { cleanId, MAX_ID_LENGTH, Vehicle, vehicleIdLine, vehicleLabel } from '../storage/vehicleStore';
import { Field } from './Field';
import { Icon } from './icons';
import { fonts, makeStyles, useTheme } from './theme';

interface Props {
  vehicle: Vehicle;
  /** Resolves with how the renewal reminders ended up, so the screen can say so. */
  onSave: (v: Vehicle) => Promise<SyncResult | void> | void;
  /** Given only for a vehicle that is already saved. */
  onDelete?: () => void;
}

const NOTE: Partial<Record<SyncResult, string>> = {
  scheduled: `Reminders are set. You'll be notified ${REMINDER_DAYS} days before each expiry.`,
  denied: "Notifications are turned off for this app. You'll still see due renewals on Home.",
  unavailable: "This version of the app can't send notifications yet. You'll still see due renewals on Home.",
};

export function VehicleScreen({ vehicle, onSave, onDelete }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [draft, setDraft] = useState(vehicle);
  const [puc, setPuc] = useState(formatDate(vehicle.pucExpiry));
  const [ins, setIns] = useState(formatDate(vehicle.insuranceExpiry));
  const [saved, setSaved] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    setDraft(vehicle);
    setPuc(formatDate(vehicle.pucExpiry));
    setIns(formatDate(vehicle.insuranceExpiry));
  }, [vehicle]);

  const touch = () => {
    setSaved(false);
    setNote(null);
  };

  const set = (k: keyof Vehicle) => (text: string) => {
    touch();
    setDraft((d) => ({ ...d, [k]: k === 'chassisNumber' || k === 'engineNumber' ? cleanId(text) : text }));
  };

  const yearOk = draft.year === '' || /^(19|20)\d{2}$/.test(draft.year);
  const pucOk = puc === '' || parseDate(puc) !== null;
  const insOk = ins === '' || parseDate(ins) !== null;
  const canSave = yearOk && pucOk && insOk;
  const label = vehicleLabel(draft);

  async function save() {
    const next: Vehicle = { ...draft, pucExpiry: parseDate(puc) ?? '', insuranceExpiry: parseDate(ins) ?? '' };
    setSaved(true);
    const result = await onSave(next);
    if (result) setNote(NOTE[result] ?? null);
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <View style={styles.page}>
        <Text style={styles.overline}>SETTINGS</Text>
        <Text style={styles.h1}>{onDelete ? 'Vehicle details' : 'Add vehicle'}</Text>

        <View style={styles.summary}>
          <View style={styles.iconSquare}>
            <Icon name="car" size={24} color={colors.onLime} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.summaryTitle}>{label ?? 'No vehicle added'}</Text>
            <Text style={styles.summarySub}>{draft.nickname && label ? `"${draft.nickname}"` : vehicleIdLine(draft) || 'Add your car below'}</Text>
          </View>
        </View>

        <View style={styles.card}>
          <Field label="NICKNAME" value={draft.nickname} onChangeText={set('nickname')} placeholder="Daily driver" />
          <View style={styles.twoCol}>
            <Field
              label="YEAR"
              value={draft.year}
              onChangeText={set('year')}
              placeholder="2021"
              keyboardType="number-pad"
              maxLength={4}
              error={!yearOk ? 'Use a 4-digit year' : undefined}
              flex
            />
            <Field label="MAKE" value={draft.make} onChangeText={set('make')} placeholder="BMW" flex />
          </View>
          <Field label="MODEL" value={draft.model} onChangeText={set('model')} placeholder="M340i" />
          <Field
            label="CHASSIS NUMBER (OPTIONAL)"
            value={draft.chassisNumber}
            onChangeText={set('chassisNumber')}
            placeholder="As on your RC book"
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={MAX_ID_LENGTH}
            mono
          />
          <Field
            label="ENGINE NUMBER (OPTIONAL)"
            value={draft.engineNumber}
            onChangeText={set('engineNumber')}
            placeholder="As on your RC book"
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={MAX_ID_LENGTH}
            mono
          />
        </View>

        <View style={styles.card}>
          <View>
            <Text style={styles.sectionTitle}>Renewals</Text>
            <Text style={styles.sectionSub}>Optional. You'll be reminded {REMINDER_DAYS} days before each one expires.</Text>
          </View>
          <Field
            label="PUC EXPIRY (OPTIONAL)"
            value={puc}
            onChangeText={(t) => {
              touch();
              setPuc(maskDate(t));
            }}
            placeholder="DD/MM/YYYY"
            keyboardType="number-pad"
            maxLength={10}
            error={!pucOk ? 'Enter a real date as DD/MM/YYYY' : undefined}
            hint={hintFor(puc)}
            mono
          />
          <Field
            label="INSURANCE EXPIRY (OPTIONAL)"
            value={ins}
            onChangeText={(t) => {
              touch();
              setIns(maskDate(t));
            }}
            placeholder="DD/MM/YYYY"
            keyboardType="number-pad"
            maxLength={10}
            error={!insOk ? 'Enter a real date as DD/MM/YYYY' : undefined}
            hint={hintFor(ins)}
            mono
          />
        </View>

        <Pressable accessibilityRole="button" disabled={!canSave} onPress={save} style={[styles.save, !canSave && styles.saveOff]}>
          <Text style={styles.saveText}>{saved ? 'Saved ✓' : 'Save vehicle'}</Text>
        </Pressable>
        {note && <Text style={styles.noteBox}>{note}</Text>}
        {onDelete && (
          <Pressable accessibilityRole="button" onPress={onDelete} style={styles.remove}>
            <Text style={styles.removeText}>Delete this vehicle</Text>
          </Pressable>
        )}
        <Text style={styles.note}>Stored on this device only.</Text>
      </View>
    </ScrollView>
  );
}

/** Helper line under a date field once it holds a valid date. */
function hintFor(text: string): string | undefined {
  const iso = parseDate(text);
  if (!iso) return undefined;
  const days = daysUntil(iso);
  if (days === null) return undefined;
  const status = expiryStatus(iso);
  const when = describeExpiry(days);
  const sentence = when.charAt(0).toUpperCase() + when.slice(1);
  if (status === 'expired') return `${sentence}. Renew it as soon as you can.`;
  if (status === 'soon') return `${sentence}. This is due soon.`;
  return `${sentence}.`;
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    scroll: { flexGrow: 1 },
    page: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 22, gap: 14 },
    overline: { fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.4, color: c.muted },
    h1: { fontFamily: fonts.uiBold, fontSize: 30, letterSpacing: -1, color: c.text, marginBottom: 6 },

    summary: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: c.ink, borderRadius: 18, padding: 18, ...t.shadow },
    iconSquare: { width: 46, height: 46, borderRadius: 11, backgroundColor: c.lime, alignItems: 'center', justifyContent: 'center' },
    summaryTitle: { fontFamily: fonts.uiBold, fontSize: 18, letterSpacing: -0.4, color: '#fff' },
    summarySub: { fontFamily: fonts.mono, fontSize: 10, letterSpacing: 0.6, color: '#9ca094', marginTop: 3 },

    card: { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 18, padding: 16, gap: 14, ...t.shadow },
    twoCol: { flexDirection: 'row', gap: 12 },
    sectionTitle: { fontFamily: fonts.uiBold, fontSize: 16, letterSpacing: -0.3, color: c.text },
    sectionSub: { fontFamily: fonts.ui, fontSize: 12, lineHeight: 18, color: c.muted, marginTop: 2 },

    save: { backgroundColor: c.lime, borderRadius: 11, minHeight: 50, alignItems: 'center', justifyContent: 'center' },
    saveOff: { opacity: 0.45 },
    saveText: { fontFamily: fonts.uiBold, fontSize: 14, color: c.onLime },
    remove: { borderColor: c.danger, borderWidth: 1, borderRadius: 11, minHeight: 46, alignItems: 'center', justifyContent: 'center' },
    removeText: { fontFamily: fonts.uiBold, fontSize: 13, color: c.danger },
    noteBox: { fontFamily: fonts.ui, fontSize: 12, lineHeight: 18, color: c.text, backgroundColor: c.raised, borderRadius: 11, padding: 12 },
    note: { fontFamily: fonts.ui, fontSize: 11, color: c.muted, textAlign: 'center' },
  };
});