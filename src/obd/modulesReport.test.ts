import { buildModulesReport, moduleName, moduleStandardName, moduleSummary, modulesBriefLines } from './modulesReport';
import type { ModuleFound, ModulesResult } from './modulesScan';

const unit = (requestId: string, read: ModuleFound['read']): ModuleFound => ({ requestId, responseId: requestId, positive: true, read });

const result = (modules: ModuleFound[], over: Partial<ModulesResult> = {}): ModulesResult => ({
  timestamp: Date.UTC(2026, 10, 8, 10),
  protocol: 'ISO 15765-4 (CAN 11/500)',
  scannable: true,
  probed: 247,
  modules,
  cancelled: false,
  ...over,
});

test('every unit has a plain name and a standard name', () => {
  expect(moduleStandardName('7E0')).toBe('Engine control unit (ECU)');
  expect(moduleStandardName('7E1')).toBe('Transmission control unit (TCU)');
  expect(moduleStandardName('7B0')).toBe('Control unit (name not known)');
});

test('names only the engine and transmission units', () => {
  expect(moduleName('7E0')).toBe('Engine computer');
  expect(moduleName('7E1')).toBe('Gearbox computer');
  expect(moduleName('7B0')).toBe('Car computer (name not known)');
});

describe('moduleSummary', () => {
  test('no faults', () => expect(moduleSummary(unit('7E0', { kind: 'faults', dtcs: [] }))).toBe('No problems saved.'));
  test('counts active faults', () => {
    const dtcs = [
      { raw: 'D00800', sae: 'U1008', failureType: '00', status: 0x09 },
      { raw: '011100', sae: 'P0111', failureType: '00', status: 0x20 },
    ];
    expect(moduleSummary(unit('7B0', { kind: 'faults', dtcs }))).toBe('2 problems saved, 1 happening now.');
    expect(moduleSummary(unit('7B0', { kind: 'faults', dtcs: [dtcs[1]] }))).toBe('1 problem saved, none happening now.');
  });
  test('a unit that does not handle the request', () => {
    expect(moduleSummary(unit('713', { kind: 'refused', code: 0x11 }))).toMatch(/maker.s own tool/);
    expect(moduleSummary(unit('713', { kind: 'refused', code: 0x33 }))).toMatch(/refused to share/);
  });
});

describe('buildModulesReport', () => {
  test('lists each unit in the standard names, with its DTCs and status bits', () => {
    const text = buildModulesReport(
      result([unit('7B0', { kind: 'faults', dtcs: [{ raw: 'D00800', sae: 'U1008', failureType: '00', status: 0xaf }] })]),
      '2016 Honda City',
    );
    expect(text).toContain('Vehicle: 2016 Honda City');
    expect(text).toContain('1 control unit responded.');
    expect(text).toContain('Control unit (name not known)  (request 7B0, response 7B0)');
    expect(text).toContain('1 DTC stored.');
    expect(text).toContain('D00800  (U1008)  status 0xAF: Test failed, Test failed this operation cycle, Pending DTC, Confirmed DTC, Test failed since last clear, Warning indicator requested');
    expect(text).toContain('UDS service 0x19');
  });
  test('says what a refusal was, in standard terms', () => {
    const text = buildModulesReport(result([unit('713', { kind: 'refused', code: 0x11 })]), null);
    expect(text).toContain('Negative response to ReadDTCInformation (NRC 0x11).');
  });
  test('says when the car is not scannable and when stopped early', () => {
    expect(buildModulesReport(result([], { scannable: false }), null)).toContain('does not use 11-bit CAN');
    expect(buildModulesReport(result([], { cancelled: true }), null)).toContain('(stopped early)');
  });
  test('keeps the plain words for the screen', () => {
    const text = buildModulesReport(result([unit('7B0', { kind: 'faults', dtcs: [] })]), null);
    expect(text).not.toContain('Car computer');
    expect(text).not.toContain('happening now');
  });
});

