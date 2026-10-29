import { Platform } from 'react-native';
import { Vehicle, vehicleLabel } from '../storage/vehicleStore';
import { EXPIRY_LABEL, ExpiryKind, formatDate, reminderTime } from './expiry';

type NotificationsModule = typeof import('expo-notifications');

/**
 * - scheduled:   reminders are set
 * - nothing:     no date needs a reminder (none set, or all already expired)
 * - denied:      the user has not allowed notifications
 * - unavailable: this build of the app has no notification support (web, or a build made before the
 *                package was added). Home still shows the renewal card; a new native build adds notifications.
 */
export type SyncResult = 'scheduled' | 'nothing' | 'denied' | 'unavailable';

const KINDS: ExpiryKind[] = ['puc', 'insurance'];
const ID_PREFIX = 'renewal-';
export const idFor = (vehicleId: string, kind: ExpiryKind) => `${ID_PREFIX}${vehicleId}-${kind}`;
const CHANNEL = 'renewals';

let cached: NotificationsModule | null | undefined;

/** Loads expo-notifications if the native side exists; never throws. */
function load(): NotificationsModule | null {
  if (cached !== undefined) return cached;
  if (Platform.OS === 'web') return (cached = null);
  try {
    const mod = require('expo-notifications') as NotificationsModule;
    mod.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
      }),
    });
    cached = mod;
  } catch {
    cached = null;
  }
  return cached;
}

/**
 * Cancels and re-creates the PUC and insurance reminders for every vehicle, so a reminder still fires
 * when a different vehicle is the active one. Reminders of deleted vehicles (and of the old
 * single-vehicle format) are cancelled too.
 * `askPermission` is true only right after the user saves, so the system prompt appears in context.
 */
export async function syncExpiryReminders(vehicles: Vehicle[], { askPermission }: { askPermission: boolean }): Promise<SyncResult> {
  const N = load();
  if (!N) return 'unavailable';

  try {
    const scheduled = await N.getAllScheduledNotificationsAsync();
    await Promise.all(
      scheduled
        .filter((s) => s.identifier.startsWith(ID_PREFIX))
        .map((s) => N.cancelScheduledNotificationAsync(s.identifier).catch(() => {})),
    );

    const now = new Date();
    const wanted = vehicles.flatMap((vehicle) =>
      KINDS.map((kind) => {
        const iso = kind === 'puc' ? vehicle.pucExpiry : vehicle.insuranceExpiry;
        return { vehicle, kind, iso, when: reminderTime(iso, now) };
      }).filter((w): w is { vehicle: Vehicle; kind: ExpiryKind; iso: string; when: Date } => w.when !== null),
    );
    if (wanted.length === 0) return 'nothing';

    // Android needs the channel to exist before it can show the permission prompt.
    if (Platform.OS === 'android') {
      await N.setNotificationChannelAsync(CHANNEL, { name: 'Renewal reminders', importance: N.AndroidImportance.DEFAULT });
    }
    let permission = await N.getPermissionsAsync();
    if (!permission.granted && askPermission) permission = await N.requestPermissionsAsync();
    if (!permission.granted) return 'denied';

    for (const { vehicle, kind, iso, when } of wanted) {
      const car = vehicleLabel(vehicle);
      await N.scheduleNotificationAsync({
        identifier: idFor(vehicle.id, kind),
        content: {
          title: `${EXPIRY_LABEL[kind]} renewal due soon`,
          body: `Your ${EXPIRY_LABEL[kind]}${car ? ` for ${car}` : ''} expires on ${formatDate(iso)}. Renew it in time.`,
          data: { kind, vehicleId: vehicle.id },
        },
        trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: when, channelId: CHANNEL },
      });
    }
    return 'scheduled';
  } catch {
    return 'unavailable';
  }
}
