import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

export type PdfOutcome = 'shared' | 'printed' | 'unavailable' | 'failed';

/**
 * Turns the HTML into a PDF in the app's cache and opens the share sheet for it. Works offline: nothing is sent anywhere.
 * On the web there is no file to share, so the browser's print dialog opens (choose "Save as PDF").
 */
export async function sharePdf(html: string): Promise<PdfOutcome> {
  try {
    if (Platform.OS === 'web') {
      await Print.printToFileAsync({ html });
      return 'printed';
    }
    const { uri } = await Print.printToFileAsync({ html });
    if (!(await Sharing.isAvailableAsync())) return 'unavailable';
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Second Look report' });
    return 'shared';
  } catch {
    return 'failed';
  }
}
