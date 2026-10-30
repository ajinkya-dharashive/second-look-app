/** Browser version, for trying the screens on a computer: the backup downloads as a file, and photos live inside the saved data. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BackupFile, backupFileName, buildBackup, isBackupKey, ParsedBackup, parseBackup } from './backup';

export type ExportResult = 'shared' | 'unavailable' | 'failed';

export async function exportBackup(): Promise<ExportResult> {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter(isBackupKey);
    const stored = Object.fromEntries(await AsyncStorage.multiGet(keys));
    const url = URL.createObjectURL(new Blob([JSON.stringify(buildBackup(stored, {}))], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = backupFileName();
    a.click();
    URL.revokeObjectURL(url);
    return 'shared';
  } catch {
    return 'failed';
  }
}

export function pickBackup(): Promise<ParsedBackup | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.onchange = async () => {
      const file = input.files?.[0];
      resolve(file ? parseBackup(await file.text()) : null);
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}

export async function restoreBackup(backup: BackupFile): Promise<boolean> {
  try {
    const gone = (await AsyncStorage.getAllKeys()).filter((k) => isBackupKey(k) && !(k in backup.keys));
    if (gone.length > 0) await AsyncStorage.multiRemove(gone);
    await AsyncStorage.multiSet(Object.entries(backup.keys));
    return true;
  } catch {
    return false;
  }
}
