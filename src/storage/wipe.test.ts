import { isWipeKey } from './wipe';

test('removes the owner\'s data, the log, the Wi-Fi address and chats', () => {
  for (const k of ['obd.vehicles', 'obd.history', 'obd.service', 'obd.documents', 'obd.profile', 'obd.activeVehicle', 'obd.log', 'obd.wifiAddress', 'obd.tip.firstScan', 'obd.rate', 'ai.chat.general']) {
    expect(isWipeKey(k)).toBe(true);
  }
});

test('keeps the appearance choice and unknown keys', () => {
  expect(isWipeKey('obd.theme')).toBe(false);
  expect(isWipeKey('something.else')).toBe(false);
});
