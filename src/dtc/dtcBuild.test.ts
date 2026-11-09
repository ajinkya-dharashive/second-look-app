import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import os from 'node:os';
import path from 'node:path';
import type { SQLiteDatabase } from 'expo-sqlite';
import { createSqliteStore } from './dtcSqlite';

// Builds a tiny database from a made-up OBDex file with the real build script, then reads it back the way the phone does.
const wrap = (file: string): SQLiteDatabase => {
  const db = new DatabaseSync(file, { readOnly: true });
  return {
    getFirstSync: (sql: string, ...args: never[]) => db.prepare(sql).get(...args) ?? null,
    getAllSync: (sql: string, ...args: never[]) => db.prepare(sql).all(...args),
  } as unknown as SQLiteDatabase;
};

describe('build-dtc-db with fix data', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'dtc-build-'));
  const input = path.join(dir, 'generic.min.json');
  const output = path.join(dir, 'out.db');
  writeFileSync(
    input,
    JSON.stringify([
      { code: 'P0420', category: 'powertrain', title: { en: 'Old imported title' }, description: { en: 'Old imported text.' } },
      { code: 'P2096', category: 'powertrain', title: { en: 'Post catalyst fuel trim system too lean (Bank 1)' }, description: { en: 'The fuel trim after the catalyst is too lean.' } },
      { code: 'P2999', category: 'powertrain', title: { en: 'Reserved' }, description: { en: 'Reserved for future use.' } },
    ]),
  );
  execFileSync(process.execPath, ['--no-warnings', path.join(__dirname, '../../scripts/build-dtc-db.mjs'), input, output], { stdio: 'pipe' });
  const store = createSqliteStore(wrap(output));

  test('a curated code returns its fix data', () => {
    const e = store.lookup('P0420');
    expect(e?.source).toBe('curated');
    expect(e?.fix_steps?.length).toBeGreaterThan(1);
    expect(e?.diy).toBe('professional');
    expect(e?.cost_inr?.low).toBeLessThanOrEqual(e?.cost_inr?.high ?? 0);
    expect(e?.do_not_drive).toBe(false);
  });

  test('an imported code gets general guidance and no cost', () => {
    const e = store.lookup('P2096');
    expect(e?.source).toBe('imported');
    expect(e?.fix_steps?.length).toBeGreaterThan(0);
    expect(e?.diy).toBe('professional');
    expect(e?.cost_inr).toBeUndefined();
  });

  test('an imported code with no clear area gets nothing extra', () => {
    expect(store.lookup('P2999')?.fix_steps).toBeUndefined();
  });

  test('the shipped database, built before this data existed, still loads', () => {
    const old = createSqliteStore(wrap(path.join(__dirname, '../../assets/dtc.db')));
    expect(old.lookup('P0300')?.code).toBe('P0300');
  });
});
