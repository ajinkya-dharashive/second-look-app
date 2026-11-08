import { isStandardService, pickUart, ServiceInfo, shortUuid } from './uartPick';

const c = (uuid: string, write: boolean, notify: boolean) => ({ uuid, write, notify });
const sig = (s: string) => `0000${s}-0000-1000-8000-00805f9b34fb`;

describe('the adapter seen on a real car', () => {
  // MODAXE OBDII listed Tx Power and Battery first. The old code paired the write of one with the notify of the other.
  const modaxeFirstTwo: ServiceInfo[] = [
    { uuid: sig('1804'), chars: [c(sig('2a07'), true, false)] },
    { uuid: sig('180f'), chars: [c(sig('2a19'), false, true)] },
  ];
  test('Tx Power and Battery are never taken as the serial line', () => expect(pickUart(modaxeFirstTwo)).toBeNull());
  test('the real serial service after them is found', () => {
    const withUart = [...modaxeFirstTwo, { uuid: sig('fff0'), chars: [c(sig('fff1'), false, true), c(sig('fff2'), true, false)] }];
    expect(pickUart(withUart)).toEqual({ serviceUuid: sig('fff0'), writeUuid: sig('fff2'), notifyUuid: sig('fff1') });
  });
});

describe('pickUart', () => {
  test('one characteristic that writes and notifies (FFE1 style)', () => {
    const r = pickUart([{ uuid: sig('ffe0'), chars: [c(sig('ffe1'), true, true)] }]);
    expect(r).toEqual({ serviceUuid: sig('ffe0'), writeUuid: sig('ffe1'), notifyUuid: sig('ffe1') });
  });
  test('write and notify must come from the same service', () => {
    expect(
      pickUart([
        { uuid: 'aaaa0001-0000-1000-8000-000000000000', chars: [c('aaaa0002-0000-1000-8000-000000000000', true, false)] },
        { uuid: 'bbbb0001-0000-1000-8000-000000000000', chars: [c('bbbb0002-0000-1000-8000-000000000000', false, true)] },
      ]),
    ).toBeNull();
  });
  test('a known serial service wins over an unknown one', () => {
    const r = pickUart([
      { uuid: 'cccc0001-0000-1000-8000-000000000000', chars: [c('cccc0002-0000-1000-8000-000000000000', true, true)] },
      { uuid: sig('ffe0'), chars: [c(sig('ffe1'), true, true)] },
    ]);
    expect(r?.serviceUuid).toBe(sig('ffe0'));
  });
  test('a single both-ways characteristic beats a split pair when neither service is known', () => {
    const r = pickUart([
      { uuid: 'dddd0001-0000-1000-8000-000000000000', chars: [c('dddd0002-0000-1000-8000-000000000000', true, false), c('dddd0003-0000-1000-8000-000000000000', false, true)] },
      { uuid: 'eeee0001-0000-1000-8000-000000000000', chars: [c('eeee0002-0000-1000-8000-000000000000', true, true)] },
    ]);
    expect(r?.serviceUuid).toBe('eeee0001-0000-1000-8000-000000000000');
  });
  test('Nordic UART style pair', () => {
    const svc = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
    const r = pickUart([{ uuid: svc, chars: [c('6e400002-b5a3-f393-e0a9-e50e24dcca9e', true, false), c('6e400003-b5a3-f393-e0a9-e50e24dcca9e', false, true)] }]);
    expect(r).toEqual({ serviceUuid: svc, writeUuid: '6e400002-b5a3-f393-e0a9-e50e24dcca9e', notifyUuid: '6e400003-b5a3-f393-e0a9-e50e24dcca9e' });
  });
  test('nothing to pick from', () => expect(pickUart([])).toBeNull());
});

test('standard services are 1800 to 185f, not the 18f0 serial service some adapters use', () => {
  expect(isStandardService(sig('180f'))).toBe(true);
  expect(isStandardService(sig('1804'))).toBe(true);
  expect(isStandardService(sig('18f0'))).toBe(false);
  expect(isStandardService(sig('fff0'))).toBe(false);
  expect(shortUuid(sig('fff0'))).toBe('fff0');
});
