import { SimulatedTransport, SimScenario } from '../ble/simulatedTransport';
import type { DtcEntry } from '../dtc/dtcDatabase';
import { runFullCheck } from './fullScan';
import { buildFullReport } from './fullReport';

const lookup = (code: string) => ({ code, short_description: `desc ${code}` }) as DtcEntry;

describe('Mode 06, Mode 09 and freeze frame in the full check', () => {
  test('a car with problems gives test results, the ECU name and a fuller freeze frame', async () => {
    const r = await runFullCheck(new SimulatedTransport('twoCodes', 0), lookup);
    expect(r.mode06?.supported).toBe(true);
    expect(r.mode06?.tests).toHaveLength(7);
    expect(r.extra?.ecuName).toBe('ECM-EngineControl');
    expect(r.extra?.performanceTracking).toEqual({ obdConditions: 1000, ignitionCycles: 500 });
    expect(r.freeze).toMatchObject({ code: 'P0171', mapKpa: 35, intakeTempC: 30, throttlePct: 25.1, runTimeSec: 120, fuelSystem: 'Closed loop (using the exhaust sensors)' });
  });

  test('the report lists the tests, worst first, and the extra readings', async () => {
    const r = await runFullCheck(new SimulatedTransport('twoCodes', 0), lookup);
    const text = buildFullReport(r, null, new Date(0));
    expect(text).toContain('ON-BOARD TEST RESULTS (mode 06)');
    expect(text.indexOf('[FAIL] Engine misfires, cylinder 1')).toBeLessThan(text.indexOf('[PASS, near limit] Exhaust cleaner, bank 1'));
    expect(text.indexOf('[PASS, near limit] Exhaust cleaner, bank 1')).toBeLessThan(text.indexOf('[PASS] Exhaust sensor, bank 1 sensor 1'));
    expect(text).toContain('Intake manifold absolute pressure: 35 kPa');
    expect(text).toContain('ECU name: ECM-EngineControl');
  });

  test.each<SimScenario>(['twoCodes', 'multiFrame', 'noCodes', 'noData'])('the check completes on %s', async (scenario) => {
    const r = await runFullCheck(new SimulatedTransport(scenario, 0), lookup);
    expect(r.mode06).toBeDefined();
  });

  test('the noData car says Mode 06 is not supported and the report says so', async () => {
    const r = await runFullCheck(new SimulatedTransport('noData', 0), lookup);
    expect(r.mode06).toEqual({ supported: false, tests: [] });
    expect(buildFullReport(r, null, new Date(0))).toContain('Not supported by this vehicle.');
  });

  test('a healthy car has no freeze frame and no extra freeze lines', async () => {
    const r = await runFullCheck(new SimulatedTransport('noCodes', 0), lookup);
    expect(r.freeze).toBeNull();
    expect(buildFullReport(r, null, new Date(0))).not.toContain('FREEZE FRAME, MORE READINGS');
  });

  test('a Mode 06 request that goes wrong does not fail the check', async () => {
    const t = new SimulatedTransport('twoCodes', 0);
    const send = t.send.bind(t);
    t.send = async (cmd: string, timeoutMs?: number) => {
      if (/^06/.test(cmd)) return 'UNABLE TO CONNECT';
      return send(cmd);
    };
    const r = await runFullCheck(t, lookup);
    expect(r.mode06).toEqual({ supported: false, tests: [] });
    expect(r.stored).toHaveLength(2);
  });

  test('the freeze frame is read when the light is on but no code is stored', async () => {
    const t = new SimulatedTransport('twoCodes', 0);
    const send = t.send.bind(t);
    const asked: string[] = [];
    t.send = async (cmd: string, timeoutMs?: number) => {
      asked.push(cmd);
      // The light is on (readiness reply, from the car), yet the stored-code list is empty.
      if (cmd === '03') return '43 00 00 00 00 00 00';
      return send(cmd);
    };
    const r = await runFullCheck(t, lookup);
    expect(r.stored).toEqual([]);
    expect(r.status?.milOn).toBe(true);
    expect(asked).toContain('0202');
    expect(r.freeze).toMatchObject({ code: 'P0171' });
  });

  test('the freeze frame is not asked for when the light is off and nothing is stored', async () => {
    const t = new SimulatedTransport('noCodes', 0);
    const send = t.send.bind(t);
    const asked: string[] = [];
    t.send = async (cmd: string) => {
      asked.push(cmd);
      return send(cmd);
    };
    await runFullCheck(t, lookup);
    expect(asked).not.toContain('0202');
  });
});
