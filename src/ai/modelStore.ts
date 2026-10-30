import * as Device from 'expo-device';
import { Directory, File, Paths } from 'expo-file-system';
import { getInfoAsync } from 'expo-file-system/legacy';
import { ModelSpec } from './models';

const DISK_HEADROOM = 200 * 1024 ** 2;

function modelFile(model: ModelSpec): File {
  return new File(new Directory(Paths.document, 'models'), model.fileName);
}

export function deviceRamBytes(): number | null {
  return Device.totalMemory;
}

// File.size throws "Cannot convert N to BigInt" in expo-file-system 58.0.13, so sizes come from the
// legacy getInfoAsync instead.
async function fileSize(model: ModelSpec): Promise<number | null> {
  const info = await getInfoAsync(modelFile(model).uri);
  return info.exists ? info.size : null;
}

/** Ready only when the full file is present, so a killed download is never mistaken for a model. */
export async function isDownloaded(model: ModelSpec): Promise<boolean> {
  return (await fileSize(model)) === model.sizeBytes;
}

export function modelPath(model: ModelSpec): string {
  return modelFile(model).uri;
}

export function hasRoomFor(model: ModelSpec): boolean {
  try {
    return Paths.availableDiskSpace >= model.sizeBytes + DISK_HEADROOM;
  } catch {
    return true;
  }
}

export function deleteModel(model: ModelSpec): void {
  const f = modelFile(model);
  if (f.exists) f.delete();
}

/** Downloads the model, reporting 0..1 progress. Aborting the signal cancels and removes the partial file. */
export async function downloadModel(
  model: ModelSpec,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  const dir = new Directory(Paths.document, 'models');
  if (!dir.exists) dir.create();
  const f = modelFile(model);
  if (f.exists) f.delete();
  // No onProgress callback: in expo-file-system 58.0.13 its native event fails to convert the byte
  // count and floods the console. Poll the file size instead.
  const timer = setInterval(() => {
    fileSize(model)
      .then((size) => {
        if (size != null) onProgress(Math.min(1, size / model.sizeBytes));
      })
      .catch(() => {});
  }, 500);
  try {
    await File.downloadFileAsync(model.url, f, { signal, idempotent: true });
    if ((await fileSize(model)) !== model.sizeBytes) {
      throw new Error('Download incomplete. Check your connection and try again.');
    }
    onProgress(1);
  } catch (e) {
    if (f.exists) f.delete();
    throw e;
  } finally {
    clearInterval(timer);
  }
}
