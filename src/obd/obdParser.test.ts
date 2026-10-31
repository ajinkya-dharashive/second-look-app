import {
  isAdapterError,
  parseAdapterVoltage,
  parseControlModuleVoltage,
  parseCoolantTemp,
  parseDtcs,
  parseFreezeCoolant,
  parseFreezeDtc,
  parseFreezeLoad,
  parseFreezeRpm,
  parseFreezeSpeed,
  parseFreezeTrim,
  parseRpm,
  parseSpeed,
} from './obdParser';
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

  test('pending code, freeze frame and voltages decode end to end', async () => {
    const t = new SimulatedTransport('twoCodes', 0);
    await t.connect();
    expect(parseDtcs(await t.send('07'), '47')).toEqual(['P0420']);
    expect(parseFreezeDtc(await t.send('0202'))).toBe('P0171');
    expect(parseFreezeRpm(await t.send('020C00'))).toBe(2144);
    expect(parseFreezeTrim(await t.send('020600'), '06')).toBe(9.4);
    const volts = [parseAdapterVoltage(await t.send('ATRV')), parseAdapterVoltage(await t.send('ATRV')), parseAdapterVoltage(await t.send('ATRV'))];
    expect(volts[0]).toBeLessThan(13);
    expect(volts[1]).toBeGreaterThan(13.5);
    await t.send('04');
    expect(parseFreezeDtc(await t.send('0202'))).toBeNull();
    expect(parseDtcs(await t.send('07'), '47')).toEqual([]);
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

describe('pending codes (Mode 07)', () => {
  test('reads the 47 reply', () => {
    expect(parseDtcs('47 04 20 00 00 00 00', '47')).toEqual(['P0420']);
    expect(parseDtcs('47 00 00 00 00 00 00', '47')).toEqual([]);
    expect(parseDtcs('NO DATA', '47')).toEqual([]);
  });
  test('a stored-codes reply is not read as pending', () => {
    expect(parseDtcs('43 01 71 00 00 00 00', '47')).toEqual([]);
  });
});

describe('freeze frame (Mode 02)', () => {
  test('the code that caused it', () => {
    expect(parseFreezeDtc('42 02 00 01 71')).toBe('P0171');
    expect(parseFreezeDtc('42 02 00 00 00')).toBeNull();
    expect(parseFreezeDtc('NO DATA')).toBeNull();
  });
  test('values', () => {
    expect(parseFreezeRpm('42 0C 00 21 80')).toBe(2144);
    expect(parseFreezeCoolant('42 05 00 80')).toBe(88);
    expect(parseFreezeSpeed('42 0D 00 36')).toBe(54);
    expect(parseFreezeLoad('42 04 00 66')).toBe(40);
    expect(parseFreezeTrim('42 06 00 8C', '06')).toBe(9.4);
    expect(parseFreezeTrim('42 07 00 7C', '07')).toBe(-3.1);
  });
  test('missing or unsupported values are null', () => {
    expect(parseFreezeRpm('NO DATA')).toBeNull();
    expect(parseFreezeLoad('')).toBeNull();
  });
});

describe('battery voltage', () => {
  test('adapter reading', () => {
    expect(parseAdapterVoltage('12.4V')).toBe(12.4);
    expect(parseAdapterVoltage('14.15 V')).toBe(14.15);
    expect(parseAdapterVoltage('?')).toBeNull();
    expect(parseAdapterVoltage('2.0V')).toBeNull();
  });
  test('control module voltage', () => {
    expect(parseControlModuleVoltage('41 42 38 A4')).toBe(14.5);
    expect(parseControlModuleVoltage('NO DATA')).toBeNull();
  });
});

describe('adapter errors and several ECUs', () => {
  test('adapter errors are told apart from NO DATA', () => {
    for (const bad of ['UNABLE TO CONNECT', 'CAN ERROR', 'BUS INIT: ...ERROR', 'BUS BUSY', '?']) expect(isAdapterError(bad)).toBe(true);
    for (const fine of ['NO DATA', '43 00', '']) expect(isAdapterError(fine)).toBe(false);
  });

  test('each ECU reply is read on its own', () => {
    // Engine ECU: P0171. Transmission ECU: P0300. Each reply has its own 43 header.
    expect(parseDtcs('43 01 01 71 00 00 00 00\r43 01 03 00 00 00 00 00')).toEqual(['P0171', 'P0300']);
  });
});
