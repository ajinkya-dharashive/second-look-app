export type LogCategory = 'app' | 'ble' | 'wifi' | 'obd' | 'scan' | 'data';

export interface LogEntry {
  t: number;
  cat: LogCategory;
  msg: string;
}

const KEY = 'obd.log';
// Live data logs every reading, so the cap is generous enough to hold a few minutes of it.
export const MAX_LOG = 5000;
const MAX_MSG = 500;
const SAVE_DELAY_MS = 1500;

let entries: LogEntry[] = [];
let persisting = false;
let mirror = false;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

// Loaded lazily so code that only logs (the transports and their tests) never touches native storage.
function storage() {
  const m = require('@react-native-async-storage/async-storage');
  return (m.default ?? m) as { getItem(k: string): Promise<string | null>; setItem(k: string, v: string): Promise<void> };
}

/** Appends a line to the in-memory log. Cheap; saving to storage is debounced. */
export function log(cat: LogCategory, msg: string): void {
  entries.push({ t: Date.now(), cat, msg: msg.length > MAX_MSG ? `${msg.slice(0, MAX_MSG)}…` : msg });
  if (entries.length > MAX_LOG) entries.splice(0, entries.length - MAX_LOG);
  // Release builds still write console.log to logcat, so a tethered phone can be followed live.
  if (mirror) console.log(`[SL ${cat}] ${msg}`);
  scheduleSave();
}

export function getLog(): LogEntry[] {
  return entries.slice();
}

function scheduleSave() {
  if (!persisting || saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    flushLog();
  }, SAVE_DELAY_MS);
}

/** Writes the log to storage now. */
export async function flushLog(): Promise<void> {
  if (!persisting) return;
  try {
    await storage().setItem(KEY, JSON.stringify(entries));
  } catch {
    // Logging must never break the app.
  }
}

/** Empties the log, in memory and in storage. */
export async function clearLog(): Promise<void> {
  entries = [];
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  await flushLog();
}

/**
 * Turns on saving: reloads what earlier sessions logged, so a crash or restart leaves a trail, and
 * from then on keeps storage up to date. Call once at launch.
 */
export async function startLogging(opts: { console?: boolean } = {}): Promise<void> {
  mirror = opts.console ?? true;
  try {
    const raw = await storage().getItem(KEY);
    const earlier = raw ? (JSON.parse(raw) as LogEntry[]) : [];
    if (Array.isArray(earlier)) entries = [...earlier, ...entries].slice(-MAX_LOG);
  } catch {
    // Unreadable log: carry on with what we have.
  }
  persisting = true;
  scheduleSave();
}

/** Test helper: back to a blank, non-persisting logger. */
export function resetLog(): void {
  entries = [];
  persisting = false;
  mirror = false;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

export function formatEntry(e: LogEntry): string {
  const d = new Date(e.t);
  const when = `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`;
  return `${when} ${e.cat.padEnd(4)} ${e.msg}`;
}

/** Makes control characters visible, so replies like "41 0C 1A F8\r\r>" can be read in a log. */
export function visible(s: string): string {
  return s.replace(/\r/g, '\\r').replace(/\n/g, '\\n');
}
