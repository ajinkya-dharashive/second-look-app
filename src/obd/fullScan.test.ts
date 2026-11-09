import { SimulatedTransport } from '../ble/simulatedTransport';
import type { DtcEntry } from '../dtc/dtcDatabase';
import { FullStepId, runFullCheck } from './fullScan';
import { ScanError } from './scanError';

const lookup = (code: string) => ({ code, short_description: `desc ${code}` }) as DtcEntry;

describe('runFullCheck on the simulated car with two codes', () => {
  test('reads every part of the check', async () => {
    const steps: FullStepId[] = [];
    const r = await runFullCheck(new SimulatedTransport('twoCodes', 0), lookup, (s) => steps.push(s));

    expect(steps).toEqual(['connect', 'supported', 'readiness', 'mode06', 'codes', 'live', 'info', 'units']);
    expect(r.stored.map((e) => e.code)).toEqual(['P0171', 'P0300']);
    expect(r.pending.map((e) => e.code)).toEqual(['P0420']);
    expect(r.permanent.map((e) => e.code)).toEqual(['P0171']);
    expect(r.status).toMatchObject({ milOn: true, codeCount: 2 });
    expect(r.status?.monitors.filter((m) => !m.ready).map((m) => m.name)).toEqual(['Exhaust cleaner (catalytic converter)', 'Fuel tank vapour leak test']);
    expect(r.freeze).toMatchObject({ code: 'P0171', rpm: 2144 });
    expect(r.vin).toBe('WVWZZZ1KZ6W000001');
    expect(r.calibrationId).toBe('61A031');
    expect(r.responders).toEqual(['7E8', '7E9']);
    expect(r.batteryVolts).not.toBeNull();
  });

  test('follows the chain of supported ranges and reads each offered sensor', async () => {
    const r = await runFullCheck(new SimulatedTransport('twoCodes', 0), lookup);
    // 0x20, 0x40 and 0x42 are only reachable through the second and third ranges.
    expect(r.supported).toEqual(expect.arrayContaining([0x04, 0x21, 0x42, 0x5c]));
    const byLabel = Object.fromEntries(r.live.map((l) => [l.label, l.value]));
    expect(byLabel['Engine temperature']).toBe(88);
    expect(byLabel['Engine speed']).toBe(2144);
    expect(byLabel['Car computer voltage']).toBe(14.5);
    expect(byLabel['Distance since problems were last erased']).toBe(2600);
    expect(byLabel['Oil temperature']).toBe(90);
  });
});

test('a healthy car shows no codes and every test done', async () => {
  const r = await runFullCheck(new SimulatedTransport('noCodes', 0), lookup);
  expect(r.stored).toEqual([]);
  expect(r.pending).toEqual([]);
  expect(r.permanent).toEqual([]);
  expect(r.freeze).toBeNull();
  expect(r.status).toMatchObject({ milOn: false, codeCount: 0 });
  expect(r.status?.monitors.every((m) => m.ready)).toBe(true);
});

test('a link that drops part way is reported as lost, not as a clean car', async () => {
  await expect(runFullCheck(new SimulatedTransport('dropsMidScan', 0), lookup)).rejects.toMatchObject({ name: 'ScanError', kind: 'lost' });
});

test('an adapter that never answers its setup is reported as an init failure', async () => {
  const run = runFullCheck(new SimulatedTransport('initFails', 0), lookup);
  await expect(run).rejects.toBeInstanceOf(ScanError);
  await expect(runFullCheck(new SimulatedTransport('initFails', 0), lookup)).rejects.toMatchObject({ kind: 'init' });
});

test('leaving the screen stops the check and lets go of the adapter', async () => {
  const t = new SimulatedTransport('twoCodes', 0);
  const leave = new AbortController();
  const disconnect = jest.spyOn(t, 'disconnect');
  const run = runFullCheck(t, lookup, (step) => step === 'codes' && leave.abort(), leave.signal);
  await expect(run).rejects.toMatchObject({ name: 'ScanError', kind: 'cancelled' });
  expect(disconnect).toHaveBeenCalled();
});

describe('why a connection failed', () => {
  const failing = (name: string, message: string) => {
    const t = new SimulatedTransport('noCodes', 0);
    t.connect = async () => {
      const e = new Error(message);
      e.name = name;
      throw e;
    };
    return t;
  };
  test('Bluetooth being off is its own answer, not "device not found"', async () => {
    await expect(runFullCheck(failing('BleStateError', 'Bluetooth is turned off'), lookup)).rejects.toMatchObject({ kind: 'bluetooth' });
  });
  test('a refused permission is reported as such', async () => {
    await expect(runFullCheck(failing('BlePermissionError', 'denied'), lookup)).rejects.toMatchObject({ kind: 'permission' });
  });
  test('anything else means the adapter was not found', async () => {
    await expect(runFullCheck(failing('Error', 'nothing nearby'), lookup)).rejects.toMatchObject({ kind: 'connect' });
  });
});
