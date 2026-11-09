import { parseCalibrationId, parseEcuName, parsePerformanceTracking, parseVin, replyBlocks } from './fullCheck';

/*
 * Hand-built from the J1979 layout (49 <pid> <item count> <data>) and ELM327 multi-frame printing, not captured from a car.
 */
// "ECM-EngineControl" padded with three zero bytes to the 20 bytes the standard sets aside.
const ECU_NAME = '017\r0: 49 0A 01 45 43 4D\r1: 2D 45 6E 67 69 6E 65\r2: 43 6F 6E 74 72 6F 6C\r3: 00 00 00';

describe('replyBlocks', () => {
  test('joins numbered frames, cuts to the length line and ignores text lines', () => {
    expect(replyBlocks('SEARCHING...\r00A\r0: 46 21 80 03 00 96\r1: 00 00 00 A0 00 00 00\r>')).toEqual(['462180030096000000A0']);
  });
  test('single-frame replies are one block each', () => {
    expect(replyBlocks('41 0C 21 80\r41 0C 21 80')).toEqual(['410C2180', '410C2180']);
  });
  test('NO DATA gives nothing', () => expect(replyBlocks('NO DATA')).toEqual([]));
});

describe('Mode 09 ECU name (PID 0A)', () => {
  test('is read as text without the padding', () => expect(parseEcuName(ECU_NAME)).toBe('ECM-EngineControl'));
  test('NO DATA and negative responses give null', () => {
    expect(parseEcuName('NO DATA')).toBeNull();
    expect(parseEcuName('7F 09 12')).toBeNull();
  });
  test('an all-padding name is null', () => expect(parseEcuName('0: 49 0A 01 00 00 00')).toBeNull());
});

describe('Mode 09 in-use performance tracking (PID 08)', () => {
  const counters = (n: number) => ['49 08', n.toString(16).padStart(2, '0'), '03 E8 01 F4', ...new Array(Math.max(0, n - 2)).fill('00 00')].join(' ');
  test('reads the first two counters', () => expect(parsePerformanceTracking(counters(0x14))).toEqual({ obdConditions: 1000, ignitionCycles: 500 }));
  test('a reply cut short is refused rather than guessed', () => {
    expect(parsePerformanceTracking('49 08 14 03 E8')).toBeNull();
    expect(parsePerformanceTracking('NO DATA')).toBeNull();
    expect(parsePerformanceTracking('49 08 01 03 E8')).toBeNull();
  });
});

test('VIN and calibration ID still read the same way after the framing helper was shared', () => {
  expect(parseVin('014\r0: 49 02 01 57 56 57\r1: 5A 5A 5A 31 4B 5A 36\r2: 57 30 30 30 30 30 31')).toBe('WVWZZZ1KZ6W000001');
  expect(parseCalibrationId('0: 49 04 01 36 31 41\r1: 30 33 31 00 00')).toBe('61A031');
});
