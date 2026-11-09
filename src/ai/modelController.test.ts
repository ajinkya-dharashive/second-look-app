const mockLoad = jest.fn();
jest.mock('./llm', () => ({ isLoaded: () => false, loadedModelId: () => null, loadModel: (...a: unknown[]) => mockLoad(...a), releaseModel: async () => {} }));

let finishDownload: () => void = () => {};
let failDownload: (e: Error) => void = () => {};
const mockDownloaded = jest.fn();
const mockDelete = jest.fn();
jest.mock('./modelStore', () => ({
  deviceRamBytes: () => 8 * 1024 ** 3,
  hasRoomFor: () => true,
  deleteModel: (m: { id: string }) => mockDelete(m.id),
  isDownloaded: (m: { id: string }) => mockDownloaded(m.id),
  downloadModel: (_m: unknown, onProgress: (f: number) => void, signal: AbortSignal) =>
    new Promise<void>((resolve, reject) => {
      onProgress(0.4);
      finishDownload = () => resolve();
      failDownload = reject;
      signal.addEventListener('abort', () => reject(new Error('aborted')));
    }),
}));

import { cancel, check, currentModel, download, getState, load, remove, select, subscribe } from './modelController';

beforeEach(() => {
  mockLoad.mockReset().mockResolvedValue(undefined);
});

test('starts by checking, then finds nothing on the phone', async () => {
  expect(getState().phase).toBe('checking');
  mockDownloaded.mockResolvedValue(false);
  await check();
  expect(getState().phase).toBe('idle');
});

test('one model is chosen at a time, and only while none is downloading', async () => {
  expect(currentModel().id).toBe('gemma-3-1b'); // the recommended one for an 8 GB phone
  select('qwen-2.5-0.5b');
  expect(currentModel().id).toBe('qwen-2.5-0.5b');
  select('no-such-model');
  expect(currentModel().id).toBe('qwen-2.5-0.5b');
  const running = download();
  select('gemma-3-1b'); // ignored mid-download
  expect(currentModel().id).toBe('qwen-2.5-0.5b');
  cancel();
  await running;
  select('gemma-3-1b');
  expect(currentModel().id).toBe('gemma-3-1b');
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

test('deleting the model frees the choice again', async () => {
  await remove();
  expect(mockDelete).toHaveBeenCalledWith('gemma-3-1b');
  expect(getState().phase).toBe('idle');
  select('qwen-2.5-0.5b');
  expect(currentModel().id).toBe('qwen-2.5-0.5b');
  select('gemma-3-1b');
});

test('a failed load keeps the file and says why, so Download is not offered again', async () => {
  await remove();
  mockLoad.mockRejectedValue(new Error('out of memory'));
  await load();
  expect(getState()).toMatchObject({ phase: 'broken', error: 'out of memory' });
  mockLoad.mockResolvedValue(undefined);
  await load(); // Try again
  expect(getState()).toMatchObject({ phase: 'ready', error: null });
});

test('a delete that fails leaves the model and shows the reason', async () => {
  mockDelete.mockImplementationOnce(() => {
    throw new Error('file is busy');
  });
  await remove();
  expect(getState().phase).toBe('ready');
  expect(getState().error).toBe('file is busy');
  await remove();
  expect(getState()).toMatchObject({ phase: 'idle', error: null });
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
