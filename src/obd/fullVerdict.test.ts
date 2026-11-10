import type { DtcEntry } from '../dtc/dtcDatabase';
import type { FullCheckResult } from './fullScan';
import { COMMON_CAUSES, fullVerdict } from './fullVerdict';
import { healthScore, verdict } from './health';

const entry = (code: string, urgency: DtcEntry['urgency'] = 'Moderate', extra: Partial<DtcEntry> = {}): DtcEntry => ({
  code,
  short_description: `desc ${code}`,
  explanation: `explain ${code}`,
  likely_causes: [],
  urgency,
  category: 'Engine',
  ...extra,
});

const live = (pid: number, value: number) => ({ pid, label: `L${pid}`, standard: `S${pid}`, unit: '', value });

const base = (over: Partial<FullCheckResult> = {}): FullCheckResult => ({
  timestamp: 1,
  vin: null,
  calibrationId: null,
  supported: [],
  status: null,
  stored: [],
  pending: [],
  permanent: [],
  freeze: null,
  live: [],
  responders: [],
  batteryVolts: null,
  ...over,
});

const ids = (r: FullCheckResult) => fullVerdict(r).findings.map((f) => f.id);
const monitor = (standard: string, ready: boolean, name = standard) => ({ name, standard, ready });

describe('code part agrees with the quick scan', () => {
  test.each([
    [[]],
    [[entry('P0001', 'Low')]],
    [[entry('P0002', 'Moderate')]],
    [[entry('P0003', 'Critical'), entry('P0004', 'Low')]],
  ])('same level, headline and score for %j', (stored) => {
    const v = fullVerdict(base({ stored }));
    expect(v.level).toBe(verdict(stored).level);
    expect(v.headline).toBe(verdict(stored).headline);
    expect(v.score).toBe(healthScore(stored));
  });
});

describe('never safe with a Critical code', () => {
  test('stored', () => expect(fullVerdict(base({ stored: [entry('P0300', 'Critical')] })).level).toBe('stop'));
  test('permanent only', () => expect(fullVerdict(base({ permanent: [entry('P0300', 'Critical')] })).level).toBe('stop'));
  test('pending only is at least careful', () => {
    const v = fullVerdict(base({ pending: [entry('P0300', 'Critical')] }));
    expect(v.level).not.toBe('ok');
    expect(v.headline).not.toMatch(/safe/i);
  });
  test('do_not_drive stops', () => expect(fullVerdict(base({ stored: [entry('P0001', 'Low', { do_not_drive: true })] })).level).toBe('stop'));
});

describe('MIL with no codes', () => {
  const status = (milOn: boolean) => ({ milOn, codeCount: 0, diesel: false, monitors: [] });
  test('flags it', () => {
    const v = fullVerdict(base({ status: status(true) }));
    expect(ids(base({ status: status(true) }))).toContain('mil-no-codes');
    expect(v.level).toBe('careful');
  });
  test('not when the light is off', () => expect(ids(base({ status: status(false) }))).not.toContain('mil-no-codes'));
  test('not when codes exist', () => expect(ids(base({ status: status(true), stored: [entry('P0001')] }))).not.toContain('mil-no-codes'));
});

describe('permanent codes', () => {
  test('flagged, and the answer is not ok', () => {
    const r = base({ permanent: [entry('P0420', 'Low')] });
    expect(ids(r)).toContain('permanent');
    expect(fullVerdict(r).level).toBe('careful');
    expect(fullVerdict(r).findings.find((f) => f.id === 'permanent')?.why).toMatch(/cannot be erased/);
  });
  test('absent when none', () => expect(ids(base({ stored: [entry('P0420', 'Low')] }))).not.toContain('permanent'));
});

describe('pending only', () => {
  test('says watch it', () => {
    const r = base({ pending: [entry('P0171', 'Low')] });
    expect(ids(r)).toContain('pending-only');
    expect(fullVerdict(r).level).toBe('ok');
  });
  test('not when something is stored', () => expect(ids(base({ stored: [entry('P0001')], pending: [entry('P0171')] }))).not.toContain('pending-only'));
});

describe('readiness monitors', () => {
  const status = (monitors: ReturnType<typeof monitor>[], diesel = false) => ({ milOn: false, codeCount: 0, diesel, monitors });
  test('counts the unfinished ones', () => {
    const r = base({ status: status([monitor('Catalyst', false), monitor('Oxygen sensor', false), monitor('Misfire', true)]) });
    const f = fullVerdict(r).findings.find((x) => x.id === 'readiness');
    expect(f?.title).toMatch(/^2 of 3/);
    expect(f?.level).toBe('note');
  });
  test('nothing when all are finished', () => expect(ids(base({ status: status([monitor('Catalyst', true)]) }))).not.toContain('readiness'));
  test('ignores tests that do not apply to this kind of engine', () => {
    expect(ids(base({ status: status([monitor('Catalyst', false)], true) }))).not.toContain('readiness');
    expect(ids(base({ status: status([monitor('PM filter', false)], false) }))).not.toContain('readiness');
    expect(ids(base({ status: status([monitor('PM filter', false)], true) }))).toContain('readiness');
  });
});

