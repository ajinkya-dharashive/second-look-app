import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';

export type PhotoSource = 'camera' | 'library';

/** A saved photo's file name; `denied` when camera access is off; `failed` when it could not be saved; null when cancelled. */
export type PickResult = { name: string } | { error: 'denied' | 'failed' } | null;

function billsDir(): Directory {
  return new Directory(Paths.document, 'bills');
}

const newName = () => `bill-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}.jpg`;

/** Opens the camera or the photo library and keeps the chosen picture inside the app, so deleting it from Photos does not lose it. */
export async function pickBillPhoto(source: PhotoSource): Promise<PickResult> {
  try {
    if (source === 'camera') {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) return { error: 'denied' };
    }
    // Quality 0.6 keeps a bill readable while keeping the file small.
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6 };
    const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    const uri = result.canceled ? null : result.assets?.[0]?.uri;
    if (!uri) return null;

    const dir = billsDir();
    dir.create({ idempotent: true, intermediates: true });
    const name = newName();
    await new File(uri).copy(new File(dir, name));
    return { name };
  } catch {
    return { error: 'failed' };
  }
}

/** Where to show the photo from. Only the file name is stored, because the app's folder path can change. */
export function billPhotoUri(name: string): string {
  return new File(billsDir(), name).uri;
}

/** Deletes every kept photo, for "delete all my data". */
export function deleteAllBillPhotos(): void {
  try {
    const dir = billsDir();
    if (dir.exists) dir.delete();
  } catch {
    // Nothing to clean up.
  }
}

/** Deletes photo files; missing files are ignored. */
export function deleteBillPhotos(names: string[]): void {
  for (const name of names) {
    try {
      const f = new File(billsDir(), name);
      if (f.exists) f.delete();
    } catch {
      // Already gone or unreadable: nothing to clean up.
    }
  }
}
