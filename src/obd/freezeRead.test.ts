import { SimulatedTransport } from '../ble/simulatedTransport';
import { freezeRows } from './freezeFrame';
import { parseFreezeFuelSystem, parseFreezeIntakeTemp, parseFreezeMap, parseFreezeRunTime, parseFreezeThrottle, readFreezeFrame } from './freezeRead';

describe('the new freeze frame readings (SAE J1979 formulas)', () => {
  test('intake pressure is A kPa', () => expect(parseFreezeMap('42 0B 00 23')).toBe(35));
  test('intake air temperature is A - 40', () => expect(parseFreezeIntakeTemp('42 0F 00 46')).toBe(30));
  test('throttle is A * 100 / 255', () => {
    expect(parseFreezeThrottle('42 11 00 FF')).toBe(100);
    expect(parseFreezeThrottle('42 11 00 40')).toBe(25.1);
  });
  test('run time is 256 A + B seconds', () => expect(parseFreezeRunTime('42 1F 00 01 02')).toBe(258));
  test('fuel system status uses the listed states only', () => {
    expect(parseFreezeFuelSystem('42 03 00 02 00')).toMatch(/^Closed loop/);
    expect(parseFreezeFuelSystem('42 03 00 04 00')).toMatch(/^Open loop \(accelerating/);
    expect(parseFreezeFuelSystem('42 03 00 00 00')).toBeNull();
    expect(parseFreezeFuelSystem('42 03 00 03 00')).toBeNull();
  });
  test('no data and short replies give null', () => {
    expect(parseFreezeMap('NO DATA')).toBeNull();
    expect(parseFreezeRunTime('42 1F 00 01')).toBeNull();
    expect(parseFreezeThrottle('7F 02 12')).toBeNull();
  });
});

test('a freeze frame read from the simulator has the new rows after the old ones', async () => {
  const t = new SimulatedTransport('twoCodes', 0);
  await t.connect();
  const f = await readFreezeFrame(t);
  expect(f).not.toBeNull();
  const rows = freezeRows(f!);
  expect(rows).toHaveLength(11);
  expect(rows.slice(0, 6).map((r) => r.standard)).toEqual(['Engine RPM', 'Engine coolant temperature', 'Vehicle speed', 'Calculated engine load', 'Short-term fuel trim', 'Long-term fuel trim']);
  expect(rows[6]).toEqual({ label: 'Air pressure going into the engine', standard: 'Intake manifold absolute pressure', value: '35 kPa' });
});

test('a car that answers only the old readings still gives its frame', async () => {
  const t = new SimulatedTransport('twoCodes', 0);
  await t.connect();
  const send = t.send.bind(t);
  t.send = async (cmd: string) => (/^02(0B|0F|11|03|1F)00$/.test(cmd) ? 'NO DATA' : send(cmd));
  const f = await readFreezeFrame(t);
  expect(freezeRows(f!)).toHaveLength(6);
});