describe('fuel trims', () => {
  test('far from zero is flagged, with the cause in plain words', () => {
    const f = fullVerdict(base({ live: [live(0x07, 14)] })).findings.find((x) => x.id === 'fuel-trim');
    expect(f?.title).toMatch(/adding/);
    expect(f?.why).toMatch(/air leak/);
  });
  test('negative trim', () => expect(fullVerdict(base({ live: [live(0x06, -12)] })).findings.find((x) => x.id === 'fuel-trim')?.title).toMatch(/cutting/));
  test('small trims are fine', () => expect(ids(base({ live: [live(0x06, 4), live(0x07, -6)] }))).not.toContain('fuel-trim'));
});

describe('coolant', () => {
  test('very hot means stop', () => {
    const v = fullVerdict(base({ live: [live(0x05, 118)] }));
    expect(v.level).toBe('stop');
    expect(v.findings[0].id).toBe('coolant-hot');
  });
  test('hot means careful', () => expect(fullVerdict(base({ live: [live(0x05, 108)] })).level).toBe('careful'));
  test('normal is fine', () => {
    expect(fullVerdict(base({ live: [live(0x05, 90)] })).level).toBe('ok');
    expect(ids(base({ live: [live(0x05, 90)] }))).not.toContain('coolant-cold');
  });
  test('never warming up under load', () => expect(ids(base({ live: [live(0x05, 55), live(0x0c, 2000), live(0x04, 50)] }))).toContain('coolant-cold'));
  test('cold with the engine idle is just a cold start', () => expect(ids(base({ live: [live(0x05, 40), live(0x0c, 800), live(0x04, 18)] }))).not.toContain('coolant-cold'));
  test('thermostat code', () => expect(ids(base({ stored: [entry('P0128', 'Low')] }))).toContain('coolant-cold'));
});

describe('battery', () => {
  test('engine off, low', () => expect(ids(base({ batteryVolts: 11.6, live: [live(0x0c, 0)] }))).toContain('battery'));
  test('engine off, healthy', () => expect(ids(base({ batteryVolts: 12.5, live: [live(0x0c, 0)] }))).not.toContain('battery'));
  test('engine on, low', () => expect(ids(base({ batteryVolts: 12.6, live: [live(0x0c, 900)] }))).toContain('battery'));
  test('engine on, high', () => expect(fullVerdict(base({ batteryVolts: 15.2, live: [live(0x0c, 900)] })).findings.find((f) => f.id === 'battery')?.title).toMatch(/too hard/));
  test('engine on, healthy', () => expect(ids(base({ batteryVolts: 14.1, live: [live(0x0c, 900)] }))).not.toContain('battery'));
  test('engine state unknown: no guess', () => expect(ids(base({ batteryVolts: 12.6 }))).not.toContain('battery'));
});

describe('common causes', () => {
  test('has 8 to 12 groups', () => {
    expect(COMMON_CAUSES.length).toBeGreaterThanOrEqual(8);
    expect(COMMON_CAUSES.length).toBeLessThanOrEqual(12);
  });
  test('two misfire codes become one finding', () => {
    const v = fullVerdict(base({ stored: [entry('P0301', 'Critical'), entry('P0302', 'Critical'), entry('P0171', 'Low')] }));
    const g = v.findings.find((f) => f.id === 'group:misfire');
    expect(g?.related).toEqual(['P0301', 'P0302']);
    expect(v.findings.some((f) => f.id === 'code:P0301')).toBe(false);
    expect(v.findings.some((f) => f.id === 'code:P0171')).toBe(true);
  });
  test('one misfire code with a bad fuel trim is grouped', () => {
    expect(ids(base({ stored: [entry('P0301')], live: [live(0x07, 15)] }))).toContain('group:misfire');
  });
  test('one misfire code alone is not', () => expect(ids(base({ stored: [entry('P0301')] }))).toEqual(['code:P0301']));
  test('lean codes with an air-flow sensor code', () => {
    expect(fullVerdict(base({ stored: [entry('P0171'), entry('P0102')] })).findings.find((f) => f.id === 'group:lean')?.related).toEqual(['P0171', 'P0102']);
  });
  test('a group is as serious as its worst code', () => {
    expect(fullVerdict(base({ stored: [entry('P0440', 'Low'), entry('P0442', 'Low')] })).findings[0].level).toBe('note');
    expect(fullVerdict(base({ stored: [entry('P0301', 'Low'), entry('P0302', 'Low')] })).findings[0].level).toBe('careful');
  });
});

