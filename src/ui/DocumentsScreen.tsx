import { useState } from 'react';
import { Alert, Image, Platform, ScrollView, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { billPhotoUri, deleteBillPhotos, pickBillPhoto, PhotoSource } from '../service/billPhotos';
import { Vehicle, vehicleIdLine, vehicleLabel } from '../storage/vehicleStore';
import { DOC_KIND_ORDER, DOC_KINDS, DocKind, MAX_DOC_PHOTOS, VehicleDocs } from '../vehicle/documents';
import { Icon } from './icons';
import { PhotoViewer } from './PhotoViewer';
import { fonts, makeStyles, useTheme } from './theme';

interface Props {
  vehicle: Vehicle | null;
  /** All saved document photos; this screen shows the active vehicle's. */
  docs: VehicleDocs;
  /** Photos save as soon as they are taken, so there is no separate Save step. */
  onAdd: (vehicleId: string, kind: DocKind, name: string) => void;
  onRemove: (vehicleId: string, kind: DocKind, name: string) => void;
  onAddVehicle: () => void;
}

/** Pictures of the car's papers, so they are at hand when asked for. */
export function DocumentsScreen({ vehicle, docs, onAdd, onRemove, onAddVehicle }: Props) {
  const styles = useStyles();
  const { urgency } = useTheme();
  const [viewing, setViewing] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  if (!vehicle) {
    return (
      <View style={styles.empty}>
        <View style={[styles.bigBubble, { backgroundColor: urgency.Informational.bg }]}>
          <Icon name="car" size={30} color={urgency.Informational.accent} />
        </View>
        <Text style={styles.h2}>Add a vehicle first</Text>
        <Text style={[styles.muted, styles.centerText]}>Documents are kept for each car.</Text>
        <Pressable style={styles.primary} onPress={onAddVehicle} accessibilityRole="button">
          <Text style={styles.primaryText}>Add vehicle</Text>
        </Pressable>
      </View>
    );
  }

  const mine = docs[vehicle.id] ?? {};

  async function add(kind: DocKind, source: PhotoSource) {
    setNote(null);
    const result = await pickBillPhoto(source);
    if (!result) return;
    if ('error' in result) {
      setNote(
        result.error === 'denied'
          ? 'Camera access is off. Turn it on in your phone settings, or choose a photo instead.'
          : "That photo couldn't be saved. Try again.",
      );
      return;
    }
    onAdd(vehicle!.id, kind, result.name);
  }

  function drop(kind: DocKind, name: string) {
    const run = () => {
      onRemove(vehicle!.id, kind, name);
      deleteBillPhotos([name]);
    };
    if (Platform.OS === 'web') return run();
    Alert.alert('Remove this photo?', 'It is deleted from this phone. This cannot be undone.', [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: run },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={styles.page}>
        <Text style={styles.overline}>{(vehicleLabel(vehicle) ?? 'YOUR VEHICLE').toUpperCase()}</Text>
        <Text style={styles.h1}>Documents</Text>
        <Text style={styles.muted}>
          Keep a picture of your papers with {vehicleIdLine(vehicle) || 'this vehicle'}. Photos stay on this phone and are not uploaded anywhere. A picture is a handy copy, not a replacement for the original where the law asks for it.
        </Text>

        {DOC_KIND_ORDER.map((kind) => {
          const photos = mine[kind] ?? [];
          const full = photos.length >= MAX_DOC_PHOTOS;
          return (
            <View key={kind} style={styles.card}>
              <Text style={styles.cardTitle}>{DOC_KINDS[kind].label}</Text>
              <Text style={styles.muted}>{photos.length === 0 ? `${DOC_KINDS[kind].hint}. Up to ${MAX_DOC_PHOTOS} photos.` : `${photos.length} of ${MAX_DOC_PHOTOS} photos`}</Text>
              {photos.length > 0 && (
                <View style={styles.thumbs}>
                  {photos.map((name) => (
                    <View key={name} style={styles.thumbWrap}>
                      <Pressable onPress={() => setViewing(name)} accessibilityRole="button" accessibilityLabel={`View ${DOC_KINDS[kind].label} photo`}>
                        <Image source={{ uri: billPhotoUri(name) }} style={styles.thumb} />
                      </Pressable>
                      <Pressable onPress={() => drop(kind, name)} accessibilityRole="button" accessibilityLabel="Remove photo" hitSlop={13} style={styles.thumbX}>
                        <Icon name="close" size={12} color="#fff" />
                      </Pressable>
                    </View>
                  ))}
                </View>
              )}
              <View style={styles.twoCol}>
                {Platform.OS !== 'web' && (
                  <Pressable accessibilityRole="button" disabled={full} onPress={() => add(kind, 'camera')} style={[styles.btn, full && styles.off]}>
                    <Text style={styles.btnText}>Take photo</Text>
                  </Pressable>
                )}
                <Pressable accessibilityRole="button" disabled={full} onPress={() => add(kind, 'library')} style={[styles.btn, full && styles.off]}>
                  <Text style={styles.btnText}>Choose photo</Text>
                </Pressable>
              </View>
            </View>
          );
        })}
        {note && <Text style={styles.warn}>{note}</Text>}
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
    empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 },
    bigBubble: { width: 64, height: 64, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
    overline: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1.4, color: c.muted },
    h1: { fontFamily: fonts.uiBold, fontSize: 30, letterSpacing: -1, color: c.text },
    h2: { fontFamily: fonts.uiBold, fontSize: 24, letterSpacing: -0.8, color: c.text },
    muted: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21, color: c.muted },
    centerText: { textAlign: 'center' },
    card: { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 18, padding: 16, gap: 10, ...t.shadow },
    cardTitle: { fontFamily: fonts.uiBold, fontSize: 17, color: c.text },
    twoCol: { flexDirection: 'row', gap: 12 },
    btn: { flex: 1, borderColor: c.line, borderWidth: 1, borderRadius: 11, minHeight: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: c.raised },
    btnText: { fontFamily: fonts.uiBold, fontSize: 15, color: c.text },
    off: { opacity: 0.4 },
    warn: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21, color: c.danger },
    thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
    thumbWrap: { position: 'relative' },
    thumb: { width: 76, height: 76, borderRadius: 10, backgroundColor: c.line },
    thumbX: { position: 'absolute', top: -6, right: -6, width: 22, height: 22, borderRadius: 11, backgroundColor: '#222', alignItems: 'center', justifyContent: 'center' },
    primary: { backgroundColor: c.ink, borderRadius: 11, minHeight: 50, paddingHorizontal: 28, alignItems: 'center', justifyContent: 'center' },
    primaryText: { fontFamily: fonts.uiBold, fontSize: 16, color: c.lime },
  } as const;
});
