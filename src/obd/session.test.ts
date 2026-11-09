import { withAdapter } from './session';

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
