import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { clearLog, getLog } from '../log/logger';
import { Garage } from '../storage/garage';
import { initials, Profile } from '../storage/profileStore';
import { vehicleLabel } from '../storage/vehicleStore';
import { Icon, IconName } from './icons';
import { fonts, makeStyles, ThemeMode, useTheme } from './theme';

interface Props {
  profile: Profile;
  garage: Garage;
  activeLabel: string | null;
  onOpenProfile: () => void;
  onOpenVehicles: () => void;
  onOpenLibrary: () => void;
  onOpenManageAi: () => void;
  onShareReport: () => void;
}

const MODES: { key: ThemeMode; label: string }[] = [
  { key: 'system', label: 'System' },
  { key: 'light', label: 'Light' },
  { key: 'dark', label: 'Dark' },
];

/** Menu of settings pages. Each row opens its own page, like the Code library. */
export function SettingsScreen({ profile, garage, activeLabel, onOpenProfile, onOpenVehicles, onOpenLibrary, onOpenManageAi, onShareReport }: Props) {
  const styles = useStyles();
  const { mode, setMode } = useTheme();
  const count = garage.vehicles.length;
  const [, refresh] = useState(0);
  const lines = getLog().length;

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={styles.page}>
        <Text style={styles.overline}>SETTINGS</Text>
        <Text style={styles.h1}>Settings</Text>

        <View style={styles.group}>
          <MenuRow
            icon="user"
            title="Profile"
            sub={profile.name.trim() ? `${profile.name.trim()} · ${initials(profile)}` : 'Add your name'}
            onPress={onOpenProfile}
          />
          <MenuRow
            icon="car"
            title="Vehicles"
            sub={count === 0 ? 'Add your vehicle' : count === 1 ? (activeLabel ?? vehicleLabel(garage.vehicles[0]) ?? '1 vehicle') : `${count} vehicles · ${activeLabel ?? 'none active'}`}
            onPress={onOpenVehicles}
          />
          <MenuRow icon="book" title="Code library" sub="Fault codes and dashboard warning lights" onPress={onOpenLibrary} />
          <MenuRow icon="gauge" title="Manage AI" sub="Model download, storage and saved chats" onPress={onOpenManageAi} />
        </View>

        <View style={styles.appearance}>
          <Text style={styles.rowTitle}>Appearance</Text>
          <View style={styles.chips}>
            {MODES.map((m) => (
              <Pressable
                key={m.key}
                onPress={() => setMode(m.key)}
                accessibilityRole="button"
                accessibilityState={{ selected: mode === m.key }}
                style={[styles.chip, mode === m.key && styles.chipOn]}
              >
                <Text style={[styles.chipText, mode === m.key && styles.chipTextOn]}>{m.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.appearance}>
          <Text style={styles.rowTitle}>Diagnostics</Text>
          <Text style={styles.rowSub}>
            {lines} log lines of Bluetooth/WiFi traffic and scan steps. The report has no name, email, chassis or engine number.
          </Text>
          <View style={styles.chips}>
            <Pressable onPress={onShareReport} accessibilityRole="button" style={[styles.chip, styles.chipOn]}>
              <Text style={[styles.chipText, styles.chipTextOn]}>Share report</Text>
            </Pressable>
            <Pressable
              onPress={() => clearLog().then(() => refresh((n) => n + 1))}
              accessibilityRole="button"
              style={styles.chip}
            >
              <Text style={styles.chipText}>Clear log</Text>
            </Pressable>
          </View>
        </View>

        <Text style={styles.note}>No account needed. Your profile, vehicles and scans are stored on this device only.</Text>
      </View>
    </ScrollView>
  );
}

function MenuRow({ icon, title, sub, onPress }: { icon: IconName; title: string; sub: string; onPress: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={styles.row}>
      <View style={styles.rowIcon}>
        <Icon name={icon} size={20} color={colors.lime} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowSub} numberOfLines={1}>
          {sub}
        </Text>
      </View>
      <Icon name="chevron" size={16} color={colors.muted} />
    </Pressable>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  return {
    scroll: { flexGrow: 1 },
    page: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 22, gap: 14 },
    overline: { fontFamily: fonts.mono, fontSize: 10, letterSpacing: 1.4, color: c.muted },
    h1: { fontFamily: fonts.uiBold, fontSize: 30, letterSpacing: -1, color: c.text, marginBottom: 6 },

    group: { gap: 10 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 16, padding: 14 },
    rowIcon: { width: 44, height: 44, borderRadius: 11, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' },
    rowTitle: { fontFamily: fonts.uiBold, fontSize: 15, color: c.text },
    rowSub: { fontFamily: fonts.ui, fontSize: 12, color: c.muted, marginTop: 2 },

    appearance: { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 16, padding: 14, gap: 12 },
    chips: { flexDirection: 'row', gap: 8 },
    chip: { flex: 1, alignItems: 'center', borderWidth: 1, borderColor: c.line, backgroundColor: c.raised, borderRadius: 999, paddingVertical: 9 },
    chipOn: { backgroundColor: c.lime, borderColor: c.lime },
    chipText: { fontFamily: fonts.mono, fontSize: 11, color: c.text },
    chipTextOn: { color: c.onLime },

    note: { fontFamily: fonts.ui, fontSize: 11, color: c.muted, textAlign: 'center', marginTop: 6 },
  };
});
