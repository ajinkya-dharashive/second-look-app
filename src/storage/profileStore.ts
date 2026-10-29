import AsyncStorage from '@react-native-async-storage/async-storage';

/** Local-only profile. There is no sign-in; nothing leaves the device. */
export interface Profile {
  name: string;
  email: string;
}

const KEY = 'obd.profile';

export const EMPTY_PROFILE: Profile = { name: '', email: '' };

export async function saveProfile(p: Profile): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(p));
}

export async function loadProfile(): Promise<Profile> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? { ...EMPTY_PROFILE, ...(JSON.parse(raw) as Partial<Profile>) } : EMPTY_PROFILE;
  } catch {
    return EMPTY_PROFILE;
  }
}

export const firstName = (p: Profile): string => p.name.trim().split(/\s+/)[0] ?? '';

/** "Ajinkya Dharashive" -> "AD"; falls back to "?" when there is no name. */
export function initials(p: Profile): string {
  const parts = p.name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

/** Empty is fine (optional); otherwise a simple shape check, not a deliverability check. */
export const isValidEmail = (email: string): boolean => email === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
