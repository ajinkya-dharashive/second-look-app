import { Platform, Share } from 'react-native';

/** Hands the report to the phone's share sheet (Copy, Drive, email, chat). In a browser it is copied instead. */
export async function shareReport(text: string): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (Platform.OS === 'web') {
      await navigator.clipboard.writeText(text);
      return 'copied';
    }
    await Share.share({ title: 'Second Look report', message: text });
    return 'shared';
  } catch {
    return 'failed';
  }
}

/** Phone and OS for the report header, e.g. "android 15 · samsung SM-S911B". */
export function deviceSummary(): string {
  const c = (Platform as { constants?: { Brand?: string; Model?: string } }).constants;
  const model = [c?.Brand, c?.Model].filter(Boolean).join(' ');
  return `${Platform.OS} ${Platform.Version}${model ? ` · ${model}` : ''}`;
}
