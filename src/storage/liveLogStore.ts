import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'obd.liveLogs';
export const MAX_SESSIONS = 5;
export const MAX_SAMPLES = 2000;

export interface LiveLogSession {
  startedAt: number;
  vehicle?: string | null;
  /** Labels and units of the readings recorded, in column order. */
  columns: { pid: number; label: string; unit: string }[];
  /** `t` is milliseconds since the start; one value per column, null when not read at that moment. */
  samples: { t: number; values: (number | null)[] }[];
}

/** Keeps the newest samples when a session is longer than the cap. */
export function trimSession(s: LiveLogSession, max = MAX_SAMPLES): LiveLogSession {
  return s.samples.length <= max ? s : { ...s, samples: s.samples.slice(s.samples.length - max) };
}

/** Newest first, trimmed, at most five. A session started at the same moment replaces the older copy. */
export function withSession(list: LiveLogSession[], s: LiveLogSession): LiveLogSession[] {
  return [trimSession(s), ...list.filter((x) => x.startedAt !== s.startedAt)].slice(0, MAX_SESSIONS);
}

/** The list without the sessions started at any of the given moments. */
export function withoutSessions(list: LiveLogSession[], startedAt: number[]): LiveLogSession[] {
  return list.filter((x) => !startedAt.includes(x.startedAt));
}

export function cleanSessions(raw: unknown): LiveLogSession[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((s): s is LiveLogSession => !!s && typeof s.startedAt === 'number' && Array.isArray(s.columns) && Array.isArray(s.samples))
    .slice(0, MAX_SESSIONS);
}

export async function loadLiveLogs(): Promise<LiveLogSession[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? cleanSessions(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

export async function saveLiveLogs(list: LiveLogSession[]): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX_SESSIONS)));
}
