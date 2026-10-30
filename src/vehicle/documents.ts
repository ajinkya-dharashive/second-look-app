/** Photos of a vehicle's papers (RC, insurance, PUC certificate), kept on this phone. All pure. */

export type DocKind = 'rc' | 'insurance' | 'puc' | 'other';

export const DOC_KINDS: Record<DocKind, { label: string; hint: string }> = {
  rc: { label: 'Registration certificate (RC)', hint: 'Front and back' },
  insurance: { label: 'Insurance policy', hint: 'The page with the policy number and dates' },
  puc: { label: 'PUC certificate', hint: 'The latest certificate' },
  other: { label: 'Other papers', hint: 'Anything else you want at hand' },
};

export const DOC_KIND_ORDER: readonly DocKind[] = ['rc', 'insurance', 'puc', 'other'];

/** Most pictures kept for one kind of paper: front and back, plus a couple of spares. */
export const MAX_DOC_PHOTOS = 4;

/** Photo file names per vehicle, per kind of paper. */
export type VehicleDocs = Record<string, Partial<Record<DocKind, string[]>>>;

export function docPhotos(docs: VehicleDocs, vehicleId: string, kind: DocKind): string[] {
  return docs[vehicleId]?.[kind] ?? [];
}

/** Adds a photo unless the paper already has the most allowed; never changes the input. */
export function addDocPhoto(docs: VehicleDocs, vehicleId: string, kind: DocKind, name: string): VehicleDocs {
  const current = docPhotos(docs, vehicleId, kind);
  if (current.length >= MAX_DOC_PHOTOS || current.includes(name)) return docs;
  return { ...docs, [vehicleId]: { ...docs[vehicleId], [kind]: [...current, name] } };
}

export function removeDocPhoto(docs: VehicleDocs, vehicleId: string, kind: DocKind, name: string): VehicleDocs {
  const left = docPhotos(docs, vehicleId, kind).filter((p) => p !== name);
  const { [kind]: _dropped, ...others } = docs[vehicleId] ?? {};
  const next = left.length > 0 ? { ...others, [kind]: left } : others;
  if (Object.keys(next).length === 0) {
    const { [vehicleId]: _gone, ...rest } = docs;
    return rest;
  }
  return { ...docs, [vehicleId]: next };
}

/** Every photo file of a vehicle, so they can be deleted along with it. */
export function vehicleDocPhotos(docs: VehicleDocs, vehicleId: string): string[] {
  return Object.values(docs[vehicleId] ?? {}).flat();
}

export function removeVehicleDocs(docs: VehicleDocs, vehicleId: string): VehicleDocs {
  const { [vehicleId]: _gone, ...rest } = docs;
  return rest;
}

/** Keeps only well-formed data from storage, so one bad record cannot break the screen. */
export function cleanDocs(raw: unknown): VehicleDocs {
  const out: VehicleDocs = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [vehicleId, kinds] of Object.entries(raw as Record<string, unknown>)) {
    if (!kinds || typeof kinds !== 'object') continue;
    const clean: Partial<Record<DocKind, string[]>> = {};
    for (const kind of DOC_KIND_ORDER) {
      const list = (kinds as Record<string, unknown>)[kind];
      if (!Array.isArray(list)) continue;
      const names = list.filter((n): n is string => typeof n === 'string' && n !== '').slice(0, MAX_DOC_PHOTOS);
      if (names.length > 0) clean[kind] = names;
    }
    if (Object.keys(clean).length > 0) out[vehicleId] = clean;
  }
  return out;
}
