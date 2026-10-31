import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, FileMode, Paths } from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { BackupFile, backupFileName, isBackupKey, ParsedBackup, parseBackup, writeBackupParts } from './backup';

const PREFIX = 'second-look-backup-';

export type ExportResult = 'shared' | 'unavailable' | 'failed';

const billsDir = () => new Directory(Paths.document, 'bills');

function listPhotos(): File[] {
  const dir = billsDir();
  return dir.exists ? dir.list().filter((f): f is File => f instanceof File) : [];
}

/** Writes everything to one file and opens the share sheet, so it can be saved to Files, Drive or sent to yourself. */
export async function exportBackup(): Promise<ExportResult> {
  let out: File | null = null;
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter(isBackupKey);
    const stored = Object.fromEntries(await AsyncStorage.multiGet(keys));
    const photos = listPhotos();

    // Older backups left in the cache hold personal data, so clear them first.
    for (const f of new Directory(Paths.cache).list()) if (f instanceof File && f.name.startsWith(PREFIX)) f.delete();

    out = new File(Paths.cache, backupFileName());
    out.create();
    // Written piece by piece, one photo at a time, so many photos do not all sit in memory as one big string.
    const handle = out.open(FileMode.Truncate);
    try {
      const encoder = new TextEncoder();
      await writeBackupParts(
        stored,
        photos.map((f) => f.name),
        (name) => photos.find((f) => f.name === name)!.base64(),
        (part) => handle.writeBytes(encoder.encode(part)),
      );
    } finally {
      handle.close();
    }
    if (!(await Sharing.isAvailableAsync())) return 'unavailable';
    await Sharing.shareAsync(out.uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: 'Save your backup' });
    return 'shared';
  } catch {
    return 'failed';
  } finally {
    // On Android the share target may still be reading the file; the next backup clears it instead.
    if (Platform.OS === 'ios') {
      try {
        if (out?.exists) out.delete();
      } catch {
        // Nothing to clean up.
      }
    }
  }
}

/** Lets the owner choose a backup file and checks it. Null when they cancel. */
export async function pickBackup(): Promise<ParsedBackup | null> {
  try {
    const picked = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
    if (picked.canceled || !picked.assets?.[0]) return null;
    const file = new File(picked.assets[0].uri);
    const text = await file.text();
    try {
      file.delete();
    } catch {
      // The cached copy is cleaned up by the system anyway.
    }
    return parseBackup(text);
  } catch {
    return { ok: false, problem: 'damaged' };
  }
}

/** Replaces the saved data and photos on this phone with the backup's. False when something went wrong. */
export async function restoreBackup(backup: BackupFile): Promise<boolean> {
  try {
    const dir = billsDir();
    dir.create({ idempotent: true, intermediates: true });
    for (const [name, data] of Object.entries(backup.photos)) {
      const f = new File(dir, name);
      if (f.exists) f.delete();
      f.create();
      await f.write(data, { encoding: 'base64' });
    }
    // The saved data goes in before anything is deleted, so a failure here leaves the old photos in place.
    const gone = (await AsyncStorage.getAllKeys()).filter((k) => isBackupKey(k) && !(k in backup.keys));
    if (gone.length > 0) await AsyncStorage.multiRemove(gone);
    await AsyncStorage.multiSet(Object.entries(backup.keys));
    // Photos that are not in the backup belong to data that was just replaced.
    for (const f of listPhotos()) if (!(f.name in backup.photos)) f.delete();
    return true;
  } catch {
    return false;
  }
}
