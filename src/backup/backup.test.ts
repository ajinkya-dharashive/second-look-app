import { backupFileName, writeBackupParts, buildBackup, describeSummary, isBackupKey, isSafePhotoName, parseBackup, summarize } from './backup';

const stored = {
  'obd.vehicles': JSON.stringify([{ id: 'v1' }, { id: 'v2' }]),
  'obd.history': JSON.stringify([{}, {}, {}]),
  'obd.service': JSON.stringify([{}]),
  'obd.activeVehicle': 'v1',
  'obd.log': 'not part of a backup',
  'obd.profile': null,
  'ai.chat.general': JSON.stringify({ messages: [] }),
};

describe('buildBackup', () => {
  test('keeps backup keys that hold something, leaves the rest out', () => {
    const f = buildBackup(stored, { 'bill-a.jpg': 'AAAA' }, new Date('2026-10-30T10:00:00Z'));
    expect(Object.keys(f.keys).sort()).toEqual(['ai.chat.general', 'obd.activeVehicle', 'obd.history', 'obd.service', 'obd.vehicles']);
    expect(f.createdAt).toBe('2026-10-30T10:00:00.000Z');
    expect(f.photos).toEqual({ 'bill-a.jpg': 'AAAA' });
  });
  test('knows which keys belong', () => {
    expect(isBackupKey('obd.vehicles')).toBe(true);
    expect(isBackupKey('ai.chat.x')).toBe(true);
    expect(isBackupKey('obd.log')).toBe(false);
    expect(isBackupKey('obd.wifiAddress')).toBe(false);
  });
  test('file name has the date', () => expect(backupFileName(new Date(2026, 9, 5))).toBe('second-look-backup-2026-10-05.json'));
});

describe('parseBackup', () => {
  const good = () => JSON.stringify(buildBackup(stored, { 'bill-a.jpg': 'AAAA' }));

  test('round-trips what was built', () => {
    const r = parseBackup(good());
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.file.keys['obd.activeVehicle']).toBe('v1');
      expect(r.file.photos['bill-a.jpg']).toBe('AAAA');
    }
  });

  test('rejects text that is not a backup', () => {
    expect(parseBackup('hello')).toEqual({ ok: false, problem: 'notBackup' });
    expect(parseBackup('{"a":1}')).toEqual({ ok: false, problem: 'notBackup' });
    expect(parseBackup('null')).toEqual({ ok: false, problem: 'notBackup' });
  });

  test('rejects a newer version', () => {
    expect(parseBackup(JSON.stringify({ app: 'second-look', version: 99, keys: {} }))).toEqual({ ok: false, problem: 'newer' });
  });

  test('rejects damaged data instead of restoring part of it', () => {
    const base = { app: 'second-look', version: 1 };
    expect(parseBackup(JSON.stringify({ ...base }))).toEqual({ ok: false, problem: 'damaged' });
    expect(parseBackup(JSON.stringify({ ...base, keys: { 'obd.vehicles': '{bad' } }))).toEqual({ ok: false, problem: 'damaged' });
    expect(parseBackup(JSON.stringify({ ...base, keys: { 'obd.vehicles': 5 } }))).toEqual({ ok: false, problem: 'damaged' });
  });

  test('ignores keys that are not part of a backup', () => {
    const r = parseBackup(JSON.stringify({ app: 'second-look', version: 1, keys: { 'obd.log': 'x', 'obd.theme': 'dark' } }));
    expect(r.ok && r.file.keys).toEqual({});
  });

  test('drops photos with unsafe names', () => {
    const photos = { 'ok.jpg': 'A', '../evil.jpg': 'B', 'a/b.jpg': 'C', 'script.sh': 'D', '.hidden.jpg': 'E' };
    const r = parseBackup(JSON.stringify({ app: 'second-look', version: 1, keys: {}, photos }));
    expect(r.ok && Object.keys(r.file.photos)).toEqual(['ok.jpg']);
  });
});

test('safe photo names', () => {
  expect(isSafePhotoName('bill-m1x2ab.jpg')).toBe(true);
  expect(isSafePhotoName('a..b.jpg')).toBe(false);
  expect(isSafePhotoName('')).toBe(false);
});

describe('summary', () => {
  test('counts and describes', () => {
    const r = parseBackup(JSON.stringify(buildBackup(stored, { 'a.jpg': 'x', 'b.jpg': 'y' })));
    if (!r.ok) throw new Error('should parse');
    expect(summarize(r.file)).toEqual({ vehicles: 2, scans: 3, jobs: 1, photos: 2, chats: 1 });
    expect(describeSummary(summarize(r.file))).toBe('2 vehicles, 3 scans, 1 service job, 2 photos, 1 saved chat');
  });
});

describe('writeBackupParts', () => {
  const now = new Date('2026-01-02T03:04:05Z');
  const photos = { 'bill-a.jpg': 'QUJD', 'bill-b.png': 'REVG' };

  async function written(names: string[]) {
    let out = '';
    await writeBackupParts(stored, names, async (n) => photos[n as keyof typeof photos], async (p) => void (out += p), now);
    return out;
  }

  test('produces the same JSON as buildBackup, with or without photos', async () => {
    expect(JSON.parse(await written(['bill-a.jpg', 'bill-b.png']))).toEqual(buildBackup(stored, photos, now));
    expect(JSON.parse(await written([]))).toEqual(buildBackup(stored, {}, now));
  });

  test('the result is a valid backup', async () => {
    expect(parseBackup(await written(['bill-a.jpg'])).ok).toBe(true);
  });
});
