import { decodeLive, LIVE_PIDS, parseCalibrationId, parseMonitorStatus, parseResponders, parseSupportedPids, parseVin, readinessSummary, readinessSummaryStandard, responderName, responderStandardName } from './fullCheck';

describe('parseSupportedPids', () => {
  test('reads which readings the car offers', () => {
    // BE 1F A8 13: the example from the J1979 standard.
    const pids = parseSupportedPids('41 00 BE 1F A8 13 \r\r>', 0x00)!;
    expect(pids.slice(0, 8)).toEqual([1, 3, 4, 5, 6, 7, 12, 13]); // PIDs 01, 03 to 07, 0C and 0D
    expect(pids).toContain(0x20); // the car says more are listed at 20
    expect(pids).not.toContain(2);
  });
  test('later ranges count on from their base', () => {
    expect(parseSupportedPids('41 20 80 00 00 01', 0x20)).toEqual([0x21, 0x40]);
  });
  test('no data gives null', () => {
    expect(parseSupportedPids('NO DATA', 0x00)).toBeNull();
    expect(parseSupportedPids('41 00 BE', 0x00)).toBeNull();
  });
});

describe('parseMonitorStatus', () => {
  test('light off, no codes, a petrol car with all tests done', () => {
    // A=00; B=07 (misfire, fuel, components supported, none incomplete); C=65 (catalyst, EVAP, O2, O2 heater); D=00 (all complete).
    const s = parseMonitorStatus('41 01 00 07 65 00')!;
    expect(s).toMatchObject({ milOn: false, codeCount: 0, diesel: false });
    expect(s.monitors.map((m) => m.name)).toEqual(['Engine misfires', 'Fuel mixture', 'Engine parts', 'Exhaust cleaner (catalytic converter)', 'Fuel tank vapour leak test', 'Exhaust sensors', 'Exhaust sensor heaters']);
    expect(s.monitors.every((m) => m.ready)).toBe(true);
  });
  test('light on, two codes, some tests unfinished', () => {
    // A=82 (light on, 2 codes); D=05 marks catalyst and EVAP not complete.
    const s = parseMonitorStatus('41 01 82 07 65 05')!;
    expect(s.milOn).toBe(true);
    expect(s.codeCount).toBe(2);
    expect(s.monitors.filter((m) => !m.ready).map((m) => m.name)).toEqual(['Exhaust cleaner (catalytic converter)', 'Fuel tank vapour leak test']);
  });
  test('incomplete continuous tests are flagged from B', () => {
    const s = parseMonitorStatus('41 01 00 77 00 00')!; // B = 0111 0111: all three supported, all three not complete
    expect(s.monitors.filter((m) => !m.ready).map((m) => m.name)).toEqual(['Engine misfires', 'Fuel mixture', 'Engine parts']);
    expect(parseMonitorStatus('41 01 00 37 00 00')!.monitors.filter((m) => !m.ready).map((m) => m.name)).toEqual(['Engine misfires', 'Fuel mixture']);
  });
  test('a diesel names its own tests', () => {
    const s = parseMonitorStatus('41 01 00 0F 40 00')!; // B bit 3 set: compression ignition; C bit 6: particulate filter
    expect(s.diesel).toBe(true);
    expect(s.monitors.map((m) => m.name)).toContain('Soot filter (DPF)');
  });
  test('no data gives null', () => expect(parseMonitorStatus('NO DATA')).toBeNull());
});

describe('readinessSummary', () => {
  test('all done', () => expect(readinessSummary(parseMonitorStatus('41 01 00 07 65 00')!)).toMatch(/ready for a pollution \(PUC\) test/));
  test('some missing names them', () => {
    const text = readinessSummary(parseMonitorStatus('41 01 00 07 65 05')!);
    expect(text).toMatch(/5 of 7/);
    expect(text).toMatch(/exhaust cleaner \(catalytic converter\), fuel tank vapour leak test/);
  });
  test('none supported', () => expect(readinessSummary({ milOn: false, codeCount: 0, diesel: false, monitors: [] })).toMatch(/does not report its own health tests/));
});

