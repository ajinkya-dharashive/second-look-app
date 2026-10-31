const mockLoad = jest.fn();
jest.mock('./llm', () => ({ isLoaded: () => false, loadModel: (...a: unknown[]) => mockLoad(...a), releaseModel: async () => {} }));

let finishDownload: () => void = () => {};
let failDownload: (e: Error) => void = () => {};
const mockDownloaded = jest.fn();
jest.mock('./modelStore', () => ({
  deviceRamBytes: () => 8 * 1024 ** 3,
  hasRoomFor: () => true,
  deleteModel: () => {},
  isDownloaded: () => mockDownloaded(),
  downloadModel: (_m: unknown, onProgress: (f: number) => void, signal: AbortSignal) =>
    new Promise<void>((resolve, reject) => {
      onProgress(0.4);
      finishDownload = () => resolve();
      failDownload = reject;
      signal.addEventListener('abort', () => reject(new Error('aborted')));
    }),
}));

import { cancel, check, download, getState, load, remove, subscribe } from './modelController';

beforeEach(() => {
  mockLoad.mockReset().mockResolvedValue(undefined);
});

test('starts by checking, then finds nothing on the phone', async () => {
  expect(getState().phase).toBe('checking');
  mockDownloaded.mockResolvedValue(false);
  await check();
  expect(getState().phase).toBe('idle');
});

test('a download keeps going with no screen watching, and a screen that returns sees where it is', async () => {
  const seen: number[] = [];
  const unsubscribe = subscribe(() => seen.push(getState().progress));
  const running = download();
  expect(getState().phase).toBe('downloading');
  expect(getState().progress).toBe(0.4);

  unsubscribe(); // the owner left the page
  const again = download(); // a second tap or a returning screen must not start another one
  await again;
  expect(getState().phase).toBe('downloading');

  finishDownload();
  await running;
  expect(getState().phase).toBe('downloaded'); // finished while away; shown when they come back
  expect(seen.length).toBeGreaterThan(0);
});

test('loading puts the model in memory', async () => {
  await load();
  expect(mockLoad).toHaveBeenCalledTimes(1);
  expect(getState().phase).toBe('ready');
  await load();
  expect(mockLoad).toHaveBeenCalledTimes(1);
});

test('a failed load goes back to idle with the reason', async () => {
  await remove();
  mockLoad.mockRejectedValue(new Error('out of memory'));
  await load();
  expect(getState()).toMatchObject({ phase: 'idle', error: 'out of memory' });
});

test('cancelling stops a download without an error message', async () => {
  const running = download();
  cancel();
  await running;
  expect(getState()).toMatchObject({ phase: 'idle', error: null });
});

test('a failed download says why', async () => {
  const running = download();
  failDownload(new Error('Download incomplete.'));
  await running;
  expect(getState()).toMatchObject({ phase: 'idle', error: 'Download incomplete.' });
});
