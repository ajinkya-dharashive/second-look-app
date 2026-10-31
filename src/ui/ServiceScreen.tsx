import { useEffect, useRef, useState } from 'react';
import { Alert, Image, Platform, ScrollView, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { formatDate, maskDate, parseDate } from '../reminders/expiry';
import { SyncResult } from '../reminders/notifications';
import { billPhotoUri, deleteBillPhotos, pickBillPhoto, PhotoSource } from '../service/billPhotos';
import {
  addPhoto,
  costTotal,
  dueServices,
  formatKm,
  MAX_PHOTOS,
  parseAmount,
  parseKm,
  partsAge,
  removePhoto,
  SERVICE_KIND_ORDER,
  SERVICE_KINDS,
  ServiceEntry,
  ServiceKind,
  suggestNext,
} from '../service/serviceLog';
import { newEntryId } from '../storage/serviceStore';
import { Vehicle, vehicleLabel } from '../storage/vehicleStore';
import { DateField } from './DateField';
import { Field } from './Field';
import { Icon } from './icons';
import { PhotoViewer } from './PhotoViewer';
import { fonts, makeStyles, useTheme } from './theme';

interface Props {
  vehicle: Vehicle | null;
  /** This vehicle's jobs, newest first. */
  entries: ServiceEntry[];
  /** Resolves with how the reminders ended up, so the screen can say so. */
  onAdd: (entry: ServiceEntry) => Promise<SyncResult | void> | void;
  onRemove: (id: string) => void;
  onAddVehicle: () => void;
}

const NOTE: Partial<Record<SyncResult, string>> = {
  scheduled: "Saved. You'll be reminded 15 days before a job is due.",
  denied: "Notifications are turned off for this app. You'll still see due jobs on Home.",
  unavailable: "This version of the app can't send notifications yet. You'll still see due jobs on Home.",
};

const isoToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

export function ServiceScreen({ vehicle, entries, onAdd, onRemove, onAddVehicle }: Props) {
  const styles = useStyles();
  const { colors, urgency } = useTheme();
  const [kind, setKind] = useState<ServiceKind>('oil');
  const [date, setDate] = useState(() => formatDate(isoToday()));
  const [km, setKm] = useState('');
  const [cost, setCost] = useState('');
  const [notes, setNotes] = useState('');
  // What the owner typed for the next job; null means "use the suggestion for this kind".
  const [nextDateEdit, setNextDateEdit] = useState<string | null>(null);
  const [nextKmEdit, setNextKmEdit] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // Bill photos picked for the job being logged, and the one open full screen.
  const [photos, setPhotos] = useState<string[]>([]);
  const [photoNote, setPhotoNote] = useState<string | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  // Photos not yet saved with a job are deleted if the owner leaves without saving.
  const unsaved = useRef<string[]>([]);
  useEffect(() => {
    unsaved.current = photos;
  }, [photos]);
  useEffect(() => () => deleteBillPhotos(unsaved.current), []);

  if (!vehicle) {
    return (
      <View style={styles.empty}>
        <View style={[styles.bigBubble, { backgroundColor: urgency.Informational.bg }]}>
          <Icon name="car" size={30} color={urgency.Informational.accent} />
        </View>
        <Text style={styles.h2}>Add a vehicle first</Text>
        <Text style={[styles.muted, styles.centerText]}>The service log keeps a record for each car.</Text>
        <Pressable style={styles.primary} onPress={onAddVehicle} accessibilityRole="button">
          <Text style={styles.primaryText}>Add vehicle</Text>
        </Pressable>
      </View>
    );
  }

  const odometer = parseKm(vehicle.odometerKm);
  const due = dueServices(entries, odometer);
  const ages = partsAge(entries);

  const dateIso = parseDate(date);
  const kmValue = km === '' ? null : parseKm(km);
  const suggestion = suggestNext(kind, dateIso ?? '', kmValue);
  const nextDate = nextDateEdit ?? formatDate(suggestion.nextDueDate);
  const nextKm = nextKmEdit ?? (suggestion.nextDueKm === null ? '' : String(suggestion.nextDueKm));

  const dateOk = dateIso !== null;
  const kmOk = km === '' || kmValue !== null;
  const costOk = cost === '' || parseAmount(cost) !== null;
  const nextDateOk = nextDate === '' || parseDate(nextDate) !== null;
  const nextKmOk = nextKm === '' || parseKm(nextKm) !== null;
  const canSave = dateOk && kmOk && costOk && nextDateOk && nextKmOk;

  const touch = () => {
    setSaved(false);
    setNote(null);
  };

  async function save() {
    if (!dateIso) return;
    const entry: ServiceEntry = {
      id: newEntryId(),
      vehicleId: vehicle!.id,
      kind,
      date: dateIso,
      odometerKm: kmValue,
      cost: cost === '' ? null : parseAmount(cost),
      notes: notes.trim(),
      nextDueDate: parseDate(nextDate) ?? '',
      nextDueKm: nextKm === '' ? null : parseKm(nextKm),
      photos,
    };
    setSaved(true);
    setPhotos([]);
    setPhotoNote(null);
    setKm('');
    setCost('');
    setNotes('');
    setNextDateEdit(null);
    setNextKmEdit(null);
    const result = await onAdd(entry);
    if (result) setNote(NOTE[result] ?? null);
  }

  async function addBillPhoto(source: PhotoSource) {
    touch();
    setPhotoNote(null);
    const result = await pickBillPhoto(source);
    if (!result) return;
    if ('error' in result) {
      setPhotoNote(
        result.error === 'denied'
          ? 'Camera access is off. Turn it on in your phone settings, or choose a photo instead.'
          : "That photo couldn't be saved. Try again.",
      );
      return;
    }
    setPhotos((p) => addPhoto(p, result.name));
  }

  function dropPhoto(name: string) {
    setPhotos((p) => removePhoto(p, name));
    deleteBillPhotos([name]);
  }

  function confirmRemove(e: ServiceEntry) {
    const run = () => onRemove(e.id);
    if (Platform.OS === 'web') return run();
    Alert.alert('Remove this job?', `${SERVICE_KINDS[e.kind].label}, ${formatDate(e.date)}. This cannot be undone.`, [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: run },
    ]);
  }

  const total = costTotal(entries);

  return (
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <View style={styles.page}>
        <Text style={styles.overline}>{(vehicleLabel(vehicle) ?? 'YOUR VEHICLE').toUpperCase()}</Text>
        <Text style={styles.h1}>Service log</Text>
        <Text style={styles.muted}>
          {odometer === null ? 'Add the odometer in Vehicle details so distance reminders work.' : `Odometer: ${formatKm(odometer)}`}
        </Text>

        {due.length > 0 && (
          <View style={styles.panel}>
            <Text style={styles.panelHead}>Coming up</Text>
            {due.map((d) => {
              const u = urgency[d.status === 'overdue' ? 'Critical' : 'Moderate'];
              return (
                <View key={d.entry.id} style={styles.row}>
                  <View style={[styles.bubble, { backgroundColor: u.bg }]}>
                    <Icon name="clock" size={20} color={u.accent} />
                  </View>
                  <View style={styles.rowMain}>
                    <Text style={styles.rowTitle}>{d.label}</Text>
                    <Text style={styles.rowSub}>{d.detail}</Text>
                  </View>
                  <View style={[styles.pill, { backgroundColor: u.bg }]}>
                    <Text style={[styles.pillText, { color: u.fg }]}>{d.status === 'overdue' ? 'OVERDUE' : 'DUE SOON'}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        <View style={styles.panel}>
          <Text style={styles.panelHead}>Tyres and battery age</Text>
          {ages.length === 0 && <Text style={styles.muted}>Log a Tyres or Battery job with the date it was fitted to see how old it is.</Text>}
          {ages.map((a) => {
            const u = urgency[a.status === 'old' ? 'Critical' : a.status === 'watch' ? 'Moderate' : 'Low'];
            return (
              <View key={a.kind} style={styles.row}>
                <View style={[styles.bubble, { backgroundColor: u.bg }]}>
                  <Icon name={a.kind === 'battery' ? 'battery' : 'gauge'} size={20} color={u.accent} />
                </View>
                <View style={styles.rowMain}>
                  <Text style={styles.rowTitle}>{a.label}</Text>
                  <Text style={styles.rowSub}>
                    {a.text}, fitted {formatDate(a.fitted)}
                  </Text>
                </View>
                {a.status !== 'ok' && (
                  <View style={[styles.pill, { backgroundColor: u.bg }]}>
                    <Text style={[styles.pillText, { color: u.fg }]}>{a.status === 'old' ? 'GETTING OLD' : 'AGEING'}</Text>
                  </View>
                )}
              </View>
            );
          })}
        </View>

        <View style={styles.card}>
          <Text style={styles.panelHead}>Log a job</Text>
          <View style={styles.chips}>
            {SERVICE_KIND_ORDER.map((k) => (
              <Pressable hitSlop={2}
                key={k}
                onPress={() => {
                  touch();
                  setKind(k);
                  setNextDateEdit(null);
                  setNextKmEdit(null);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: kind === k }}
                style={[styles.chip, kind === k && styles.chipOn]}
              >
                <Text style={[styles.chipText, kind === k && styles.chipTextOn]}>{SERVICE_KINDS[k].label}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.twoCol}>
            <DateField
              label="DATE DONE"
              required
              max={new Date()}
              value={date}
              onChangeText={(t) => {
                touch();
                setDate(maskDate(t));
              }}
              error={!dateOk ? 'Enter a real date as DD/MM/YYYY' : undefined}
              flex
            />
            <Field
              label="ODOMETER, KM"
              value={km}
              onChangeText={(t) => {
                touch();
                setKm(t);
                setNextKmEdit(null);
              }}
              placeholder={odometer === null ? '45200' : String(odometer)}
              keyboardType="number-pad"
              maxLength={9}
              error={!kmOk ? 'Whole kilometres' : undefined}
              mono
              flex
            />
          </View>
          <View style={styles.twoCol}>
            <Field
              label="COST"
              value={cost}
              onChangeText={(t) => {
                touch();
                setCost(t);
              }}
              placeholder="2500"
              keyboardType="decimal-pad"
              error={!costOk ? 'Use a number, like 2500.50' : undefined}
              mono
              flex
            />
            <Field
              label="NOTES"
              value={notes}
              onChangeText={(t) => {
                touch();
                setNotes(t);
              }}
              placeholder="Garage or part"
              maxLength={120}
              flex
            />
          </View>
          <Text style={styles.muted}>Next time (filled in from the usual gap; change it if you like):</Text>
          <View style={styles.twoCol}>
            <DateField
              label="NEXT DUE DATE"
              value={nextDate}
              onChangeText={(t) => {
                touch();
                setNextDateEdit(maskDate(t));
              }}
              error={!nextDateOk ? 'Enter a real date' : undefined}
              flex
            />
            <Field
              label="NEXT DUE AT, KM"
              value={nextKm}
              onChangeText={(t) => {
                touch();
                setNextKmEdit(t);
              }}
              placeholder="55200"
              keyboardType="number-pad"
              maxLength={9}
              error={!nextKmOk ? 'Whole kilometres' : undefined}
              mono
              flex
            />
          </View>
          <View style={styles.photoBox}>
            <Text style={styles.photoHead}>BILL PHOTOS</Text>
            <Text style={styles.muted}>Keep a picture of the bill with this job. Up to {MAX_PHOTOS}. Photos stay on this phone.</Text>
            {photos.length > 0 && (
              <View style={styles.thumbs}>
                {photos.map((name) => (
                  <View key={name} style={styles.thumbWrap}>
                    <Pressable onPress={() => setViewing(name)} accessibilityRole="button" accessibilityLabel="View bill photo">
                      <Image source={{ uri: billPhotoUri(name) }} style={styles.thumb} />
                    </Pressable>
                    <Pressable onPress={() => dropPhoto(name)} accessibilityRole="button" accessibilityLabel="Remove photo" hitSlop={13} style={styles.thumbX}>
                      <Icon name="close" size={12} color="#fff" />
                    </Pressable>
                  </View>
                ))}
              </View>
            )}
            <View style={styles.twoCol}>
              {Platform.OS !== 'web' && (
                <Pressable accessibilityRole="button" disabled={photos.length >= MAX_PHOTOS} onPress={() => addBillPhoto('camera')} style={[styles.photoBtn, photos.length >= MAX_PHOTOS && styles.saveOff]}>
                  <Text style={styles.photoBtnText}>Take photo</Text>
                </Pressable>
              )}
              <Pressable accessibilityRole="button" disabled={photos.length >= MAX_PHOTOS} onPress={() => addBillPhoto('library')} style={[styles.photoBtn, photos.length >= MAX_PHOTOS && styles.saveOff]}>
                <Text style={styles.photoBtnText}>Choose photo</Text>
              </Pressable>
            </View>
            {photoNote && <Text style={styles.photoWarn}>{photoNote}</Text>}
          </View>
          <Pressable accessibilityRole="button" disabled={!canSave} onPress={save} style={[styles.save, !canSave && styles.saveOff]}>
            <Text style={styles.saveText}>{saved ? 'Saved ✓' : 'Save job'}</Text>
          </Pressable>
          {note && <Text style={styles.noteBox}>{note}</Text>}
        </View>

        <View style={styles.panel}>
          <View style={styles.listHead}>
            <Text style={styles.panelHead}>Past jobs</Text>
            {total > 0 && <Text style={styles.muted}>Spent: {money(total)}</Text>}
          </View>
          {entries.length === 0 && <Text style={styles.muted}>Nothing logged yet. Your jobs will show here.</Text>}
          {entries.map((e) => (
            <View key={e.id} style={styles.row}>
              <View style={styles.rowMain}>
                <Text style={styles.rowTitle}>{SERVICE_KINDS[e.kind].label}</Text>
                <Text style={styles.rowSub}>
                  {formatDate(e.date)}
                  {e.odometerKm !== null ? ` · ${formatKm(e.odometerKm)}` : ''}
                  {e.cost !== null ? ` · ${money(e.cost)}` : ''}
                </Text>
                {!!e.notes && <Text style={styles.rowSub}>{e.notes}</Text>}
                {e.photos.length > 0 && (
                  <View style={styles.thumbs}>
                    {e.photos.map((name) => (
                      <Pressable key={name} onPress={() => setViewing(name)} accessibilityRole="button" accessibilityLabel="View bill photo">
                        <Image source={{ uri: billPhotoUri(name) }} style={styles.thumbSmall} />
                      </Pressable>
                    ))}
                  </View>
                )}
                {(!!e.nextDueDate || e.nextDueKm !== null) && (
                  <Text style={styles.rowSub}>
                    Next: {[e.nextDueDate ? formatDate(e.nextDueDate) : '', e.nextDueKm !== null ? formatKm(e.nextDueKm) : ''].filter(Boolean).join(' or ')}
                  </Text>
                )}
              </View>
              <Pressable onPress={() => confirmRemove(e)} accessibilityRole="button" accessibilityLabel="Remove this job" hitSlop={15}>
                <Icon name="close" size={18} color={colors.muted} />
              </Pressable>
            </View>
          ))}
        </View>
        <Text style={styles.footNote}>Stored on this device only.</Text>
      </View>
      <PhotoViewer name={viewing} onClose={() => setViewing(null)} />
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
    h2: { fontFamily: fonts.uiBold, fontSize: 24, letterSpacing: -0.8, color: c.text },
    muted: { fontFamily: fonts.ui, fontSize: 12, lineHeight: 18, color: c.muted },
    centerText: { textAlign: 'center' },

    card: { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 18, padding: 16, gap: 14, ...t.shadow },
    panel: { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 18, padding: 12, gap: 8, ...t.shadow },
    panelHead: { fontFamily: fonts.uiBold, fontSize: 14, color: c.text, paddingHorizontal: 4 },
    listHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: 4 },
    twoCol: { flexDirection: 'row', gap: 12 },

    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: { borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, minHeight: 44, justifyContent: 'center' },
    chipOn: { backgroundColor: c.lime, borderColor: c.lime },
    chipText: { fontFamily: fonts.mono, fontSize: 11, color: c.text },
    chipTextOn: { color: c.onLime },

    row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.raised, borderRadius: 12, padding: 12 },
    bubble: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    rowMain: { flex: 1, gap: 2 },
    rowTitle: { fontFamily: fonts.uiBold, fontSize: 13, color: c.text },
    rowSub: { fontFamily: fonts.ui, fontSize: 11, color: c.muted },
    pill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
    pillText: { fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8 },

    save: { backgroundColor: c.lime, borderRadius: 11, minHeight: 50, alignItems: 'center', justifyContent: 'center' },
    saveOff: { opacity: 0.45 },
    photoBox: { gap: 10, backgroundColor: c.raised, borderRadius: 12, padding: 12 },
    photoHead: { fontFamily: fonts.mono, fontSize: 11, letterSpacing: 1, color: c.muted },
    photoBtn: { flex: 1, borderColor: c.line, borderWidth: 1, borderRadius: 11, minHeight: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface },
    photoBtnText: { fontFamily: fonts.uiBold, fontSize: 13, color: c.text },
    photoWarn: { fontFamily: fonts.ui, fontSize: 12, lineHeight: 18, color: c.danger },
    thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
    thumbWrap: { position: 'relative' },
    thumb: { width: 76, height: 76, borderRadius: 10, backgroundColor: c.line },
    thumbSmall: { width: 52, height: 52, borderRadius: 8, backgroundColor: c.line },
    thumbX: { position: 'absolute', top: -6, right: -6, width: 22, height: 22, borderRadius: 11, backgroundColor: '#222', alignItems: 'center', justifyContent: 'center' },
    saveText: { fontFamily: fonts.uiBold, fontSize: 14, color: c.onLime },
    noteBox: { fontFamily: fonts.ui, fontSize: 12, lineHeight: 18, color: c.text, backgroundColor: c.raised, borderRadius: 11, padding: 12 },
    footNote: { fontFamily: fonts.ui, fontSize: 11, color: c.muted, textAlign: 'center' },

    empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
    bigBubble: { width: 64, height: 64, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
    primary: { backgroundColor: c.ink, borderRadius: 11, minHeight: 50, paddingHorizontal: 32, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
    primaryText: { fontFamily: fonts.uiBold, fontSize: 14, color: c.lime },
  };
});
