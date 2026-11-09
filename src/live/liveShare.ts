import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { shareReport } from '../log/share';
import type { LiveLogSession } from '../storage/liveLogStore';
import { buildLiveCsv } from './liveCsv';

export function liveCsvName(startedAt: number): string {
  const d = new Date(startedAt);
  const p = (n: number) => String(n).padStart(2, '0');
  return `second-look-live-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.csv`;
}

/** Writes the session as a CSV file and opens the share sheet. Falls back to sharing the text when no file can be shared. */
export async function shareLiveCsv(session: LiveLogSession): Promise<'shared' | 'copied' | 'failed'> {
  const csv = buildLiveCsv(session.columns, session.samples);
  try {
    if (Platform.OS !== 'web' && (await Sharing.isAvailableAsync())) {
      const file = new File(Paths.cache, liveCsvName(session.startedAt));
      if (file.exists) file.delete();
      file.create();
      file.write(csv);
      await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text', dialogTitle: 'Save your live data' });
      return 'shared';
    }
  } catch {
    // Fall through to sharing the text.
  }
  return shareReport(csv);
}
