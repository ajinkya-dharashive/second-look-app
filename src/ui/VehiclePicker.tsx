import { Modal, Pressable, Text, View } from 'react-native';
import { Garage } from '../storage/garage';
import { vehicleIdLine, vehicleLabel } from '../storage/vehicleStore';
import { Icon } from './icons';
import { fonts, makeStyles, useTheme } from './theme';

interface Props {
  visible: boolean;
  garage: Garage;
  onPick: (id: string) => void;
  onManage: () => void;
  onClose: () => void;
}

/** Dialog opened from Home's vehicle chip: choose which vehicle is active, or go manage them. */
export function VehiclePicker({ visible, garage, onPick, onManage, onClose }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close vehicle list">
        <Pressable style={styles.card} onPress={() => {}} accessibilityViewIsModal>
          <Text style={styles.title}>Choose vehicle</Text>
          {garage.vehicles.map((v) => {
            const on = v.id === garage.activeId;
            return (
              <Pressable
                key={v.id}
                onPress={() => onPick(v.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                style={[styles.row, on && styles.rowOn]}
              >
                <View style={styles.icon}>
                  <Icon name="car" size={18} color={colors.lime} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>{vehicleLabel(v) ?? 'Unnamed vehicle'}</Text>
                  {!!vehicleIdLine(v) && <Text style={styles.sub}>{vehicleIdLine(v)}</Text>}
                </View>
                {on && <Icon name="check" size={18} color={colors.text} />}
              </Pressable>
            );
          })}
          <Pressable onPress={onManage} accessibilityRole="button" style={styles.manage}>
            <Text style={styles.manageText}>Manage vehicles</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    backdrop: { flex: 1, backgroundColor: 'rgba(23,25,21,0.55)', alignItems: 'center', justifyContent: 'center', padding: 20 },
    card: { width: '100%', maxWidth: 420, backgroundColor: c.surface, borderRadius: 18, padding: 18, gap: 10, boxShadow: '0 24px 60px rgba(0,0,0,0.35)' },
    title: { fontFamily: fonts.uiBold, fontSize: 17, letterSpacing: -0.3, color: c.text, marginBottom: 2 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.raised, borderColor: 'transparent', borderWidth: 1, borderRadius: 12, padding: 10 },
    rowOn: { borderColor: c.lime },
    icon: { width: 36, height: 36, borderRadius: 9, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' },
    name: { fontFamily: fonts.uiBold, fontSize: 15, color: c.text },
    sub: { fontFamily: fonts.mono, fontSize: 12, color: c.muted, marginTop: 2 },
    manage: { alignItems: 'center', paddingVertical: 10 },
    manageText: { fontFamily: fonts.uiBold, fontSize: 14, color: c.text },
  };
});
