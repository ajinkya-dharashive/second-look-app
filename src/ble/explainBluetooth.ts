import { Alert, Platform } from 'react-native';

/**
 * A short explanation shown just before Android's own Bluetooth prompt, which says little about why. It has one
 * button and that button leads straight to the system prompt, as Apple's privacy guidance asks.
 */
export function explainBluetooth(): Promise<void> {
  const modern = Number(Platform.Version) >= 31;
  const message = modern
    ? 'To find your OBD2 adapter, Android asks for access to nearby devices. Second Look uses it only to connect to your adapter.'
    : 'To find your OBD2 adapter, Android asks for access to your location, because it treats Bluetooth scanning that way. Second Look never reads your location.';
  return new Promise((resolve) => {
    Alert.alert('Allow Bluetooth access', message, [{ text: 'Continue', onPress: () => resolve() }], { cancelable: false });
  });
}
