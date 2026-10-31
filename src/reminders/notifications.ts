import { Platform } from 'react-native';
import { currentJobs, ServiceEntry, SERVICE_KINDS } from '../service/serviceLog';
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

const SERVICE_PREFIX = 'service-';
const SERVICE_CHANNEL = 'service';

/**
 * Same idea as the renewals, for service jobs that have a due date: cancels and re-creates one reminder per
 * current job, 15 days before it is due. A distance cannot be scheduled, so jobs due by distance only show on Home.
 */
export async function syncServiceReminders(
  entries: ServiceEntry[],
  vehicles: Vehicle[],
  { askPermission }: { askPermission: boolean },
): Promise<SyncResult> {
  const N = load();
  if (!N) return 'unavailable';

  try {
    const scheduled = await N.getAllScheduledNotificationsAsync();
    await Promise.all(
      scheduled
        .filter((s) => s.identifier.startsWith(SERVICE_PREFIX))
        .map((s) => N.cancelScheduledNotificationAsync(s.identifier).catch(() => {})),
    );

    const now = new Date();
    const wanted = vehicles.flatMap((vehicle) =>
      currentJobs(entries.filter((e) => e.vehicleId === vehicle.id))
        .map((entry) => ({ vehicle, entry, when: entry.nextDueDate ? reminderTime(entry.nextDueDate, now) : null }))
        .filter((w): w is { vehicle: Vehicle; entry: ServiceEntry; when: Date } => w.when !== null),
    );
    if (wanted.length === 0) return 'nothing';

    if (Platform.OS === 'android') {
      await N.setNotificationChannelAsync(SERVICE_CHANNEL, { name: 'Service reminders', importance: N.AndroidImportance.DEFAULT });
    }
    let permission = await N.getPermissionsAsync();
    if (!permission.granted && askPermission) permission = await N.requestPermissionsAsync();
    if (!permission.granted) return 'denied';

    for (const { vehicle, entry, when } of wanted) {
      const car = vehicleLabel(vehicle);
      const job = SERVICE_KINDS[entry.kind].label.toLowerCase();
      await N.scheduleNotificationAsync({
        identifier: `${SERVICE_PREFIX}${entry.id}`,
        content: {
          title: 'Service coming up',
          body: `${car ? `${car}: ` : ''}${job} is due on ${formatDate(entry.nextDueDate)}.`,
          data: { vehicleId: vehicle.id, entryId: entry.id },
        },
        trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: when, channelId: SERVICE_CHANNEL },
      });
    }
    return 'scheduled';
  } catch {
    return 'unavailable';
  }
}

/** Cancels every scheduled reminder, for "delete all my data". Never throws. */
export async function cancelAllReminders(): Promise<void> {
  const N = load();
  if (!N) return;
  try {
    await N.cancelAllScheduledNotificationsAsync();
  } catch {
    // Nothing scheduled, or notifications unavailable.
  }
}

/** 'unasked' = the phone has not been asked yet; 'unavailable' = this build or platform cannot send notifications. */
export type ReminderStatus = 'on' | 'off' | 'unasked' | 'unavailable';

export async function reminderStatus(): Promise<ReminderStatus> {
  const N = load();
  if (!N) return 'unavailable';
  try {
    const p = await N.getPermissionsAsync();
    if (p.granted) return 'on';
    return p.status === 'undetermined' ? 'unasked' : 'off';
  } catch {
    return 'unavailable';
  }
}

/** Asks for notification permission now, from the owner's own tap. True when it is granted. */
export async function requestReminderPermission(): Promise<boolean> {
  const N = load();
  if (!N) return false;
  try {
    // Android needs the channels to exist before it can show the permission prompt.
    if (Platform.OS === 'android') {
      await N.setNotificationChannelAsync(CHANNEL, { name: 'Renewal reminders', importance: N.AndroidImportance.DEFAULT });
      await N.setNotificationChannelAsync(SERVICE_CHANNEL, { name: 'Service reminders', importance: N.AndroidImportance.DEFAULT });
    }
    return (await N.requestPermissionsAsync()).granted;
  } catch {
    return false;
  }
}
