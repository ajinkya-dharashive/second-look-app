const mem = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async (k: string) => mem.get(k) ?? null,
  setItem: async (k: string, v: string) => void mem.set(k, v),
}));

import { TcpLike, WifiTransport } from '../ble/wifiTransport';
import { ConnMode } from '../ble/transport';
import { ScanResult } from '../obd/scanner';
import { clearLog, flushLog, formatEntry, getLog, log, MAX_LOG, resetLog, startLogging, visible } from './logger';
import { buildReport, MAX_REPORT_CHARS } from './report';

beforeEach(() => {
  mem.clear();
  resetLog();
});
afterAll(() => resetLog());

describe('logger', () => {
  test('keeps entries in order and caps the length', () => {
    for (let i = 0; i < MAX_LOG + 10; i++) log('app', `line ${i}`);
    const all = getLog();
    expect(all).toHaveLength(MAX_LOG);
    expect(all[all.length - 1].msg).toBe(`line ${MAX_LOG + 9}`);
    expect(all[0].msg).toBe('line 10');
  });

  test('truncates very long messages', () => {
    log('obd', 'x'.repeat(2000));
    expect(getLog()[0].msg.length).toBeLessThan(600);
  });

  test('makes CR and LF visible', () => {
    expect(visible('41 0C\r\r>')).toBe('41 0C\\r\\r>');
  });

  test('formats a line with date, time, category and message', () => {
    const line = formatEntry({ t: new Date(2026, 9, 29, 14, 2, 3, 45).getTime(), cat: 'ble', msg: 'hello' });
    expect(line).toBe('10-29 14:02:03.045 ble  hello');
  });

  test('does not save until logging is started', async () => {
    log('app', 'before');
    await flushLog();
    expect(mem.has('obd.log')).toBe(false);
  });

  test('saves after startLogging and reloads earlier sessions in front of new lines', async () => {
    log('app', 'old session');
    await startLogging({ console: false });
    await flushLog();
    resetLog();

    log('app', 'new session');
    await startLogging({ console: false });
    expect(getLog().map((e) => e.msg)).toEqual(['old session', 'new session']);
  });

  test('clearLog empties memory and storage', async () => {
    await startLogging({ console: false });
    log('app', 'something');
    await flushLog();
    await clearLog();
    expect(getLog()).toEqual([]);
    expect(JSON.parse(mem.get('obd.log')!)).toEqual([]);
  });

  test('an unreadable saved log does not stop logging from starting', async () => {
    mem.set('obd.log', '{not json');
    await expect(startLogging({ console: false })).resolves.toBeUndefined();
    log('app', 'still works');
    expect(getLog()).toHaveLength(1);
  });
});

describe('transport logging', () => {
  function fakeSocket() {
    const handlers: Record<string, (arg?: any) => void> = {};
    const socket: TcpLike = {
      write: jest.fn(),
      destroy: jest.fn(),
      on: ((event: string, cb: (arg?: any) => void) => void (handlers[event] = cb)) as TcpLike['on'],
    };
    return { socket, handlers };
  }

  test('records connect, command, reply and the partial reply on a timeout', async () => {
    const { socket, handlers } = fakeSocket();
    const t = new WifiTransport('192.168.0.10', 35000, (_h, _p, onConnected) => {
      setTimeout(onConnected, 0);
      return socket;
    });
    await t.connect();

    const ok = t.send('ATZ');
    await new Promise((r) => setTimeout(r, 0));
    handlers.data('ELM327 v1.5\r\r>');
    await ok;

    const slow = t.send('03', 20);
    await new Promise((r) => setTimeout(r, 0));
    handlers.data('SEARCHING...');
    await expect(slow).rejects.toThrow('timeout');

    const lines = getLog().map((e) => `${e.cat}: ${e.msg}`);
    expect(lines).toContain('wifi: connecting to 192.168.0.10:35000');
    expect(lines).toContain('wifi: connected');
    expect(lines).toContain('obd: TX ATZ');
    expect(lines).toContain('obd: RX ELM327 v1.5\\r\\r>');
    expect(lines).toContain('obd: TIMEOUT after 20ms waiting for 03; partial reply: "SEARCHING..."');
  });
});

describe('buildReport', () => {
  const scan: ScanResult = {
    timestamp: new Date(2026, 9, 29, 15, 0, 0).getTime(),
    vehicle: 'Swift 2019',
    codes: [{ code: 'P0300', short_description: '', explanation: '', likely_causes: [], urgency: 'Critical', category: '' }],
    live: { rpm: 780, coolantC: 88, speedKmh: null },
  };
  const base = {
    appVersion: '1.0.0',
    device: 'android 15 · test phone',
    generatedAt: new Date(2026, 9, 29, 16, 0, 0).getTime(),
    mode: 'bluetooth' as ConnMode,
    target: 'MODAXE AA:BB',
    vehicle: 'Swift 2019',
    scans: [scan],
    log: [{ t: new Date(2026, 9, 29, 15, 0, 0).getTime(), cat: 'obd' as const, msg: 'TX 03' }],
  };

  test('has the settings, the scan summary and the log', () => {
    const text = buildReport(base);
    expect(text).toContain('App version: 1.0.0');
    expect(text).toContain('Connection: bluetooth (MODAXE AA:BB)');
    expect(text).toContain('P0300 (Critical)');
    expect(text).toContain('rpm 780, coolant 88°C, speed - km/h');
    expect(text).toContain('obd  TX 03');
  });

  test('says so when there are no scans or log lines', () => {
    const text = buildReport({ ...base, scans: [], log: [] });
    expect(text).toContain('RECENT SCANS (0 of 0)\nnone');
    expect(text).toContain('EVENT LOG (0 of 0 lines)\nempty');
  });

  test('trims the oldest log lines to stay under the size limit', () => {
    const big = Array.from({ length: 3000 }, (_, i) => ({ t: i, cat: 'obd' as const, msg: `line ${i} ${'x'.repeat(100)}` }));
    const text = buildReport({ ...base, log: big });
    expect(text.length).toBeLessThanOrEqual(MAX_REPORT_CHARS);
    expect(text).toContain('line 2999');
    expect(text).not.toContain('line 0 ');
    expect(text).toMatch(/older omitted/);
  });
});
