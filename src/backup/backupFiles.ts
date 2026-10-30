import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { BackupFile, backupFileName, buildBackup, isBackupKey, ParsedBackup, parseBackup } from './backup';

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
    const photos: Record<string, string> = {};
    for (const f of listPhotos()) photos[f.name] = await f.base64();

    // Older backups left in the cache hold personal data, so clear them first.
    for (const f of new Directory(Paths.cache).list()) if (f instanceof File && f.name.startsWith(PREFIX)) f.delete();

    out = new File(Paths.cache, backupFileName());
    out.create();
    await out.write(JSON.stringify(buildBackup(stored, photos)));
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
    // Photos that are not in the backup belong to data being replaced.
    for (const f of listPhotos()) if (!(f.name in backup.photos)) f.delete();

    const gone = (await AsyncStorage.getAllKeys()).filter((k) => isBackupKey(k) && !(k in backup.keys));
    if (gone.length > 0) await AsyncStorage.multiRemove(gone);
    await AsyncStorage.multiSet(Object.entries(backup.keys));
    return true;
  } catch {
    return false;
  }
}
