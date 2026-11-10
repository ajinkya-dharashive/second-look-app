import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { Linking, ScrollView, Switch, Text, View } from 'react-native';
import { loadChecks } from '../storage/checkStore';
import { decodeVin } from '../vehicle/vinDecode';
import { fieldsFilled, mergeVinIntoVehicle, peekPendingVin, takePendingVin } from '../vehicle/vinFill';
import { decodeOnline, loadOnlineEnabled, ONLINE_LABEL, saveOnlineEnabled } from '../vehicle/vinOnline';
import { Pressable } from './Pressable';
import { DeleteButton } from './IconButton';
import { daysUntil, describeExpiry, expiryStatus, formatDate, maskDate, parseDate, REMINDER_DAYS } from '../reminders/expiry';
import { SyncResult } from '../reminders/notifications';
import { formatKm, parseKm } from '../service/serviceLog';
import { CHALLAN_STATUS_LABEL, CHECKS_PRIVACY, lastNoted, VEHICLE_CHECKS, VehicleCheck } from '../vehicle/checks';
import {
  cleanId,
  cleanRegistration,
  isValidRegistration,
  MAX_ID_LENGTH,
  Vehicle,
  vehicleIdLine,
  vehicleLabel,
} from '../storage/vehicleStore';
import { DateField } from './DateField';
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

const isoToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const NOTE: Partial<Record<SyncResult, string>> = {
  scheduled: `Reminders are set. You'll be notified ${REMINDER_DAYS} days before each expiry.`,
  denied: "Notifications are turned off for this app. You'll still see due renewals on Home.",
  unavailable: "This version of the app can't send notifications yet. You'll still see due renewals on Home.",
};

