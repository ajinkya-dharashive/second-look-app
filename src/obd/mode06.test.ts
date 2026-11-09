import { SimulatedTransport } from '../ble/simulatedTransport';
import {
  computePass,
  isNotSupported,
  isWeak,
  MAX_MIDS,
  midName,
  parseMode06Records,
  parseSupportedMids,
  readMode06,
  scaleValue,
  sortWorstFirst,
  testMargin,
} from './mode06';
import type { Mode06Test } from './mode06Types';

/*
 * FIXTURES. These are NOT captures from a car. They are built by hand from the message layout in SAE J1979 /
 * ISO 15031-5 (reply = 46, MID, then 8-byte records: TID, UASID, value, min, max, big-endian) and printed the way an
 * ELM327 prints CAN replies (ELM327 datasheet: a length line, then "0:", "1:" frames of 7 bytes; the last frame may be
 * padded with zeros). Replace with real captures when a car is available.
 */

// Supported monitors, one CAN frame: block 00 offers MIDs 01, 02 and 20 (the pointer to the next block).
const SUPPORTED_00 = '46 00 C0 00 00 01';
// MID 21 (catalyst, bank 1), one record, multi-frame: TID 80, UASID 03 (0.01), value 150 = 1.50, min 0, max 160 = 1.60. Padded.
const CATALYST = '00A\r0: 46 21 80 03 00 96\r1: 00 00 00 A0 00 00 00';
// MID 02 (O2 sensor bank 1 sensor 2), two records, UASID 0B (0.001 V): 0.450 V in 0.100..0.900, then 0.120 V in 0.100..0.900.
const O2_TWO = '012\r0: 46 02 01 0B 01 C2\r1: 00 64 03 84 02 0B 00\r2: 78 00 64 03 84 00 00';

describe('parseSupportedMids', () => {
  test('reads the bit mask, and the last bit points to the next block', () => {
    expect(parseSupportedMids(SUPPORTED_00, 0x00)).toEqual([0x01, 0x02, 0x20]);
  });
  test('NO DATA, a negative response and a short reply are not a list', () => {
    expect(parseSupportedMids('NO DATA', 0)).toBeNull();
    expect(parseSupportedMids('7F 06 12', 0)).toBeNull();
    expect(parseSupportedMids('46 00 C0 00', 0)).toBeNull();
    expect(parseSupportedMids('UNABLE TO CONNECT', 0)).toBeNull();
  });
  test('a reply for another block is ignored', () => {
    expect(parseSupportedMids('46 20 80 00 00 00', 0x00)).toBeNull();
    expect(parseSupportedMids('46 20 80 00 00 00', 0x20)).toEqual([0x21]);
  });
});

describe('parseMode06Records', () => {
  test('a multi-frame reply with one record, padding ignored', () => {
    expect(parseMode06Records(CATALYST, 0x21)).toEqual([
      { tid: 0x80, mid: 0x21, name: midName(0x21), value: 1.5, min: 0, max: 1.6, unit: '', pass: true },
    ]);
  });

  test('several records in one reply', () => {
    const t = parseMode06Records(O2_TWO, 0x02);
    expect(t.map((x) => [x.tid, x.value, x.min, x.max, x.unit, x.pass])).toEqual([
      [1, 0.45, 0.1, 0.9, 'V', true],
      [2, 0.12, 0.1, 0.9, 'V', true],
    ]);
  });

  test('a single-frame reply with an old-style short record set, and the adapter spacing variants', () => {
    // No length line and no frame numbers: one frame carries the whole message.
    expect(parseMode06Records('46 21 80 03 00 96 00 00 00 A0', 0x21)).toHaveLength(1);
    expect(parseMode06Records('4621800300960000 00A0', 0x21)).toHaveLength(1);
    expect(parseMode06Records('46 21 80 03 00 96 00 00 00 A0\r\r>', 0x21)).toHaveLength(1);
  });

  test('an unknown UASID keeps the raw numbers, has no unit and no verdict', () => {
    const [t] = parseMode06Records('46 21 80 7E 00 10 00 01 00 20', 0x21);
    expect(t).toMatchObject({ value: 16, min: 1, max: 32, unit: '', pass: null });
  });

  test('NO DATA, a negative response and an adapter error give no tests', () => {
    expect(parseMode06Records('NO DATA', 0x21)).toEqual([]);
    expect(parseMode06Records('7F 06 12', 0x21)).toEqual([]);
    expect(parseMode06Records('7F 06 11', 0x21)).toEqual([]);
    expect(parseMode06Records('CAN ERROR', 0x21)).toEqual([]);
    expect(parseMode06Records('', 0x21)).toEqual([]);
  });

  test('a truncated reply drops the cut-off record and keeps the whole ones', () => {
    // Length says 10 bytes, only 6 arrived.
    expect(parseMode06Records('00A\r0: 46 21 80 03 00 96', 0x21)).toEqual([]);
    // Two records promised (18 bytes), the second cut short.
    const cut = '012\r0: 46 02 01 0B 01 C2\r1: 00 64 03 84 02 0B 00';
    expect(parseMode06Records(cut, 0x02).map((x) => x.tid)).toEqual([1]);
  });

  test('a reply for a different monitor is not used', () => {
    expect(parseMode06Records(CATALYST, 0x22)).toEqual([]);
  });

  test('two units answering: the same test number is kept once', () => {
    const both = `${CATALYST}\r${CATALYST}`;
    expect(parseMode06Records(both, 0x21)).toHaveLength(1);
  });
});

