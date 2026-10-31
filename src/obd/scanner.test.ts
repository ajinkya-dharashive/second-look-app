import { ObdTransport } from '../ble/transport';
import { clearCodes, runScan, ScanError } from './scanner';

/** A transport that answers each command from a table, and 'OK' to adapter setup. */
function fake(answers: Record<string, string>): ObdTransport {
  return {
    connect: async () => {},
    disconnect: async () => {},
    send: async (cmd: string) => answers[cmd] ?? (cmd.startsWith('AT') ? 'OK' : 'NO DATA'),
    onConnectionChange: () => () => {},
  } as ObdTransport;
}

test('an adapter that cannot reach the car is an error, not a clean car', async () => {
  await expect(runScan(fake({ '03': 'UNABLE TO CONNECT' }))).rejects.toMatchObject({ kind: 'init' });
});

test('NO DATA to Mode 03 still means no codes', async () => {
  expect((await runScan(fake({ '03': 'NO DATA' }))).codes).toEqual([]);
});

test('clearing is only a success when the car answers 44', async () => {
  await expect(clearCodes(fake({ '04': '44' }))).resolves.toBeUndefined();
  const refused = clearCodes(fake({ '04': 'NO DATA' }));
  await expect(refused).rejects.toBeInstanceOf(ScanError);
  await expect(refused).rejects.toMatchObject({ kind: 'refused' });
});
