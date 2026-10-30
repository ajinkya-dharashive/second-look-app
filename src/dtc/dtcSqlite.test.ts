import type { SQLiteDatabase } from 'expo-sqlite';
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { URGENCIES } from './dtcDatabase';
import { createSqliteStore } from './dtcSqlite';

// Runs the phone's queries against the real assets/dtc.db, with Node's built-in SQLite in place of expo-sqlite.
function openShippedDatabase(): SQLiteDatabase {
  const db = new DatabaseSync(path.join(__dirname, '../../assets/dtc.db'), { readOnly: true });
  return {
    getFirstSync: (sql: string, ...args: never[]) => db.prepare(sql).get(...args) ?? null,
    getAllSync: (sql: string, ...args: never[]) => db.prepare(sql).all(...args),
  } as unknown as SQLiteDatabase;
}

describe('shipped fault-code database', () => {
  const store = createSqliteStore(openShippedDatabase());
  const everything = store.search('', 'All', 100000).entries;

  test('holds thousands of codes, far more than the hand-written list', () => {
    expect(store.count()).toBeGreaterThan(9000);
    expect(everything).toHaveLength(store.count());
  });

  test('hand-written entries win and keep their own rating', () => {
    expect(store.lookup('P0300')).toMatchObject({ source: 'curated', urgency: 'Critical', estimated: false, reviewed: true });
    expect(store.lookup('P0420')).toMatchObject({ source: 'curated', urgency: 'Low' });
  });

  test('imported entries say their rating is an estimate', () => {
    for (const code of ['P2002', 'B0020', 'U0100']) {
      expect(store.lookup(code)).toMatchObject({ source: 'imported', estimated: true });
    }
  });

  test('safety codes are not rated lightly', () => {
    expect(store.lookup('B0020')?.urgency).toBe('Critical'); // airbag firing circuit
    expect(store.lookup('U0100')?.urgency).toBe('Critical'); // lost contact with the engine computer
  });

  test('a code that is not there is null, not an error', () => {
    expect(store.lookup('P1234')).toBeNull();
  });

  test('every row is well formed', () => {
    for (const e of everything) {
      expect(e.code).toMatch(/^[PBCU][0-3][0-9A-F]{3}$/);
      expect(URGENCIES).toContain(e.urgency);
      expect(e.short_description.length).toBeGreaterThan(0);
      expect(e.explanation.length).toBeGreaterThan(0);
      expect(Array.isArray(e.likely_causes)).toBe(true);
      expect(typeof e.plain).toBe('boolean');
    }
  });

  test('imported wording has no raw shorthand the glossary covers', () => {
    const raw = /\b(ECM|TCM|PCM|ECU|MIL|CARB|EGR|NTC|SCR|DPF|ABS|SRS)\b/;
    const offenders = everything
      .filter((e) => e.source === 'imported')
      .filter((e) => raw.test([e.short_description, e.explanation, ...e.likely_causes].join(' ')));
    expect(offenders.map((e) => e.code)).toEqual([]);
  });

  test('a code search matches part of a code in any case', () => {
    expect(store.search('p030', 'All', 50).entries.map((e) => e.code)).toContain('P0300');
  });

  test('a word search finds codes by what they are about', () => {
    expect(store.search('misfire', 'All', 50).entries.map((e) => e.code)).toContain('P0300');
  });

  test('the urgency filter only returns that urgency', () => {
    const r = store.search('', 'Low', 100);
    expect(r.entries.length).toBeGreaterThan(0);
    expect(r.entries.every((e) => e.urgency === 'Low')).toBe(true);
  });

  test('a search is capped, and still reports the full number of matches', () => {
    const r = store.search('sensor', 'All', 10);
    expect(r.entries).toHaveLength(10);
    expect(r.total).toBeGreaterThan(100);
  });

  test('percent and underscore are matched as plain text, not as wildcards', () => {
    const r = store.search('%', 'All', 1000);
    expect(r.entries.every((e) => JSON.stringify(e).includes('%'))).toBe(true);
    expect(r.total).toBeLessThan(store.count() / 10);
  });
});
