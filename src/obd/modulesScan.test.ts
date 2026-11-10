import { SimulatedTransport } from '../ble/simulatedTransport';
import { candidateIds, dedupeUnits, ModuleProgress, scanModules } from './modulesScan';

describe('dedupeUnits', () => {
  const u = (requestId: string, responseId: string) => ({ requestId, responseId, positive: true });
  test('one address cannot belong to two units: the request that fits the usual pairing is kept', () => {
    const out = dedupeUnits([u('7E0', '7E8'), u('7E1', '7E9'), u('700', '77E'), u('703', '7E9'), u('714', '77E')]);
    expect(out.map((x) => x.requestId)).toEqual(['7E0', '7E1', '714']);
  });
  test('keeps an unusual pairing when nothing else claims the address', () => {
    expect(dedupeUnits([u('7F1', '7F9'), u('705', '7AB')]).map((x) => x.requestId)).toEqual(['7F1', '705']);
  });
});

describe('candidateIds', () => {
  const ids = candidateIds();
  test('tries the usual engine addresses first', () => expect(ids.slice(0, 3)).toEqual(['7E0', '7E1', '7E2']));
  test('covers 700 to 7FF once, without the broadcast address or the answer addresses', () => {
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('700');
    expect(ids).toContain('7FF');
    for (const skip of ['7DF', '7E8', '7EF']) expect(ids).not.toContain(skip);
    expect(ids).toHaveLength(256 - 1 - 8);
  });
});

describe('scanModules on the simulated car with faults', () => {
  test('finds the units that answer and reads their faults', async () => {
    const progress: ModuleProgress[] = [];
    const r = await scanModules(new SimulatedTransport('twoCodes', 0), (p) => progress.push(p));
    expect(r.scannable).toBe(true);
    expect(r.protocol).toContain('CAN 11/500');
    expect(r.modules.map((m) => `${m.requestId}>${m.responseId}`).sort()).toEqual(['713>77D', '7B0>7B8', '7E0>7E8']);

    const byId = Object.fromEntries(r.modules.map((m) => [m.requestId, m.read]));
    expect(byId['7E0']).toEqual({ kind: 'faults', dtcs: [] });
    expect(byId['7B0']).toMatchObject({ kind: 'faults', dtcs: [{ raw: 'D00800', sae: 'U1008', status: 0xaf }] });
    expect(byId['713']).toEqual({ kind: 'refused', code: 0x11 });

    expect(progress.at(-1)).toMatchObject({ probed: 247, total: 247, found: 3 });
  });
});

test('a car with no faults answers only from the engine unit', async () => {
  const r = await scanModules(new SimulatedTransport('noCodes', 0));
  expect(r.modules.map((m) => m.requestId)).toEqual(['7E0']);
});

test('can be stopped part way and keeps what it found', async () => {
  const stop = new AbortController();
  const r = await scanModules(
    new SimulatedTransport('twoCodes', 0),
    (p) => {
      if (p.probed === 10) stop.abort();
    },
    stop.signal,
  );
  expect(r.cancelled).toBe(true);
  expect(r.probed).toBe(10); // not the whole list
  expect(r.modules.map((m) => m.requestId)).toContain('7E0');
});

test('a link that drops part way is reported as lost', async () => {
  const t = new SimulatedTransport('twoCodes', 0);
  const send = t.send.bind(t);
  let sent = 0;
  t.send = async (command: string) => {
    if (++sent === 30) await t.disconnect();
    return send(command);
  };
  await expect(scanModules(t)).rejects.toMatchObject({ name: 'ScanError', kind: 'lost' });
});

test('leaving the screen stops it at once, lets go of the adapter and reports it as stopped', async () => {
  const t = new SimulatedTransport('twoCodes', 0);
  const leave = new AbortController();
  const disconnect = jest.spyOn(t, 'disconnect');
  const run = scanModules(
    t,
    (p) => {
      if (p.probed === 5) leave.abort();
    },
    undefined,
    leave.signal,
  );
  await expect(run).rejects.toMatchObject({ name: 'ScanError', kind: 'cancelled' });
  expect(disconnect).toHaveBeenCalled();
});

describe('on a car like the Skoda (units off the 7E0 pairing, a broadcast address, long lists)', () => {
  /** A scripted car: 7E0 and 710 answer, 700 is a broadcast that both answer, and 710's long list arrives in one frame without flow control. */
  function skoda() {
    const sent: string[] = [];
    let sh = '';
    const t = new SimulatedTransport('twoCodes', 0);
    t.send = async (command: string) => {
      sent.push(command);
      if (command.startsWith('ATSH')) {
        sh = command.slice(4);
        return 'OK';
      }
      if (command.startsWith('AT')) return command === 'ATDPN' ? 'A6' : command === 'ATDP' ? 'AUTO, ISO 15765-4 (CAN 11/500)' : 'OK';
      if (command === '0100') return '41 00 98 18 00 01';
      if (command === '3E00') {
        if (sh === '7E0') return '7E8 02 7E 00';
        if (sh === '710') return '77A 02 7E 00';
        if (sh === '700') return '7E8 02 7E 00\r77A 02 7E 00';
        return 'NO DATA';
      }
      if (command.startsWith('1902')) {
        if (sh === '7E0') return '7E8 10 0B 59 02 AF 00 1B E8\r7E8 21 2C 00 1F FB 50 AA';
        return '77A 10 5F 59 02 19 10 7A 16';
      }
      return 'NO DATA';
    };
    return { t, sent };
  }

  test('asks for faults only, sends the flow-control address of each unit, and skips the broadcast address', async () => {
    const { t, sent } = skoda();
    const r = await scanModules(t);
    expect(r.modules.map((m) => m.requestId)).toEqual(['7E0', '710']);
    expect(sent).toContain('1902AF');
    expect(sent).not.toContain('1902FF');
    expect(sent).toContain('ATFCSH710');
    expect(sent).toContain('ATFCSD300000');
    expect(sent.indexOf('ATFCSH710')).toBeLessThan(sent.lastIndexOf('1902AF'));
    expect(sent).toContain('ATFCSM0'); // put back afterwards
  });

  test('a list that arrives cut short is not reported as empty, and "not completed" entries are not counted as faults', async () => {
    const { t } = skoda();
    const r = await scanModules(t);
    const engine = r.modules.find((m) => m.requestId === '7E0')!;
    expect(engine.read.kind).toBe('faults');
    expect(engine.read.kind === 'faults' && engine.read.dtcs.map((d) => d.raw)).toEqual(['001BE8']);
    expect(r.modules.find((m) => m.requestId === '710')!.read.kind).toBe('partial');
  });
});
