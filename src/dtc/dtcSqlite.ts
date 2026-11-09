import type { SQLiteDatabase } from 'expo-sqlite';
import { withDerivedGuidance } from './derive';
import type { DtcEntry, DtcStore, Urgency } from './dtcDatabase';

/** Change this name whenever assets/dtc.db is rebuilt, so phones that already have the old copy fetch the new one. */
export const DTC_DB_NAME = 'dtc-v1.db';

interface Row {
  code: string;
  short_description: string;
  explanation: string;
  likely_causes: string;
  urgency: Urgency;
  category: string;
  source: 'curated' | 'imported';
  estimated: number;
  reviewed: number;
  plain: number;
  /** The columns below are missing from databases built before fix data existed. */
  fix_steps?: string | null;
  diy?: DtcEntry['diy'] | null;
  cost_low?: number | null;
  cost_high?: number | null;
  do_not_drive?: number | null;
}

function toEntry(r: Row): DtcEntry {
  let causes: string[] = [];
  try {
    causes = JSON.parse(r.likely_causes) as string[];
  } catch {
    // A damaged cause list should not hide the rest of the entry.
  }
  let steps: string[] | undefined;
  try {
    const parsed: unknown = r.fix_steps ? JSON.parse(r.fix_steps) : null;
    if (Array.isArray(parsed) && parsed.length > 0 && parsed.every((x) => typeof x === 'string')) steps = parsed;
  } catch {
    // Damaged steps are left out, like a damaged cause list.
  }
  const entry: DtcEntry = {
    code: r.code,
    short_description: r.short_description,
    explanation: r.explanation,
    likely_causes: causes,
    urgency: r.urgency,
    category: r.category,
    source: r.source,
    estimated: r.estimated === 1,
    reviewed: r.reviewed === 1,
    plain: r.plain === 1,
  };
  if (steps) entry.fix_steps = steps;
  if (r.diy) entry.diy = r.diy;
  if (typeof r.cost_low === 'number' && typeof r.cost_high === 'number') entry.cost_inr = { low: r.cost_low, high: r.cost_high };
  if (r.do_not_drive === 0 || r.do_not_drive === 1) entry.do_not_drive = r.do_not_drive === 1;
  return withDerivedGuidance(entry);
}

// `\` escapes `%` and `_`, so a search for "50%" is matched as text.
const likePattern = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** Reads the bundled fault-code database. Calls are synchronous; at this size a search takes a few milliseconds. */
export function createSqliteStore(db: SQLiteDatabase): DtcStore {
  const total = Number(db.getFirstSync<{ value: string }>("SELECT value FROM meta WHERE key = 'count'")?.value ?? 0);
  return {
    lookup: (code) => {
      const row = db.getFirstSync<Row>('SELECT * FROM dtc WHERE code = ?', code);
      return row ? toEntry(row) : null;
    },
    search: (query, urgency, limit) => {
      const where: string[] = [];
      const args: string[] = [];
      if (urgency !== 'All') {
        where.push('urgency = ?');
        args.push(urgency);
      }
      const q = query.trim();
      if (q) {
        const p = likePattern(q);
        where.push(
          "(code LIKE ? ESCAPE '\\' OR short_description LIKE ? ESCAPE '\\' OR category LIKE ? ESCAPE '\\' OR likely_causes LIKE ? ESCAPE '\\' OR explanation LIKE ? ESCAPE '\\')",
        );
        args.push(p, p, p, p, p);
      }
      const clause = where.length ? ` WHERE ${where.join(' AND ')}` : '';
      const count = db.getFirstSync<{ n: number }>(`SELECT COUNT(*) AS n FROM dtc${clause}`, ...args)?.n ?? 0;
      const rows = db.getAllSync<Row>(`SELECT * FROM dtc${clause} ORDER BY code LIMIT ${Math.max(1, Math.floor(limit))}`, ...args);
      return { entries: rows.map(toEntry), total: count };
    },
    count: () => total,
  };
}