describe('unit and scaling', () => {
  test('values follow the J1979 scale', () => {
    expect(scaleValue(800, 0x16)).toEqual({ value: 40, unit: '°C', known: true }); // 0.1 per bit, minus 40
    expect(scaleValue(450, 0x0b)).toEqual({ value: 0.45, unit: 'V', known: true });
    expect(scaleValue(2000, 0x07)).toEqual({ value: 500, unit: 'rpm', known: true }); // 0.25 per bit
    expect(scaleValue(5000, 0x2f)).toEqual({ value: 50, unit: '%', known: true });
    expect(scaleValue(10, 0x24)).toEqual({ value: 10, unit: 'counts', known: true });
    expect(scaleValue(100, 0x12)).toEqual({ value: 100, unit: 's', known: true });
  });
  test('signed IDs read two-complement', () => {
    expect(scaleValue(0xfff6, 0x8b).value).toBe(-0.01);
    expect(scaleValue(0xfff6, 0x0b).value).toBe(65.526);
  });
  test('an ID that is not in the table is left alone', () => {
    expect(scaleValue(1234, 0x7e)).toEqual({ value: 1234, unit: '', known: false });
    expect(scaleValue(1234, 0x00)).toEqual({ value: 1234, unit: '', known: false });
    expect(scaleValue(1234, 0x2e).known).toBe(false); // yes/no flag, no scale
  });
});

describe('computePass', () => {
  test('both ends count as inside', () => {
    expect(computePass(5, 5, 10)).toBe(true);
    expect(computePass(10, 5, 10)).toBe(true);
    expect(computePass(4.99, 5, 10)).toBe(false);
    expect(computePass(10.01, 5, 10)).toBe(false);
  });
  test('no verdict without both limits', () => {
    expect(computePass(5, null, 10)).toBeNull();
    expect(computePass(5, 1, null)).toBeNull();
    expect(computePass(5, null, null)).toBeNull();
  });
});

const test1 = (o: Partial<Mode06Test>): Mode06Test => ({ tid: 1, mid: 0x21, name: 'x', value: 5, min: 0, max: 10, unit: '', pass: true, ...o });

describe('margin and weak', () => {
  test('share of the range left to the nearest limit', () => {
    expect(testMargin(test1({ value: 5, min: 2, max: 12 }))).toBeCloseTo(0.3);
    expect(testMargin(test1({ value: 11, min: 2, max: 12 }))).toBeCloseTo(0.1);
  });
  test('a lower limit of 0 is "no lower limit"', () => {
    expect(testMargin(test1({ value: 0, min: 0, max: 8 }))).toBe(1);
    expect(isWeak(test1({ value: 0, min: 0, max: 0xffff }))).toBe(false);
  });
  test('weak is a pass within a tenth of the range of a limit', () => {
    expect(isWeak(test1({ value: 9.5, min: 1, max: 10 }))).toBe(true);
    expect(isWeak(test1({ value: 5, min: 1, max: 10 }))).toBe(false);
    expect(isWeak(test1({ value: 11, min: 1, max: 10, pass: false }))).toBe(false);
    expect(isWeak(test1({ pass: null }))).toBe(false);
  });
  test('worst first: failed, then closest, then no margin', () => {
    const ok = test1({ tid: 1, value: 5 });
    const near = test1({ tid: 2, value: 9.8 });
    const bad = test1({ tid: 3, value: 12, pass: false });
    const none = test1({ tid: 4, pass: null });
    expect(sortWorstFirst([ok, none, near, bad]).map((t) => t.tid)).toEqual([3, 2, 1, 4]);
  });
});