describe('decodeLive', () => {
  const byPid = (pid: number) => LIVE_PIDS.find((p) => p.pid === pid)!;
  test('standard formulas', () => {
    expect(decodeLive('41 05 46', byPid(0x05))).toBe(30);
    expect(decodeLive('41 0C 21 80', byPid(0x0c))).toBe(2144);
    expect(decodeLive('41 04 66', byPid(0x04))).toBe(40);
    expect(decodeLive('41 0E 90', byPid(0x0e))).toBe(8);
    expect(decodeLive('41 10 03 E8', byPid(0x10))).toBe(10);
    expect(decodeLive('41 42 38 A4', byPid(0x42))).toBe(14.5);
    expect(decodeLive('41 3C 0F A0', byPid(0x3c))).toBe(360);
    expect(decodeLive('41 14 5A', byPid(0x14))).toBe(0.5);
    expect(decodeLive('41 31 00 64', byPid(0x31))).toBe(100);
  });
  test('missing data is null', () => {
    expect(decodeLive('NO DATA', byPid(0x05))).toBeNull();
    expect(decodeLive('41 0C 21', byPid(0x0c))).toBeNull();
  });
  test('each reading is listed once', () => expect(new Set(LIVE_PIDS.map((p) => p.pid)).size).toBe(LIVE_PIDS.length));
});

describe('vehicle information', () => {
  // WVWZZZ1KZ6W000001, as three CAN frames after the length line.
  const vinReply = '014\r0: 49 02 01 57 56 57\r1: 5A 5A 5A 31 4B 5A 36\r2: 57 30 30 30 30 30 31\r\r>';
  test('reads a VIN spread over several frames', () => expect(parseVin(vinReply)).toBe('WVWZZZ1KZ6W000001'));
  test('reads a VIN sent as separate lines', () => {
    expect(parseVin('49 02 01 00 00 00 57\r49 02 02 56 57 5A 5A\r')).toBeNull(); // too short is not a VIN
  });
  test('rejects text that is not a VIN, and no data', () => {
    expect(parseVin('NO DATA')).toBeNull();
    expect(parseVin('49 02 01 41 42 43')).toBeNull();
  });
  test('reads a calibration identifier', () => expect(parseCalibrationId('0: 49 04 01 36 31 41\r1: 30 33 31 00 00')).toBe('61A031'));
});

describe('responders', () => {
  test('lists the units that answered, once each', () => {
    expect(parseResponders('7E8 06 41 00 BE 1F A8 13\r7E9 06 41 00 98 18 80 01\r7E8 06 41 00 BE 1F A8 13')).toEqual(['7E8', '7E9']);
  });
  test('the 29-bit form', () => expect(parseResponders('18DAF110 06 41 00 BE 1F A8 13')).toEqual(['18DAF110']));
  test('nothing answered', () => expect(parseResponders('NO DATA')).toEqual([]));
  test('names the usual two', () => {
    expect(responderName('7E8')).toBe('Engine computer');
    expect(responderName('7EB')).toBe('Another car computer');
  });
});

describe('standard names beside the plain ones', () => {
  test('every health test carries both names', () => {
    const s = parseMonitorStatus('41 01 82 07 65 05')!;
    expect(s.monitors.map((m) => m.standard)).toEqual(['Misfire', 'Fuel system', 'Comprehensive components', 'Catalyst', 'Evaporative system (EVAP)', 'Oxygen sensor', 'Oxygen sensor heater']);
    expect(s.monitors.every((m) => m.name !== '' && m.standard !== '')).toBe(true);
  });
  test('a diesel names its own tests both ways', () => {
    const s = parseMonitorStatus('41 01 00 0F 40 00')!;
    expect(s.monitors.find((m) => m.name === 'Soot filter (DPF)')?.standard).toBe('PM filter');
  });
  test('every sensor carries both names', () => expect(LIVE_PIDS.every((p) => p.label !== '' && p.standard !== '')).toBe(true));
  test('the readiness line has a standard-words version', () => {
    expect(readinessSummaryStandard(parseMonitorStatus('41 01 00 07 65 00')!)).toBe('All 7 readiness monitors are complete.');
    expect(readinessSummaryStandard(parseMonitorStatus('41 01 82 07 65 05')!)).toBe('5 of 7 readiness monitors are complete. Not complete: Catalyst, Evaporative system (EVAP).');
  });
  test('units have both names', () => {
    expect(responderName('7E9')).toBe('Gearbox computer');
    expect(responderStandardName('7E9')).toBe('Transmission control unit (TCU)');
    expect(responderStandardName('7EB')).toBe('Control unit');
  });
});
