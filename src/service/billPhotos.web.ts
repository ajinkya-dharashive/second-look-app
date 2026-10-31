/** Browser version, for trying the screens on a computer: the photo is kept as a small data address instead of a file. */

export type PhotoSource = 'camera' | 'library';
export type PickResult = { name: string } | { error: 'denied' | 'failed' } | null;

export function pickBillPhoto(_source: PhotoSource): Promise<PickResult> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      const reader = new FileReader();
      reader.onload = () => resolve({ name: String(reader.result) });
      reader.onerror = () => resolve({ error: 'failed' });
      reader.readAsDataURL(file);
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}

export const billPhotoUri = (name: string): string => name;

export function deleteBillPhotos(_names: string[]): void {}

export function deleteAllBillPhotos(): void {}
