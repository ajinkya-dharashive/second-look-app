import { useEffect, useState } from 'react';
import { AppState, Linking, ScrollView, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { reminderRow } from '../info/reminderRow';
import { clearLog, getLog } from '../log/logger';
import { ReminderStatus, reminderStatus } from '../reminders/notifications';
import { Garage } from '../storage/garage';
import { initials, Profile } from '../storage/profileStore';
import { vehicleLabel } from '../storage/vehicleStore';
import { Icon, IconName } from './icons';
import { ShareButton } from './IconButton';
import { fonts, makeStyles, ThemeMode, useTheme } from './theme';

interface Props {
  profile: Profile;
  garage: Garage;
  activeLabel: string | null;
  onOpenProfile: () => void;
  onOpenVehicles: () => void;
  onOpenLibrary: () => void;
  onOpenManageAi: () => void;
  onOpenService: () => void;
  onOpenHistory: () => void;
  onOpenDocuments: () => void;
  onOpenBattery: () => void;
  onOpenFullCheck: () => void;
  onOpenLive: () => void;
  onOpenModules: () => void;
  onOpenBackup: () => void;
  onOpenHelp: () => void;
  onOpenPrivacy: () => void;
  onOpenAbout: () => void;
  /** Asks for notification permission now, then sets up the reminders. */
  onEnableReminders: () => Promise<void>;
  historyCount: number;
  onShareReport: () => void;
}

const MODES: { key: ThemeMode; label: string }[] = [
  { key: 'system', label: 'System' },
  { key: 'light', label: 'Light' },
  { key: 'dark', label: 'Dark' },
];

/** Menu of settings pages. Each row opens its own page, like the Code library. */
export function SettingsScreen({ profile, garage, activeLabel, onOpenProfile, onOpenVehicles, onOpenLibrary, onOpenManageAi, onOpenService, onOpenHistory, onOpenDocuments, onOpenBattery, onOpenFullCheck, onOpenLive, onOpenModules, onOpenBackup, onOpenHelp, onOpenPrivacy, onOpenAbout, onEnableReminders, historyCount, onShareReport }: Props) {
  const styles = useStyles();
  const { mode, setMode } = useTheme();
  const count = garage.vehicles.length;
  const [, refresh] = useState(0);
  const lines = getLog().length;
  const [reminders, setReminders] = useState<ReminderStatus>('unavailable');
  useEffect(() => {
    let last: ReminderStatus = 'unavailable';
    const read = () =>
      reminderStatus().then((next) => {
        setReminders(next);
        // Allowed in the phone's settings while the app was away: schedule what is already saved.
        if (next === 'on' && (last === 'off' || last === 'unasked')) onEnableReminders().catch(() => {});
        last = next;
      });
    read();
    const sub = AppState.addEventListener('change', (state) => state === 'active' && read());
    return () => sub.remove();
  }, []);
  const remindersRow = reminderRow(reminders);

  async function onRemindersPress() {
    if (remindersRow?.action === 'ask') {
      await onEnableReminders();
      setReminders(await reminderStatus());
    } else {
      Linking.openSettings().catch(() => {});
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={styles.page}>
        <Text style={styles.h1}>Settings</Text>

        <Text style={styles.sectionLabel}>MY VEHICLE</Text>
        <View style={styles.group}>
          <MenuRow
            icon="car"
            title="Vehicles"
            sub={count === 0 ? 'Add your vehicle' : count === 1 ? (activeLabel ?? vehicleLabel(garage.vehicles[0]) ?? '1 vehicle') : `${count} vehicles · ${activeLabel ?? 'none active'}`}
            onPress={onOpenVehicles}
          />
          <MenuRow icon="engine" title="Service log" sub="Oil, tyres, brakes and other jobs, with reminders" onPress={onOpenService} />
          <MenuRow icon="file" title="Documents" sub="Photos of your RC, insurance and PUC papers" onPress={onOpenDocuments} />
        </View>

        <Text style={styles.sectionLabel}>TOOLS</Text>
        <View style={styles.group}>
          <MenuRow icon="activity" title="Full check" sub="Health tests, every saved problem, sensors and who made the car" onPress={onOpenFullCheck} />
          <MenuRow icon="gauge" title="Live data" sub="Watch readings from the car as they change, and record them" onPress={onOpenLive} />
          <MenuRow icon="engine" title="Other car computers (beta)" sub="Brakes, airbags, steering and more: the problems each one has saved" onPress={onOpenModules} />
          <MenuRow icon="battery" title="Battery check" sub="Is it the battery or the charging? Test in a minute" onPress={onOpenBattery} />
          <MenuRow icon="book" title="Code library" sub="Fault codes and dashboard warning lights" onPress={onOpenLibrary} />
          <MenuRow
            icon="clock"
            title="Scan history"
            sub={historyCount === 0 ? 'Every scan and check you run is saved here' : `${historyCount} ${historyCount === 1 ? 'entry' : 'entries'} · scans, full checks and codes seen again and again`}
            onPress={onOpenHistory}
          />
        </View>

        <Text style={styles.sectionLabel}>APP</Text>
        <View style={styles.group}>
          <MenuRow
            icon="user"
            title="Profile"
            sub={profile.name.trim() ? `${profile.name.trim()} · ${initials(profile)}` : 'Add your name'}
            onPress={onOpenProfile}
          />
          <MenuRow icon="gauge" title="Manage AI" sub="Model download, storage and saved chats" onPress={onOpenManageAi} />
          {remindersRow && <MenuRow icon="clock" title="Reminders" sub={remindersRow.sub} onPress={onRemindersPress} />}
          <MenuRow icon="backup" title="Backup and restore" sub="Save everything to a file, or move to a new phone" onPress={onOpenBackup} />
        </View>

        <Text style={styles.sectionLabel}>SUPPORT</Text>
        <View style={styles.group}>
          <MenuRow icon="help" title="Help" sub="Answers to common questions, and how to reach us" onPress={onOpenHelp} />
          <MenuRow icon="lock" title="Privacy" sub="What stays on your phone, and delete my data" onPress={onOpenPrivacy} />
          <MenuRow icon="info" title="About" sub="Version, credits and licences" onPress={onOpenAbout} />
        </View>

        <View style={styles.appearance}>
          <Text style={styles.rowTitle}>Appearance</Text>
          <View style={styles.chips}>
            {MODES.map((m) => (
              <Pressable hitSlop={2}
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
            <ShareButton label="Share report" onPress={onShareReport} />
            <Pressable hitSlop={2}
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
        <Text style={styles.rowSub}>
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
    overline: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1.4, color: c.muted },
    h1: { fontFamily: fonts.uiBold, fontSize: 30, letterSpacing: -1, color: c.text, marginBottom: 6 },

    sectionLabel: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1.2, color: c.muted, marginTop: 6 },
    group: { gap: 10 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 16, padding: 14 },
    rowIcon: { width: 44, height: 44, borderRadius: 11, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' },
    rowTitle: { fontFamily: fonts.uiBold, fontSize: 17, color: c.text },
    rowSub: { fontFamily: fonts.ui, fontSize: 14, color: c.muted, marginTop: 2 },

    appearance: { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 16, padding: 14, gap: 12 },
    chips: { flexDirection: 'row', gap: 8 },
    chip: { flex: 1, alignItems: 'center', borderWidth: 1, borderColor: c.line, backgroundColor: c.raised, borderRadius: 999, paddingVertical: 9, minHeight: 44, justifyContent: 'center' },
    chipOn: { backgroundColor: c.lime, borderColor: c.lime },
    chipText: { fontFamily: fonts.mono, fontSize: 12, color: c.text },
    chipTextOn: { color: c.onLime },

    note: { fontFamily: fonts.ui, fontSize: 12, color: c.muted, textAlign: 'center', marginTop: 6 },
  };
});