describe('all good and ordering', () => {
  test('clean car', () => {
    const v = fullVerdict(base());
    expect(v.level).toBe('ok');
    expect(v.score).toBe(100);
    expect(v.findings.map((f) => f.level)).toEqual(['good']);
  });
  test('findings are ranked most serious first', () => {
    const v = fullVerdict(base({ stored: [entry('P0001', 'Low'), entry('P0002', 'Critical'), entry('P0003', 'Moderate')] }));
    expect(v.findings.map((f) => f.level)).toEqual(['stop', 'careful', 'note']);
  });
  test('score never looks healthy while the answer is careful', () => {
    expect(fullVerdict(base({ live: [live(0x05, 108)] })).score).toBeLessThanOrEqual(80);
  });
});

describe('without the optional data from other plans', () => {
  test('works with no mode06, vinInfo or do_not_drive', () => {
    const r = base({ stored: [entry('P0001')] });
    expect(r.mode06).toBeUndefined();
    expect(() => fullVerdict(r)).not.toThrow();
  });
  test('failed Mode 06 tests add a note when present', () => {
    const mode06 = { supported: true, tests: [{ tid: 1, mid: 1, name: 'x', value: 5, min: 0, max: 1, unit: '', pass: false }] };
    expect(ids(base({ mode06 }))).toContain('mode06');
    expect(ids(base({ mode06: { supported: true, tests: [] } }))).not.toContain('mode06');
  });
});

describe('the car’s other computers', () => {
  const unit = (requestId: string, dataSet: string, faults: [string, number][]): NonNullable<FullCheckResult['modules']>['modules'][number] => ({
    requestId,
    responseId: requestId,
    positive: true,
    identity: { name: null, partNumber: null, dataSet },
    read: { kind: 'faults', dtcs: faults.map(([raw, status]) => ({ raw, sae: `P${raw.slice(0, 4)}`.slice(0, 5), failureType: raw.slice(4), status })) },
  });
  const withModules = (modules: ReturnType<typeof unit>[]): FullCheckResult => ({ ...base(), modules: { timestamp: 1, protocol: null, scannable: true, probed: 1, cancelled: false, modules } });

  test('a problem happening now in the brakes makes the answer "drive carefully"', () => {
    const v = fullVerdict(withModules([unit('713', 'EV_Brake1UDSContiMK100ESP', [['004B14', 0x01]])]));
    expect(v.level).toBe('careful');
    expect(v.findings.some((f) => f.id === 'module:713' && f.level === 'careful')).toBe(true);
    expect(v.score).toBeLessThan(100);
  });

  test('a problem happening now in a comfort computer is only a note', () => {
    const v = fullVerdict(withModules([unit('746', 'EV_ACClimaBHBVW37X', [['050707', 0x09]])]));
    expect(v.level).toBe('ok');
    expect(v.findings.find((f) => f.id === 'module:746')?.level).toBe('note');
  });

  test('older records are one note, not one finding each, and do not change the answer', () => {
    const v = fullVerdict(withModules([unit('746', 'EV_ACClimaBHBVW37X', [['050707', 0x08], ['100104', 0x08]]), unit('70E', 'EV_BCMCONTI', [['020102', 0x28]])]));
    expect(v.level).toBe('ok');
    const notes = v.findings.filter((f) => f.id.startsWith('module'));
    expect(notes.map((f) => f.id)).toEqual(['modules-older']);
    expect(notes[0].title).toContain('3 older saved problems');
  });

  test('computers with nothing saved add nothing', () => {
    const v = fullVerdict(withModules([unit('715', 'EV_AirbaVW20TS6VW48X', [])]));
    expect(v.headline).toBe('Safe to drive');
    expect(v.findings.map((f) => f.id)).toEqual(['all-good']);
  });

  test('a car whose other computers cannot be reached says so, once', () => {
    const r: FullCheckResult = { ...base(), modules: { timestamp: 1, protocol: null, scannable: false, probed: 0, cancelled: false, modules: [] } };
    expect(fullVerdict(r).findings.map((f) => f.id)).toEqual(['modules-unread']);
  });

  test('a failed read of the other computers is a note, not an error', () => {
    expect(fullVerdict({ ...base(), modulesNote: 'could not be read' }).findings.map((f) => f.id)).toEqual(['modules-unread']);
  });
});