describe('naming a computer from what it reports', () => {
  const id = (name: string, dataSet: string) => ({ name, partNumber: null, dataSet });
  // Names and data sets read from a 2014 Skoda Octavia.
  const seen: [string, string, string, string][] = [
    ['710', 'GW MQB High', 'EV_GatewLear', 'CAN gateway'],
    ['713', 'ESC', 'EV_Brake1UDSContiMK100ESP', 'Brakes (ABS and stability control)'],
    ['712', 'EPS_MQB_ZFLS', 'EV_SteerAssisMQB', 'Power steering'],
    ['714', 'KOMBI', 'EV_DashBoardVDDMQBAB', 'Instrument cluster (dashboard)'],
    ['70E', 'BCM MQBAB H', 'EV_BCMCONTI', 'Onboard supply and body control'],
    ['715', 'Airbag VW20', 'EV_AirbaVW20TS6VW48X', 'Airbags (SRS)'],
    ['746', 'Climatronic', 'EV_ACClimaBHBVW37X', 'Air conditioning and heating'],
    ['74A', 'TSG FS', 'EV_DCUDriveSideEWMAXCONT', 'Driver door electronics'],
    ['74B', 'TSG BFS', 'EV_DCUPasseSideEWMAXCONT', 'Front passenger door electronics'],
    ['74C', 'Sitzmemory', 'EV_SeatMemorDriveSide', 'Seat memory'],
    ['754', 'AFS-ECU', 'EV_HeadlRegulVWAFSMQB', 'Headlight levelling'],
    ['773', 'MU-S--ER', 'EV_MUStd4CPASE', 'Radio and infotainment'],
    ['70A', 'PARKHILFE 8K', 'EV_EPHVA18AU3700000', 'Parking assistant'],
    ['70C', 'Lenks. Modul', 'EV_SMLSKLOMQB', 'Steering column electronics'],
  ];

  test.each(seen)('%s (%s) is called by what it does', (requestId, name, dataSet, plain) => {
    expect(moduleName(requestId, id(name, dataSet))).toBe(plain);
    expect(moduleStandardName(requestId, id(name, dataSet))).toBe(name);
  });

  test('the engine and gearbox computers keep their plain names', () => {
    expect(moduleName('7E0', id('R4 2.0l TDI', 'EV_ECM20TDI01104L906021EB'))).toBe('Engine computer');
    expect(moduleName('7E1', id('DQ250-6F MQB', 'EV_TCMDQ250021'))).toBe('Gearbox computer');
  });

  test('an unknown data set falls back to the computer’s own name, then to the address', () => {
    expect(moduleName('7AA', id('XYZ', 'EV_Something'))).toBe('XYZ');
    expect(moduleName('7F1', { name: null, partNumber: null, dataSet: null })).toBe('Car computer (name not known)');
  });
});

describe('modulesBriefLines', () => {
  const found = (requestId: string, dataSet: string, read: ModuleFound['read']): ModuleFound => ({
    requestId, responseId: requestId, positive: true, read, identity: { name: dataSet.slice(3), partNumber: null, dataSet },
  });
  const r = (modules: ModuleFound[]): ModulesResult => ({ timestamp: 1, protocol: null, scannable: true, probed: 1, cancelled: false, modules });

  test('prints computers with problems in full and the rest on one line', () => {
    const lines = modulesBriefLines(
      r([
        found('7E0', 'EV_ECM20TDI', { kind: 'faults', dtcs: [{ raw: '004506', sae: 'P0572', failureType: '06', status: 0x2d }] }),
        found('715', 'EV_AirbaVW20', { kind: 'faults', dtcs: [] }),
        found('7F1', 'EV_None', { kind: 'refused', code: 0x31 }),
      ]),
    );
    expect(lines[0]).toContain('(7E0): 1 DTC');
    expect(lines[1]).toContain('004506 (P0572) active');
    expect(lines.join('\n')).toContain('No DTCs stored');
    expect(lines.join('\n')).toContain('Did not share their DTCs');
    expect(lines.filter((l) => l.includes('715'))).toHaveLength(0);
  });

  test('the problems happening now come first', () => {
    const faults = (status: number): ModuleFound['read'] => ({ kind: 'faults', dtcs: [{ raw: '000001', sae: 'P0000', failureType: '01', status }] });
    const lines = modulesBriefLines(r([found('746', 'EV_A', faults(0x08)), found('713', 'EV_B', faults(0x01))]));
    expect(lines[0]).toContain('(713)');
  });
});
