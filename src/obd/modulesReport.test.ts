import { buildModulesReport, moduleName, moduleStandardName, moduleSummary } from './modulesReport';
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
