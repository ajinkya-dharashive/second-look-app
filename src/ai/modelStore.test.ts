const mockFiles = new Map<string, number>();
let mockNext: ((uri: string) => Promise<{ status: number; uri: string } | undefined>) | null = null;
let mockTask: { downloadAsync: jest.Mock; cancelAsync: jest.Mock } | null = null;
let mockCallback: ((p: { totalBytesWritten: number; totalBytesExpectedToWrite: number }) => void) | null = null;

jest.mock('expo-device', () => ({ totalMemory: 8 * 1024 ** 3 }));
jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : (p as { uri: string }).uri)).join('/');
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    delete() {
      mockFiles.delete(this.uri);
    }
  }
  class Directory {
    uri: string;
    exists = true;
    constructor(...parts: unknown[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : (p as { uri: string }).uri)).join('/');
    }
    create() {}
  }
  return { File, Directory, Paths: { document: 'doc', availableDiskSpace: 10 * 1024 ** 3 } };
});
jest.mock('expo-file-system/legacy', () => ({
  getInfoAsync: async (uri: string) => (mockFiles.has(uri) ? { exists: true, size: mockFiles.get(uri) } : { exists: false }),
  createDownloadResumable: (_url: string, uri: string, _o: unknown, cb: typeof mockCallback) => {
    mockCallback = cb;
    mockTask = {
      downloadAsync: jest.fn(async () => {
        if (mockNext) return mockNext(uri);
        mockFiles.set(uri, 100);
        return { status: 200, uri };
      }),
      cancelAsync: jest.fn(async () => {}),
    };
    return mockTask;
  },
}));

import { downloadModel } from './modelStore';
import { ModelSpec } from './models';

const model: ModelSpec = { id: 't', label: 'T', blurb: '', fileName: 't.gguf', url: 'https://example.com/t.gguf', sizeBytes: 100, minRamBytes: 0 };
const fileUri = 'doc/models/t.gguf';

beforeEach(() => {
  mockFiles.clear();
  mockTask = null;
  mockCallback = null;
  mockNext = null;
});

test('a complete download reports progress and ends at 100%', async () => {
  const seen: number[] = [];
  const done = downloadModel(model, (f) => seen.push(f));
  mockCallback?.({ totalBytesWritten: 40, totalBytesExpectedToWrite: 100 });
  await done;
  expect(seen).toContain(0.4);
  expect(seen[seen.length - 1]).toBe(1);
  expect(mockFiles.get(fileUri)).toBe(100);
});

test('a server error is reported and its page is not kept as the model', async () => {
  mockNext = async (uri) => {
    mockFiles.set(uri, 100); // the error page, saved under the model's name
    return { status: 404, uri };
  };
  await expect(downloadModel(model, () => {})).rejects.toThrow('404');
  expect(mockFiles.has(fileUri)).toBe(false);
});

test('a file of the wrong size is rejected and removed', async () => {
  mockFiles.set(fileUri, 5); // stale leftover
  const wrong = { ...model, sizeBytes: 200 };
  await expect(downloadModel(wrong, () => {})).rejects.toThrow('incomplete');
  expect(mockFiles.has(fileUri)).toBe(false);
});

test('cancelling stops the transfer and removes the partial file', async () => {
  const controller = new AbortController();
  mockNext = async (uri) => {
    mockFiles.set(uri, 30);
    controller.abort();
    return undefined; // what the library resolves with after a cancel
  };
  await expect(downloadModel(model, () => {}, controller.signal)).rejects.toThrow('cancelled');
  expect(mockTask!.cancelAsync).toHaveBeenCalled();
  expect(mockFiles.has(fileUri)).toBe(false);
});