describe('names', () => {
  test('plain words with the standard name beside them', () => {
    expect(midName(0x21)).toBe('Exhaust cleaner, bank 1 (Catalyst monitor)');
    expect(midName(0x02)).toBe('Exhaust sensor, bank 1 sensor 2 (O2 sensor monitor)');
    expect(midName(0x0d)).toBe('Exhaust sensor, bank 4 sensor 1 (O2 sensor monitor)');
    expect(midName(0xa2)).toBe('Engine misfires, cylinder 1 (Misfire monitor)');
    expect(midName(0xad)).toBe('Engine misfires, cylinder 12 (Misfire monitor)');
    expect(midName(0x39)).toMatch(/EVAP/);
    expect(midName(0x31)).toMatch(/EGR/);
    expect(midName(0x71)).toMatch(/Secondary air/);
  });
  test('an unknown monitor is named by its number', () => {
    expect(midName(0x5a)).toBe('Monitor 0x5A');
  });
});

describe('isNotSupported', () => {
  test('only a 46 reply counts as support', () => {
    expect(isNotSupported('NO DATA')).toBe(true);
    expect(isNotSupported('7F 06 12')).toBe(true);
    expect(isNotSupported(SUPPORTED_00)).toBe(false);
  });
});

describe('readMode06', () => {
  const script = (map: Record<string, string>) => {
    const asked: string[] = [];
    const ask = async (cmd: string) => {
      asked.push(cmd);
      return map[cmd] ?? 'NO DATA';
    };
    return { ask, asked };
  };

  test('a car with no Mode 06 is a normal answer', async () => {
    const { ask, asked } = script({});
    expect(await readMode06(ask, 100)).toEqual({ supported: false, tests: [] });
    expect(asked).toEqual(['0600']);
  });

  test('a timeout (empty answer) is also "not supported"', async () => {
    expect(await readMode06(async () => '', 100)).toEqual({ supported: false, tests: [] });
  });

  test('follows the block chain and reads each monitor, not the block numbers', async () => {
    const { ask, asked } = script({ '0600': SUPPORTED_00, '0620': '46 20 80 00 00 00', '0601': 'NO DATA', '0602': O2_TWO, '0621': CATALYST });
    const r = await readMode06(ask, 100);
    expect(asked).toEqual(['0600', '0620', '0601', '0602', '0621']);
    expect(r.supported).toBe(true);
    expect(r.tests.map((t) => [t.mid, t.tid])).toEqual([
      [0x02, 1],
      [0x02, 2],
      [0x21, 0x80],
    ]);
  });

  test('stops at 24 monitors', async () => {
    // Block 00 offers MIDs 01..18 (0x18 = 24 monitors) plus 25 more in block 20: only 24 are read.
    const map: Record<string, string> = { '0600': '46 00 FF FF FF 01', '0620': '46 20 FF FF FF FF' };
    const { ask, asked } = script(map);
    await readMode06(ask, 100);
    const reads = asked.filter((c) => !['0600', '0620', '0640'].includes(c));
    expect(reads).toHaveLength(MAX_MIDS);
  });

  test('stops when the time budget is used up', async () => {
    let clock = 0;
    const { ask, asked } = script({ '0600': SUPPORTED_00, '0620': '46 20 80 00 00 00', '0602': O2_TWO, '0621': CATALYST });
    const slowAsk = async (c: string) => {
      clock += 6000;
      return ask(c);
    };
    const r = await readMode06(slowAsk, 100, 10_000, () => clock);
    expect(asked.length).toBeLessThan(5);
    expect(r.supported).toBe(true);
  });
});

describe('on the simulated car', () => {
  const run = async (scenario: ConstructorParameters<typeof SimulatedTransport>[0]) => {
    const t = new SimulatedTransport(scenario, 0);
    await t.connect();
    return readMode06((c) => t.send(c), 100);
  };

  test('a car with problems has a catalyst close to its limit and a misfiring cylinder', async () => {
    const r = await run('twoCodes');
    expect(r.supported).toBe(true);
    expect(new Set(r.tests.map((t) => t.mid))).toEqual(new Set([0x01, 0x02, 0x21, 0x39, 0xa1, 0xa2]));
    expect(r.tests.find((t) => t.mid === 0x21)).toMatchObject({ value: 1.5, pass: true });
    expect(isWeak(r.tests.find((t) => t.mid === 0x21)!)).toBe(true);
    expect(r.tests.find((t) => t.mid === 0xa2)).toMatchObject({ value: 12, pass: false });
  });

  test('a healthy car passes everything with room to spare', async () => {
    const r = await run('noCodes');
    expect(r.tests.every((t) => t.pass === true && !isWeak(t))).toBe(true);
  });

  test('the noData car does not do Mode 06', async () => {
    expect(await run('noData')).toEqual({ supported: false, tests: [] });
  });
});
