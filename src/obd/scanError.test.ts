import { readFileSync } from 'fs';
import { join } from 'path';
import { classifyAdapterReply, isLowVoltage, SCAN_ERROR_KINDS } from './scanError';

describe('classifyAdapterReply', () => {
  const table: [string, string | null][] = [
    ['LV RESET', 'lowVoltage'],
    ['BUS INIT: ERROR', 'busFault'],
    ['CAN ERROR', 'busFault'],
    ['BUS BUSY', 'busFault'],
    ['UNABLE TO CONNECT', 'busFault'],
    ['<DATA ERROR', 'badReply'],
    ['BUFFER FULL', 'badReply'],
    ['?', 'badReply'],
    ['NO DATA', 'noData'],
    ['41 0C 1A F8', null],
    ['', null],
  ];
  test.each(table)('%s -> %s', (raw, kind) => {
    expect(classifyAdapterReply(raw)).toBe(kind);
  });

  test('an adapter error not in the table keeps the old generic kind', () => {
    expect(classifyAdapterReply('SOMETHING ERROR')).toBe('init');
  });
});

test('supply voltage under 10 V is low', () => {
  expect(isLowVoltage('9.4V')).toBe(true);
  expect(isLowVoltage('12.4V')).toBe(false);
  expect(isLowVoltage('OK')).toBe(false);
});

test('every kind has screen text in App.tsx ERROR_TEXT', () => {
  const src = readFileSync(join(__dirname, '../../App.tsx'), 'utf8');
  const map = src.slice(src.indexOf('const ERROR_TEXT'), src.indexOf('};', src.indexOf('const ERROR_TEXT')));
  for (const kind of SCAN_ERROR_KINDS) expect(map).toMatch(new RegExp(`\\b${kind}:`));
});
