import { decodeLive, LIVE_PIDS, parseCalibrationId, parseEcuName, parseVin, replyFrom, unitPayloads } from './fullCheck';
import type { FullCheckResult } from './fullScan';
import { fullVerdict } from './fullVerdict';

const hex = (n: number) => n.toString(16).padStart(2, '0').toUpperCase();
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));

/** The frames a unit prints with headers on for a message: a single frame, or a first frame and numbered follow-ups. */
function frames(address: string, bytes: number[]): string {
  if (bytes.length <= 7) return `${address} ${[bytes.length, ...bytes].map(hex).join(' ')}`;
  const out = [`${address} ${[0x10 | (bytes.length >> 8), bytes.length & 0xff, ...bytes.slice(0, 6)].map(hex).join(' ')}`];
  for (let i = 6, n = 1; i < bytes.length; i += 7, n++) {
    const chunk = bytes.slice(i, i + 7);
    while (chunk.length < 7) chunk.push(0xaa);
    out.push(`${address} ${[0x20 | (n & 0xf), ...chunk].map(hex).join(' ')}`);
  }
  return out.join('\r');
}

const calibration = (id: string) => [0x49, 0x04, 0x01, ...ascii(id)];
const name = (s: string) => [0x49, 0x0a, 0x01, ...ascii(s), 0];

// Both units answer one request; the gearbox computer's frames arrive between the engine's.
const both = (engine: string, gearbox: string) => {
  const e = engine.split('\r');
  const g = gearbox.split('\r');
  return [e[0], g[0], ...e.slice(1), ...g.slice(1)].join('\r');
};

describe('replies from several control units', () => {
  const raw = both(frames('7E8', calibration('04L021EB9970ACBJ')), frames('7E9', calibration('0D9300041P  4507')));

  test('each unit is read on its own', () => {
    const units = unitPayloads(raw);
    expect(units.map((u) => u.address)).toEqual(['7E8', '7E9']);
  });

  test('the engine computer is preferred for identity readings', () => {
    expect(parseCalibrationId(replyFrom(raw, 'engine'))).toBe('04L021EB9970ACBJ');
  });

  test('the ECU name is the engine computer’s, not a mix', () => {
    const names = both(frames('7E8', name('ECM-EngineControl')), frames('7E9', name('TCM-TransmisCtrl')));
    expect(parseEcuName(replyFrom(names, 'engine'))).toBe('ECM-EngineControl');
  });

  test('when the engine computer is silent the first unit that answered is used', () => {
    expect(parseCalibrationId(replyFrom(frames('7E9', calibration('0D9300041P  4507')), 'engine'))).toBe('0D9300041P  4507');
  });

  test('the VIN is read from a multi-frame reply', () => {
    const vin = 'TMBBJHNE1EA007565';
    expect(parseVin(replyFrom(frames('7E8', [0x49, 0x02, 0x01, ...ascii(vin)]), 'engine'))).toBe(vin);
  });

  test('every unit’s fault codes come out as separate messages', () => {
    const codes = replyFrom('7E8 04 43 01 01 71\r7E9 04 43 01 03 00', 'all');
    expect(codes.split('\r')).toEqual(['43 01 01 71', '43 01 03 00']);
  });

  test('replies without addresses are left alone', () => {
    for (const plain of ['NO DATA', '41 0C 1A F8', 'UNABLE TO CONNECT']) expect(replyFrom(plain, 'engine')).toBe(plain);
  });

  test('"response pending" notes before the real answer are dropped', () => {
    expect(replyFrom('7E8 03 7F 19 78\r7E8 05 59 02 FF 00 11', 'engine')).toBe('59 02 FF 00 11');
  });
});

test('a control module voltage of 0 V is not a reading', () => {
  const pid42 = LIVE_PIDS.find((p) => p.pid === 0x42)!;
  expect(decodeLive('41 42 00 00', pid42)).toBeNull();
  expect(decodeLive('41 42 33 F4', pid42)).toBe(13.3);
});

describe('the engine computer not answering', () => {
  const base = (responders: string[]): FullCheckResult => ({
    timestamp: 1, vin: null, calibrationId: null, supported: [], status: null, stored: [], pending: [], permanent: [],
    freeze: null, live: [], responders, batteryVolts: null,
  });

  test('is not called safe to drive', () => {
    const v = fullVerdict(base(['7E9']));
    expect(v.level).not.toBe('ok');
    expect(v.headline).toBe('Not fully checked');
    expect(v.findings.some((f) => f.id === 'engine-silent')).toBe(true);
  });

  test('does not change the answer when the engine computer replied', () => {
    expect(fullVerdict(base(['7E8', '7E9'])).headline).toBe('Safe to drive');
  });

  test('does not change the answer when the units are not known', () => {
    expect(fullVerdict(base([])).headline).toBe('Safe to drive');
  });
});
