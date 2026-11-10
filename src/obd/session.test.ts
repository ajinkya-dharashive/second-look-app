import { ObdTransport, TransportError } from '../ble/transport';
import { findProtocol, initAdapterOnce, makeAsk, SAFE_TO_RETRY, withAdapter } from './session';

/** A tiny scripted link: each command has a queue of replies; an Error entry is thrown as a TransportError. */
class FakeTransport implements ObdTransport {
  sent: string[] = [];
  constructor(private script: Record<string, (string | Error)[]>, private fallback = 'OK') {}
  async connect() {}
  async disconnect() {}
  onConnectionChange() {
    return () => {};
  }
  async send(cmd: string): Promise<string> {
    this.sent.push(cmd);
    const next = this.script[cmd]?.shift();
    if (next instanceof Error) throw new TransportError(next.message);
    return next ?? this.fallback;
  }
}
const miss = () => new Error('timeout');

describe('makeAsk retry', () => {
  test('a transient miss then a good reply returns the value', async () => {
    const t = new FakeTransport({ '010C': [miss(), '41 0C 1A F8'] });
    expect(await makeAsk(t, 3, 100)('010C')).toBe('41 0C 1A F8');
    expect(t.sent).toEqual(['010C', '010C']);
  });

  test('an empty reply is retried once', async () => {
    const t = new FakeTransport({ '0105': ['', '41 05 7B'] });
    expect(await makeAsk(t, 3, 100)('0105')).toBe('41 05 7B');
  });

  test('two misses in a row return empty text', async () => {
    const t = new FakeTransport({ '010C': [miss(), miss()] });
    expect(await makeAsk(t, 3, 100)('010C')).toBe('');
    expect(t.sent).toHaveLength(2);
  });

  test('NO DATA is retried only after the link has answered before', async () => {
    const first = new FakeTransport({ '0105': ['NO DATA', '41 05 7B'] });
    expect(await makeAsk(first, 3, 100)('0105')).toBe('NO DATA');
    const later = new FakeTransport({ '010C': ['41 0C 1A F8'], '0105': ['NO DATA', '41 05 7B'] });
    const ask = makeAsk(later, 3, 100);
    await ask('010C');
    expect(await ask('0105')).toBe('41 05 7B');
  });

  test('clear (04) is never retried', async () => {
    const t = new FakeTransport({ '04': ['', '44'] });
    expect(await makeAsk(t, 3, 100)('04')).toBe('');
    expect(t.sent).toEqual(['04']);
    const t2 = new FakeTransport({ '04': [miss(), '44'] });
    expect(await makeAsk(t2, 3, 100)('04')).toBe('');
    expect(t2.sent).toEqual(['04']);
  });

  test('leaving stops retries at once', async () => {
    const ctl = new AbortController();
    const t = new FakeTransport({});
    t.send = async (cmd: string) => {
      t.sent.push(cmd);
      ctl.abort();
      throw new TransportError('timeout');
    };
    await expect(makeAsk(t, 3, 100, ctl.signal)('010C')).rejects.toMatchObject({ kind: 'cancelled' });
    expect(t.sent).toEqual(['010C']);
  });

  test('retries: 0 turns retrying off, and the link is lost after maxMisses', async () => {
    const t = new FakeTransport({ '010C': [miss(), miss()] });
    const ask = makeAsk(t, 2, 100, undefined, { retries: 0 });
    expect(await ask('010C')).toBe('');
    await expect(ask('010C')).rejects.toMatchObject({ kind: 'lost' });
  });
});

test('SAFE_TO_RETRY lists read-only commands only', () => {
  for (const c of ['0100', '010C', '03', '07', '0A', '0902', '0201', '0600', '1902AF', 'ATRV']) expect(SAFE_TO_RETRY(c)).toBe(true);
  for (const c of ['04', '14FFFFFF', '1003', '2701', '2E', '3101', 'ATZ', 'ATSP0', 'ATTP6']) expect(SAFE_TO_RETRY(c)).toBe(false);
});

describe('protocol fallback', () => {
  afterEach(() => jest.useRealTimers());

  test('when auto-detect fails, ATTP6 is found and kept', async () => {
    const t = new FakeTransport({ ATZ: ['ELM327 v1.5'], '0100': ['UNABLE TO CONNECT', '41 00 BE 3F A8 13'] });
    await initAdapterOnce(t);
    expect(t.sent).toContain('ATTP6');
    expect(t.sent).not.toContain('ATTP7');
  });

  test('no protocol answering tries them all and gives up', async () => {
    const t = new FakeTransport({});
    t.send = async (cmd: string) => {
      t.sent.push(cmd);
      return cmd.startsWith('AT') ? 'OK' : 'UNABLE TO CONNECT';
    };
    expect(await findProtocol(t, 25000, 3000)).toBeNull();
    expect(t.sent.filter((c) => c.startsWith('ATTP')).length).toBe(8);
  });

  test('stops trying once the total time is used (fake timers)', async () => {
    jest.useFakeTimers();
    const t = new FakeTransport({});
    t.send = async (cmd: string) => {
      t.sent.push(cmd);
      jest.setSystemTime(Date.now() + 10000);
      return cmd.startsWith('ATTP') ? 'OK' : 'UNABLE TO CONNECT';
    };
    expect(await findProtocol(t, 25000, 3000)).toBeNull();
    expect(t.sent.filter((c) => c.startsWith('ATTP')).length).toBeLessThan(4);
  });
});

test('a second use of the adapter is refused while the first is running, then allowed again', async () => {
  let release: () => void = () => {};
  const first = withAdapter(() => new Promise<string>((resolve) => (release = () => resolve('done'))));
  await expect(withAdapter(async () => 'second')).rejects.toMatchObject({ name: 'ScanError', kind: 'busy' });
  release();
  await expect(first).resolves.toBe('done');
  await expect(withAdapter(async () => 'third')).resolves.toBe('third');
});

test('the adapter is freed when the first use fails', async () => {
  await expect(
    withAdapter(async () => {
      throw new Error('boom');
    }),
  ).rejects.toThrow('boom');
  await expect(withAdapter(async () => 'next')).resolves.toBe('next');
});
