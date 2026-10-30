import AsyncStorage from '@react-native-async-storage/async-storage';
import { cleanDocs, VehicleDocs } from '../vehicle/documents';

export const DOCS_KEY = 'obd.documents';

export async function saveDocuments(docs: VehicleDocs): Promise<void> {
  await AsyncStorage.setItem(DOCS_KEY, JSON.stringify(docs));
}

/** Never throws: corrupt or missing storage gives no documents. */
export async function loadDocuments(): Promise<VehicleDocs> {
  try {
    const raw = await AsyncStorage.getItem(DOCS_KEY);
    return raw ? cleanDocs(JSON.parse(raw)) : {};
  } catch {
    return {};
  }
}