export function VehicleScreen({ vehicle, onSave, onDelete }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  // A VIN the owner sent from the check result with "Use for my vehicle" fills the empty fields as the form opens.
  const [start] = useState(() => {
    const p = peekPendingVin();
    if (!p) return { draft: vehicle, note: null as string | null };
    const next = mergeVinIntoVehicle(vehicle, p.info, p.extras);
    const names = fieldsFilled(vehicle, next);
    return {
      draft: next,
      note: names.length ? `Filled from the VIN: ${names.join(', ')}. Tap Save vehicle to keep it.` : 'Nothing to fill. Those fields already have something in them.',
    };
  });
  const [draft, setDraft] = useState(start.draft);
  const [puc, setPuc] = useState(formatDate(vehicle.pucExpiry));
  const [ins, setIns] = useState(formatDate(vehicle.insuranceExpiry));
  const [saved, setSaved] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [checkNote, setCheckNote] = useState<string | null>(null);
  const [onlineOn, setOnlineOn] = useState(false);
  const [vinNote, setVinNote] = useState<string | null>(start.note);
  const [vinBusy, setVinBusy] = useState(false);

  useEffect(() => {
    loadOnlineEnabled().then(setOnlineOn);
    takePendingVin(); // used above; clear it so it is not applied twice
  }, []);

  async function fillFromVin() {
    setVinBusy(true);
    try {
      let info = decodeVin(draft.chassisNumber);
      if (!info?.valid) {
        // Nothing usable typed: use the VIN the last full check read.
        const last = (await loadChecks()).find((c) => c.kind === 'full' && decodeVin(c.result.vin)?.valid);
        info = last && last.kind === 'full' ? decodeVin(last.result.vin) : null;
      }
      if (!info?.valid) {
        setVinNote(draft.chassisNumber ? 'That is not a full VIN yet. It has 17 letters and digits, with no I, O or Q.' : 'Type the chassis number first, or run a Full check so the car can tell us.');
        return;
      }
      const online = await decodeOnline(info, onlineOn);
      const next = mergeVinIntoVehicle(draft, online ?? info, { model: online?.model });
      const names = fieldsFilled(draft, next);
      touch();
      setDraft(next);
      setVinNote(
        names.length
          ? `Filled from the VIN: ${names.join(', ')}.${info.check === 'unverified' ? ' This VIN did not pass its check digit, which is normal for many cars. Please check the details.' : ''}`
          : 'Nothing to fill. Those fields already have something in them.',
      );
    } finally {
      setVinBusy(false);
    }
  }

  // Start from the saved vehicle again whenever it changes.
  const [seen, setSeen] = useState(vehicle);
  if (vehicle !== seen) {
    setSeen(vehicle);
    setDraft(vehicle);
    setPuc(formatDate(vehicle.pucExpiry));
    setIns(formatDate(vehicle.insuranceExpiry));
  }

  const touch = () => {
    setSaved(false);
    setNote(null);
  };

  const set = (k: keyof Vehicle) => (text: string) => {
    touch();
    setDraft((d) => ({
      ...d,
      [k]: k === 'chassisNumber' || k === 'engineNumber' ? cleanId(text) : k === 'registrationNumber' ? cleanRegistration(text) : text,
    }));
  };

  const yearOk = draft.year === '' || /^(19|20)\d{2}$/.test(draft.year);
  const pucOk = puc === '' || parseDate(puc) !== null;
  const insOk = ins === '' || parseDate(ins) !== null;
  const kmOk = draft.odometerKm === '' || parseKm(draft.odometerKm) !== null;
  const regTyped = draft.registrationNumber !== '';
  const regOk = isValidRegistration(draft.registrationNumber);
  const canSave = regOk && yearOk && pucOk && insOk && kmOk;
  const label = vehicleLabel(draft);

  async function runCheck(c: VehicleCheck) {
    try {
      await Clipboard.setStringAsync(draft.registrationNumber);
      setCheckNote(`Copied ${draft.registrationNumber}.${c.url ? ' Opening the official site, paste it there.' : ''}`);
      if (c.url) await Linking.openURL(c.url);
    } catch {
      setCheckNote("That didn't work. You can type your number in yourself.");
    }
  }

  async function save() {
    const km = parseKm(draft.odometerKm);
    const next: Vehicle = {
      ...draft,
      nickname: draft.nickname.trim(),
      make: draft.make.trim(),
      model: draft.model.trim(),
      year: draft.year.trim(),
      chassisNumber: draft.chassisNumber.trim(),
      engineNumber: draft.engineNumber.trim(),
      fastagBalance: draft.fastagBalance.trim(),
      pucExpiry: parseDate(puc) ?? '',
      insuranceExpiry: parseDate(ins) ?? '',
      odometerKm: km === null ? '' : String(km),
    };
    setSaved(true);
    const result = await onSave(next);
    if (result) setNote(NOTE[result] ?? null);
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <View style={styles.page}>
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
          <Field
            label="REGISTRATION NUMBER"
            required
            value={draft.registrationNumber}
            onChangeText={set('registrationNumber')}
            placeholder="MH12AB1234"
            autoCapitalize="characters"
            autoCorrect={false}
            autoFocus={!onDelete}
            // No maxLength: it would count spaces in pasted text ("MH 12 AB 1234") before cleaning drops them. cleanRegistration caps it.
            error={regTyped && !regOk ? 'Enter it like MH12AB1234' : undefined}
            hint={!regTyped ? 'It is on your number plate and registration certificate.' : undefined}
            mono
          />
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
            label="ODOMETER, KM"
            value={draft.odometerKm}
            onChangeText={set('odometerKm')}
            placeholder="45200"
            keyboardType="number-pad"
            maxLength={9}
            error={!kmOk ? 'Use whole kilometres, like 45200' : undefined}
            hint={parseKm(draft.odometerKm) !== null ? `${formatKm(parseKm(draft.odometerKm)!)}. Update it now and then so service reminders stay right.` : 'Most cars do not report this to the scanner, so type it in.'}
            mono
          />
          <Field
            label="CHASSIS NUMBER"
            value={draft.chassisNumber}
            onChangeText={set('chassisNumber')}
            placeholder="As on your RC book"
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={MAX_ID_LENGTH}
            mono
          />
          <Pressable accessibilityRole="button" disabled={vinBusy} onPress={fillFromVin} style={[styles.checkBtn, vinBusy && styles.saveOff]}>
            <Text style={styles.checkBtnText}>{vinBusy ? 'Looking up...' : 'Fill from VIN'}</Text>
          </Pressable>
          <View style={styles.switchRow}>
            <Text style={[styles.sectionSub, { flex: 1 }]}>{ONLINE_LABEL}</Text>
            <Switch
              accessibilityLabel="Look up model and engine online"
              value={onlineOn}
              onValueChange={(on) => {
                setOnlineOn(on);
                saveOnlineEnabled(on);
              }}
            />
          </View>
          {vinNote && <Text style={styles.noteBox}>{vinNote}</Text>}
          <Field
            label="ENGINE NUMBER"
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
            <Text style={styles.sectionSub}>You&apos;ll be reminded {REMINDER_DAYS} days before each one expires.</Text>
          </View>
          <DateField
            label="PUC EXPIRY"
            value={puc}
            onChangeText={(t) => {
              touch();
              setPuc(maskDate(t));
            }}
            error={!pucOk ? 'Enter a real date as DD/MM/YYYY' : undefined}
            hint={hintFor(puc)}
          />
          <DateField
            label="INSURANCE EXPIRY"
            value={ins}
            onChangeText={(t) => {
              touch();
              setIns(maskDate(t));
            }}
            error={!insOk ? 'Enter a real date as DD/MM/YYYY' : undefined}
            hint={hintFor(ins)}
          />
        </View>

        {onDelete && (
          <View style={styles.card}>
            <View>
              <Text style={styles.sectionTitle}>Checks</Text>
              <Text style={styles.sectionSub}>{CHECKS_PRIVACY}</Text>
            </View>
            {VEHICLE_CHECKS.map((c) => (
              <View key={c.id} style={styles.checkRow}>
                <Text style={styles.checkTitle}>{c.title}</Text>
                <Text style={styles.sectionSub}>{c.help}</Text>
                <Pressable accessibilityRole="button" disabled={!regOk} onPress={() => runCheck(c)} style={[styles.checkBtn, !regOk && styles.saveOff]}>
                  <Text style={styles.checkBtnText}>{c.action}</Text>
                </Pressable>
                {c.id === 'fastag' && (
                  <Field
                    label="BALANCE YOU FOUND"
                    value={draft.fastagBalance}
                    onChangeText={(t) => {
                      touch();
                      setDraft((d) => ({ ...d, fastagBalance: t.slice(0, 20), fastagChecked: t ? isoToday() : '' }));
                    }}
                    placeholder="₹ 450"
                    maxLength={20}
                    hint={lastNoted(draft.fastagBalance, formatDate(draft.fastagChecked)) ?? undefined}
                  />
                )}
                {c.id === 'challan' && (
                  <View style={styles.chips}>
                    {(['none', 'pending'] as const).map((st) => (
                      <Pressable hitSlop={2}
                        key={st}
                        accessibilityRole="button"
                        accessibilityState={{ selected: draft.challanStatus === st }}
                        onPress={() => {
                          touch();
                          setDraft((d) => (d.challanStatus === st ? { ...d, challanStatus: '', challanChecked: '' } : { ...d, challanStatus: st, challanChecked: isoToday() }));
                        }}
                        style={[styles.chip, draft.challanStatus === st && styles.chipOn]}
                      >
                        <Text style={[styles.chipText, draft.challanStatus === st && styles.chipTextOn]}>{CHALLAN_STATUS_LABEL[st]}</Text>
                      </Pressable>
                    ))}
                  </View>
                )}
                {c.id === 'challan' && draft.challanStatus !== '' && <Text style={styles.sectionSub}>{`Last noted: ${CHALLAN_STATUS_LABEL[draft.challanStatus]} on ${formatDate(draft.challanChecked)}`}</Text>}
              </View>
            ))}
            {checkNote && <Text style={styles.noteBox}>{checkNote}</Text>}
            <Text style={styles.sectionSub}>Notes are saved with Save vehicle below.</Text>
          </View>
        )}

        <Pressable accessibilityRole="button" disabled={!canSave} onPress={save} style={[styles.save, !canSave && styles.saveOff]}>
          <Text style={styles.saveText}>{saved ? 'Saved ✓' : 'Save vehicle'}</Text>
        </Pressable>
        {note && <Text style={styles.noteBox}>{note}</Text>}
        {onDelete && (
          <View style={{ alignItems: 'flex-end' }}>
            <DeleteButton label="Delete this vehicle" onPress={onDelete} />
          </View>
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
    overline: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1.4, color: c.muted },
    h1: { fontFamily: fonts.uiBold, fontSize: 30, letterSpacing: -1, color: c.text, marginBottom: 6 },

    summary: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: c.ink, borderRadius: 18, padding: 18, ...t.shadow },
    iconSquare: { width: 46, height: 46, borderRadius: 11, backgroundColor: c.lime, alignItems: 'center', justifyContent: 'center' },
    summaryTitle: { fontFamily: fonts.uiBold, fontSize: 18, letterSpacing: -0.4, color: '#fff' },
    summarySub: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.6, color: '#9ca094', marginTop: 3 },

    card: { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 18, padding: 16, gap: 14, ...t.shadow },
    twoCol: { flexDirection: 'row', gap: 12 },
    sectionTitle: { fontFamily: fonts.uiBold, fontSize: 17, letterSpacing: -0.3, color: c.text },
    sectionSub: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21, color: c.muted, marginTop: 2 },

    checkRow: { gap: 8, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 12 },
    checkTitle: { fontFamily: fonts.uiBold, fontSize: 16, color: c.text },
    checkBtn: { borderColor: c.line, borderWidth: 1, borderRadius: 11, minHeight: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: c.raised },
    checkBtnText: { fontFamily: fonts.uiBold, fontSize: 15, color: c.text },
    switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: { borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, minHeight: 44, justifyContent: 'center' },
    chipOn: { backgroundColor: c.lime, borderColor: c.lime },
    chipText: { fontFamily: fonts.mono, fontSize: 12, color: c.text },
    chipTextOn: { color: c.onLime },
    save: { backgroundColor: c.lime, borderRadius: 11, minHeight: 50, alignItems: 'center', justifyContent: 'center' },
    saveOff: { opacity: 0.45 },
    saveText: { fontFamily: fonts.uiBold, fontSize: 16, color: c.onLime },
    remove: { borderColor: c.danger, borderWidth: 1, borderRadius: 11, minHeight: 46, alignItems: 'center', justifyContent: 'center' },
    removeText: { fontFamily: fonts.uiBold, fontSize: 15, color: c.danger },
    noteBox: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21, color: c.text, backgroundColor: c.raised, borderRadius: 11, padding: 12 },
    note: { fontFamily: fonts.ui, fontSize: 12, color: c.muted, textAlign: 'center' },
  };
});