import { parseCoolantTemp, parseDtcs, parseRpm, parseSpeed } from './obdParser';
import { SimulatedTransport } from '../ble/simulatedTransport';

describe('parseDtcs', () => {
  test('legacy reply without count byte', () => {
    expect(parseDtcs('43 01 71 03 00 00 00')).toEqual(['P0171', 'P0300']);
  });

  test('CAN reply with count byte', () => {
    expect(parseDtcs('43 02 01 71 03 00')).toEqual(['P0171', 'P0300']);
  });

  test('spaces off', () => {
    expect(parseDtcs('43017103000000')).toEqual(['P0171', 'P0300']);
  });

  test('multi-frame reply', () => {
    const raw = '0: 43 07 01 71 03 00\r1: 04 20 04 42 01 33\r2: 06 06 00 00 00 00';
    expect(parseDtcs(raw)).toEqual(['P0171', 'P0300', 'P0420', 'P0442', 'P0133', 'P0606']);
  });

  test('other code types', () => {
    expect(parseDtcs('43 41 23 80 01 C1 00')).toEqual(['C0123', 'B0001', 'U0100']);
  });

  test('no codes', () => {
    expect(parseDtcs('43 00')).toEqual([]);
    expect(parseDtcs('43 00 00 00 00 00 00')).toEqual([]);
  });

  test('NO DATA and empty', () => {
    expect(parseDtcs('NO DATA')).toEqual([]);
    expect(parseDtcs('')).toEqual([]);
  });
});

describe('live PIDs', () => {
  test('rpm', () => expect(parseRpm('41 0C 21 80')).toBe(2144));
  test('coolant', () => expect(parseCoolantTemp('41 05 80')).toBe(88));
  test('speed', () => expect(parseSpeed('41 0D 36')).toBe(54));
  test('missing', () => expect(parseRpm('NO DATA')).toBeNull());
});

describe('simulator', () => {
  test('two-codes scenario decodes end to end', async () => {
    const t = new SimulatedTransport('twoCodes', 0);
    await t.connect();
    expect(parseDtcs(await t.send('03'))).toEqual(['P0171', 'P0300']);
  });

  test('drop scenario rejects on Mode 03 and reports disconnect', async () => {
    const t = new SimulatedTransport('dropsMidScan', 0);
    const states: boolean[] = [];
    t.onConnectionChange((c) => states.push(c));
    await t.connect();
    await t.send('ATZ');
    await expect(t.send('03')).rejects.toThrow('connection lost');
    expect(states).toEqual([true, false]);
  });
});
