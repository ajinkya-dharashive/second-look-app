export interface ModelSpec {
  id: string;
  label: string;
  fileName: string;
  url: string;
  sizeBytes: number;
  /** Minimum device RAM (bytes) we recommend before offering this model. */
  minRamBytes: number;
}

const GB = 1024 ** 3;

// Quantized GGUF files, downloaded once on demand. Public repos, no login needed.
export const MODELS: readonly ModelSpec[] = [
  {
    id: 'gemma-3-1b',
    label: 'Gemma 3 1B (better answers)',
    fileName: 'gemma-3-1b-it-Q4_K_M.gguf',
    url: 'https://huggingface.co/ggml-org/gemma-3-1b-it-GGUF/resolve/main/gemma-3-1b-it-Q4_K_M.gguf',
    sizeBytes: 806058240,
    minRamBytes: 3.5 * GB,
  },
  {
    id: 'qwen-2.5-0.5b',
    label: 'Qwen 2.5 0.5B (smaller, for older phones)',
    fileName: 'qwen2.5-0.5b-instruct-q4_k_m.gguf',
    url: 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf',
    sizeBytes: 491400032,
    minRamBytes: 2 * GB,
  },
];

export function modelById(id: string): ModelSpec {
  return MODELS.find((m) => m.id === id) ?? MODELS[0];
}

/** Best model this device can run comfortably; falls back to the smallest. */
export function recommendedModel(totalRamBytes: number | null): ModelSpec {
  if (totalRamBytes == null) return MODELS[MODELS.length - 1];
  const fits = MODELS.filter((m) => totalRamBytes >= m.minRamBytes);
  return fits[0] ?? MODELS[MODELS.length - 1];
}

export function formatSize(bytes: number): string {
  return bytes >= GB ? `${(bytes / GB).toFixed(1)} GB` : `${Math.round(bytes / 1024 ** 2)} MB`;
}
