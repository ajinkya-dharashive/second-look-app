import { isBackupKey } from '../backup/backup';

/** Other things the app keeps that belong to the owner, besides the backed-up data: the Wi-Fi address, the event log and the old pre-garage keys. */
const EXTRA_KEYS = ['obd.wifiAddress', 'obd.log', 'obd.vehicle', 'obd.lastScan', 'obd.tip.firstScan', 'obd.rate'];

/**
 * Whether a stored key is the owner's data and goes when they delete everything. The appearance choice stays: it is
 * a setting, not their data.
 */
export const isWipeKey = (key: string): boolean => isBackupKey(key) || EXTRA_KEYS.includes(key);
