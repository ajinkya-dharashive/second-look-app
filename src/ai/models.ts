export interface ModelSpec {
  id: string;
  label: string;
  /** One plain line on what this model is good for. */
  blurb: string;
  fileName: string;
  url: string;
  sizeBytes: number;
  /** Minimum device RAM (bytes) before this model is offered. */
  minRamBytes: number;
}

const GB = 1024 ** 3;

// Quantized GGUF files, downloaded on demand, one at a time. Public repos, no login needed. Each link is pinned to a
// commit (not `main`), so a re-upload or rename by the repo owner cannot change or remove the file under the app.
// The order matters: recommendedModel picks the first one the phone has enough memory for.
export const MODELS: readonly ModelSpec[] = [
  {
    id: 'gemma-3-1b',
    label: 'Gemma 3 1B',
    blurb: 'A good balance of speed and answer quality.',
    fileName: 'gemma-3-1b-it-Q4_K_M.gguf',
    url: 'https://huggingface.co/ggml-org/gemma-3-1b-it-GGUF/resolve/f9c28bcd85737ffc5aef028638d3341d49869c27/gemma-3-1b-it-Q4_K_M.gguf',
    sizeBytes: 806058240,
    minRamBytes: 3.5 * GB,
  },
  {
    id: 'qwen-2.5-1.5b',
    label: 'Qwen 2.5 1.5B',
    blurb: 'The most capable of the three, but slower. Needs a phone with plenty of memory.',
    fileName: 'qwen2.5-1.5b-instruct-q4_k_m.gguf',
    url: 'https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/91cad51170dc346986eccefdc2dd33a9da36ead9/qwen2.5-1.5b-instruct-q4_k_m.gguf',
    sizeBytes: 1117320736,
    minRamBytes: 6 * GB,
  },
  {
    id: 'qwen-2.5-0.5b',
    label: 'Qwen 2.5 0.5B',
    blurb: 'Smallest and fastest. Best for older phones.',
    fileName: 'qwen2.5-0.5b-instruct-q4_k_m.gguf',
    url: 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/9217f5db79a29953eb74d5343926648285ec7e67/qwen2.5-0.5b-instruct-q4_k_m.gguf',
    sizeBytes: 491400032,
    minRamBytes: 2 * GB,
  },
];

/** Smallest download first, for showing the choices. */
export const MODELS_BY_SIZE: readonly ModelSpec[] = [...MODELS].sort((a, b) => a.sizeBytes - b.sizeBytes);

/** Whether the phone has enough memory for the model. When the memory is unknown, every model is allowed. */
export const fitsMemory = (model: ModelSpec, totalRamBytes: number | null): boolean => totalRamBytes == null || totalRamBytes >= model.minRamBytes;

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
