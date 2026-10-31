import { ScrollView, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { Garage } from '../storage/garage';
import { Vehicle, vehicleIdLine, vehicleLabel } from '../storage/vehicleStore';
import { Icon } from './icons';
import { fonts, makeStyles, useTheme } from './theme';

interface Props {
  garage: Garage;
  onEdit: (v: Vehicle) => void;
  onAdd: () => void;
  onMakeActive: (id: string) => void;
}

/** Settings page listing every saved vehicle: open one to edit it, switch the active one, or add another. */
export function VehiclesScreen({ garage, onEdit, onAdd, onMakeActive }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={styles.page}>
        <Text style={styles.overline}>SETTINGS</Text>
        <Text style={styles.h1}>Vehicles</Text>

        {garage.vehicles.length === 0 && <Text style={styles.empty}>No vehicles yet. Add your car to keep its scans and renewal dates together.</Text>}

        {garage.vehicles.map((v) => {
          const active = v.id === garage.activeId;
          return (
            <View key={v.id} style={[styles.card, active && styles.cardOn]}>
              <Pressable onPress={() => onEdit(v)} accessibilityRole="button" style={styles.row}>
                <View style={styles.icon}>
                  <Icon name="car" size={20} color={colors.lime} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>{vehicleLabel(v) ?? 'Unnamed vehicle'}</Text>
                  <Text style={styles.sub} numberOfLines={1}>
                    {[v.nickname && vehicleLabel(v) !== v.nickname ? `"${v.nickname}"` : '', vehicleIdLine(v)].filter(Boolean).join(' · ') || 'Tap to add details'}
                  </Text>
                </View>
                {active ? (
                  <View style={styles.pill}>
                    <Text style={styles.pillText}>ACTIVE</Text>
                  </View>
                ) : (
                  <Icon name="chevron" size={16} color={colors.muted} />
                )}
              </Pressable>
              {!active && (
                <Pressable onPress={() => onMakeActive(v.id)} accessibilityRole="button" style={styles.useBtn}>
                  <Text style={styles.useText}>Make active</Text>
                </Pressable>
              )}
            </View>
          );
        })}

        <Pressable onPress={onAdd} accessibilityRole="button" style={styles.add}>
          <Text style={styles.addText}>+ Add vehicle</Text>
        </Pressable>
        <Text style={styles.note}>The active vehicle is the one shown on Home and used for new scans. Renewal reminders cover every vehicle.</Text>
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
    h1: { fontFamily: fonts.uiBold, fontSize: 30, letterSpacing: -1, color: c.text, marginBottom: 6 },
    empty: { fontFamily: fonts.ui, fontSize: 13, lineHeight: 20, color: c.muted },

    card: { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
    cardOn: { borderColor: c.lime },
    row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14 },
    icon: { width: 44, height: 44, borderRadius: 11, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' },
    title: { fontFamily: fonts.uiBold, fontSize: 15, color: c.text },
    sub: { fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.4, color: c.muted, marginTop: 3 },
    pill: { backgroundColor: c.lime, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
    pillText: { fontFamily: fonts.mono, fontSize: 11, letterSpacing: 0.8, color: c.onLime },
    useBtn: { borderTopWidth: 1, borderTopColor: c.line, paddingVertical: 11, alignItems: 'center' },
    useText: { fontFamily: fonts.uiBold, fontSize: 12, color: c.text },

    add: { borderColor: c.text, borderWidth: 1, borderRadius: 11, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
    addText: { fontFamily: fonts.uiBold, fontSize: 14, color: c.text },
    note: { fontFamily: fonts.ui, fontSize: 11, lineHeight: 17, color: c.muted, textAlign: 'center' },
  };
});
