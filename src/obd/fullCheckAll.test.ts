import { SimulatedTransport } from '../ble/simulatedTransport';
import { ObdTransport } from '../ble/transport';
import { lookupDtc } from '../dtc/dtcDatabase';
import { runFullCheckAll } from './fullCheckAll';
import type { FullStepId } from './fullScan';
import { quickCandidateIds } from './modulesScan';
import { ScanError } from './scanError';

test('the quick list is the usual address ranges, each once, without the answer addresses', () => {
  const ids = quickCandidateIds();
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids).toHaveLength(8 + 32 + 64 + 8);
  for (const id of ['7E0', '7E7', '700', '71F', '740', '77F', '7F1']) expect(ids).toContain(id);
  for (const id of ['7E8', '7DF', '720', '73F', '780']) expect(ids).not.toContain(id);
});

test('the Full check is followed by the other computers, and the steps say so', async () => {
  const steps: FullStepId[] = [];
  const r = await runFullCheckAll(new SimulatedTransport('twoCodes', 0), lookupDtc, (s) => steps.push(s));
  expect(steps.at(-1)).toBe('modules');
  expect(r.modules?.scannable).toBe(true);
  expect(r.modules?.modules.length).toBeGreaterThan(0);
  expect(r.modulesNote).toBeUndefined();
  expect(r.stored.map((c) => c.code)).toEqual(['P0171', 'P0300']);
});

test('if the other computers cannot be read, the Full check is still returned, with a note', async () => {
  const sim = new SimulatedTransport('twoCodes', 0);
  let connects = 0;
  const flaky: ObdTransport = {
    connect: async () => {
      if (++connects > 1) throw new Error('second connect fails');
      return sim.connect();
    },
    disconnect: () => sim.disconnect(),
    send: (c: string) => sim.send(c),
    onConnectionChange: (l) => sim.onConnectionChange(l),
  };
  const r = await runFullCheckAll(flaky, lookupDtc);
  expect(r.modules).toBeUndefined();
  expect(r.modulesNote).toMatch(/could not be read/);
  expect(r.stored).toHaveLength(2);
});

test('leaving the screen still stops everything', async () => {
  const leave = new AbortController();
  leave.abort();
  await expect(runFullCheckAll(new SimulatedTransport('twoCodes', 0), lookupDtc, () => {}, leave.signal)).rejects.toBeInstanceOf(ScanError);
});
