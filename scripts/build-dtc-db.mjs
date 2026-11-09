// Builds assets/dtc.db, the fault-code database the app ships with.
//
//   node --no-warnings scripts/build-dtc-db.mjs <path to OBDex generic.min.json> [output.db]
//
// Needs Node 24 or newer (built-in SQLite and TypeScript support). The hand-written entries in
// src/dtc/dtc_codes.json always win over imported ones. Their fix steps, DIY level, rough rupee cost range
// (a guide, not a quote) and do-not-drive flag are stored too; imported rows leave those columns empty. OBDex data is CC0:
// https://github.com/foerbsnavi/OBDex (download generic.min.json from foerbsnavi.github.io/OBDex).
import { registerHooks } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, rmSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// The shared TypeScript imports each other without file extensions; teach Node to find the .ts files.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if ((specifier.startsWith('./') || specifier.startsWith('../')) && !/\.\w+$/.test(specifier)) {
      try {
        return nextResolve(`${specifier}.ts`, context);
      } catch {
        // fall through to the normal lookup
      }
    }
    return nextResolve(specifier, context);
  },
});
const { mapObdex } = await import('../src/dtc/importMap.ts');

const input = process.argv[2];
const output = resolve(process.argv[3] ?? `${root}/assets/dtc.db`);
if (!input) {
  console.error('Usage: node --no-warnings scripts/build-dtc-db.mjs <OBDex generic.min.json> [output.db]');
  process.exit(1);
}

const imported = JSON.parse(readFileSync(input, 'utf8'));
const curated = JSON.parse(readFileSync(`${root}/src/dtc/dtc_codes.json`, 'utf8'));

const rows = new Map();
for (const e of imported) {
  const row = mapObdex(e);
  if (row.short_description && row.explanation) rows.set(row.code, row);
}
const importedCount = rows.size;
for (const c of curated) {
  rows.set(c.code, {
    ...c,
    source: 'curated',
    estimated: 0,
    reviewed: 1,
    plain: 1,
  });
}

rmSync(output, { force: true });
const db = new DatabaseSync(output);
db.exec(`
  CREATE TABLE dtc (
    code TEXT PRIMARY KEY,
    short_description TEXT NOT NULL,
    explanation TEXT NOT NULL,
    likely_causes TEXT NOT NULL,
    urgency TEXT NOT NULL,
    category TEXT NOT NULL,
    source TEXT NOT NULL,
    estimated INTEGER NOT NULL,
    reviewed INTEGER NOT NULL,
    plain INTEGER NOT NULL,
    fix_steps TEXT,
    diy TEXT,
    cost_low INTEGER,
    cost_high INTEGER,
    do_not_drive INTEGER
  ) WITHOUT ROWID;
  CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
`);
const insert = db.prepare('INSERT INTO dtc VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
db.exec('BEGIN');
for (const r of [...rows.values()].sort((a, b) => a.code.localeCompare(b.code))) {
  insert.run(r.code, r.short_description, r.explanation, JSON.stringify(r.likely_causes), r.urgency, r.category, r.source, r.estimated, r.reviewed, r.plain,
    r.fix_steps?.length ? JSON.stringify(r.fix_steps) : null,
    r.diy ?? null,
    r.cost_inr?.low ?? null,
    r.cost_inr?.high ?? null,
    typeof r.do_not_drive === 'boolean' ? Number(r.do_not_drive) : null,
  );
}
db.exec('COMMIT');
const meta = db.prepare('INSERT INTO meta VALUES (?,?)');
meta.run('count', String(rows.size));
meta.run('attribution', 'OBD-II code data: obdex (https://github.com/foerbsnavi/obdex), CC0-1.0, plus entries written for this app.');
db.exec('VACUUM');
db.close();

const by = (key) => {
  const out = {};
  for (const r of rows.values()) out[r[key]] = (out[r[key]] ?? 0) + 1;
  return out;
};
console.log(`imported ${importedCount}, curated ${curated.length}, total ${rows.size}`);
console.log('urgency', by('urgency'));
console.log('source', by('source'), 'plain', by('plain'), 'reviewed', by('reviewed'));
console.log(`wrote ${output} (${(statSync(output).size / 1048576).toFixed(2)} MB)`);
