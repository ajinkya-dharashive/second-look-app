import AsyncStorage from '@react-native-async-storage/async-storage';

export const FIRST_TIP_KEY = 'obd.tip.firstScan';

/** The first-scan tip shows only to someone who has not scanned yet and has not closed it. */
export const shouldShowFirstTip = (hasScan: boolean, dismissed: boolean): boolean => !hasScan && !dismissed;

export async function loadTipDismissed(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(FIRST_TIP_KEY)) === '1';
  } catch {
    // Unreadable storage: treat the tip as closed rather than nagging.
    return true;
  }
}

export async function saveTipDismissed(): Promise<void> {
  await AsyncStorage.setItem(FIRST_TIP_KEY, '1');
}
