import { isChatKey } from '../ai/chatHistory';

/**
 * A backup is one JSON file holding the app's saved data (the raw text stored under each key) and the photo
 * files kept on the phone. Everything here is pure; reading and writing files is in backupFiles.
 */

export const BACKUP_APP = 'second-look';
export const BACKUP_VERSION = 1;

/** Stored values that are JSON, and ones that are plain text (the active vehicle's id). */
const JSON_KEYS = ['obd.vehicles', 'obd.history', 'obd.checks', 'obd.service', 'obd.service.dismissed', 'obd.documents', 'obd.profile'] as const;
const TEXT_KEYS = ['obd.activeVehicle'] as const;

export const BACKUP_KEYS: readonly string[] = [...JSON_KEYS, ...TEXT_KEYS];

/** Whether a storage key is part of a backup: the lists above, plus the saved AI chats. */
export const isBackupKey = (key: string): boolean => BACKUP_KEYS.includes(key) || isChatKey(key);

export interface BackupFile {
  app: typeof BACKUP_APP;
  version: number;
  /** ISO timestamp. */
  createdAt: string;
  /** Raw stored text per storage key. */
  keys: Record<string, string>;
  /** Photo file name to its contents as base64. */
  photos: Record<string, string>;
}

/** Keeps only backup keys that actually hold something. */
export function buildBackup(stored: Record<string, string | null>, photos: Record<string, string>, now: Date = new Date()): BackupFile {
  const keys: Record<string, string> = {};
  for (const [k, v] of Object.entries(stored)) if (isBackupKey(k) && typeof v === 'string') keys[k] = v;
  return { app: BACKUP_APP, version: BACKUP_VERSION, createdAt: now.toISOString(), keys, photos };
}

/**
 * Writes the same JSON as `JSON.stringify(buildBackup(...))`, but in pieces, reading one photo at a time, so a
 * backup with many photos never has to hold them all in memory at once.
 */
export async function writeBackupParts(
  stored: Record<string, string | null>,
  photoNames: string[],
  readPhoto: (name: string) => Promise<string>,
  emit: (part: string) => Promise<void>,
  now: Date = new Date(),
): Promise<void> {
  const head = JSON.stringify(buildBackup(stored, {}, now));
  // `head` ends with `"photos":{}}`: reopen the photos object, add each photo, then close both again.
  await emit(head.slice(0, -2));
  for (let i = 0; i < photoNames.length; i++) {
    await emit(`${i > 0 ? ',' : ''}${JSON.stringify(photoNames[i])}:${JSON.stringify(await readPhoto(photoNames[i]))}`);
  }
  await emit('}}');
}

export const backupFileName = (now: Date = new Date()): string => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `second-look-backup-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.json`;
};

export type BackupProblem = 'notBackup' | 'newer' | 'damaged';

export type ParsedBackup = { ok: true; file: BackupFile } | { ok: false; problem: BackupProblem };

/** Photo names that are plain file names: no folders, so a crafted file cannot write elsewhere. */
export const isSafePhotoName = (name: string): boolean => /^[A-Za-z0-9][A-Za-z0-9._-]*\.(jpe?g|png)$/i.test(name) && !name.includes('..');

const isJson = (text: string) => {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
};

/** Checks a backup file's text and returns only the parts that are safe to restore. Never throws. */
export function parseBackup(text: string): ParsedBackup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, problem: 'notBackup' };
  }
  const f = raw as Partial<BackupFile> | null;
  if (!f || typeof f !== 'object' || f.app !== BACKUP_APP || typeof f.version !== 'number') return { ok: false, problem: 'notBackup' };
  if (f.version > BACKUP_VERSION) return { ok: false, problem: 'newer' };
  if (!f.keys || typeof f.keys !== 'object' || Array.isArray(f.keys)) return { ok: false, problem: 'damaged' };

  const keys: Record<string, string> = {};
  for (const [k, v] of Object.entries(f.keys)) {
    if (!isBackupKey(k)) continue;
    if (typeof v !== 'string') return { ok: false, problem: 'damaged' };
    // Text values (the active vehicle id) are not JSON; everything else must parse.
    if (!(TEXT_KEYS as readonly string[]).includes(k) && !isJson(v)) return { ok: false, problem: 'damaged' };
    keys[k] = v;
  }

  const photos: Record<string, string> = {};
  const given = f.photos && typeof f.photos === 'object' && !Array.isArray(f.photos) ? f.photos : {};
  for (const [name, data] of Object.entries(given)) {
    if (isSafePhotoName(name) && typeof data === 'string') photos[name] = data;
  }
  return { ok: true, file: { app: BACKUP_APP, version: f.version, createdAt: typeof f.createdAt === 'string' ? f.createdAt : '', keys, photos } };
}

export interface BackupSummary {
  vehicles: number;
  scans: number;
  jobs: number;
  photos: number;
  chats: number;
}

const countOf = (text: string | undefined): number => {
  try {
    const v = text ? JSON.parse(text) : [];
    return Array.isArray(v) ? v.length : 0;
  } catch {
    return 0;
  }
};

/** Counts for the "this will replace what is on this phone" message. */
export function summarize(file: BackupFile): BackupSummary {
  return {
    vehicles: countOf(file.keys['obd.vehicles']),
    scans: countOf(file.keys['obd.history']),
    jobs: countOf(file.keys['obd.service']),
    photos: Object.keys(file.photos).length,
    chats: Object.keys(file.keys).filter(isChatKey).length,
  };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function describeSummary(s: BackupSummary): string {
  return [plural(s.vehicles, 'vehicle'), plural(s.scans, 'scan'), plural(s.jobs, 'service job'), plural(s.photos, 'photo'), plural(s.chats, 'saved chat')].join(', ');
}

export const PROBLEM_TEXT: Record<BackupProblem, string> = {
  notBackup: "That file isn't a Second Look backup.",
  newer: 'That backup was made by a newer version of the app. Update the app and try again.',
  damaged: 'That backup file is damaged, so nothing was changed.',
};
