import AsyncStorage from '@react-native-async-storage/async-storage';
import { clearLog } from '../log/logger';
import { cancelAllReminders } from '../reminders/notifications';
import { deleteAllBillPhotos } from '../service/billPhotos';
import { isWipeKey } from './wipe';

/** Deletes everything the owner has saved: records, chats, photos, reminders and the event log. False if something failed. */
export async function wipeAllData(): Promise<boolean> {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter(isWipeKey);
    if (keys.length > 0) await AsyncStorage.multiRemove(keys);
    deleteAllBillPhotos();
    await cancelAllReminders();
    await clearLog();
    return true;
  } catch {
    return false;
  }
}
