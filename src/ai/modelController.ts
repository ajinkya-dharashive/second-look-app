import { isLoaded, loadModel, releaseModel } from './llm';
import { formatSize, ModelSpec, recommendedModel } from './models';
import { deleteModel, deviceRamBytes, downloadModel, hasRoomFor, isDownloaded } from './modelStore';

/** `downloaded` = on disk but not loaded into memory. */
export type ModelPhase = 'checking' | 'idle' | 'downloaded' | 'downloading' | 'loading' | 'ready';

export interface ModelState {
  phase: ModelPhase;
  /** 0..1 while downloading. */
  progress: number;
  error: string | null;
}

/**
 * The model's download and load state lives here, outside any screen, so a download keeps going when the
 * owner switches tab or page, and the screen picks up where it is when they come back.
 */
export const model: ModelSpec = recommendedModel(deviceRamBytes());

let state: ModelState = { phase: isLoaded() ? 'ready' : 'checking', progress: 0, error: null };
const listeners = new Set<() => void>();
let abort: AbortController | null = null;
let checked = false;

function set(patch: Partial<ModelState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export const getState = (): ModelState => state;

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const message = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

/** Looks for the model file once. Later calls do nothing. */
export async function check(): Promise<void> {
  if (checked || state.phase !== 'checking') return;
  checked = true;
  try {
    set({ phase: (await isDownloaded(model)) ? 'downloaded' : 'idle' });
  } catch (e) {
    set({ phase: 'idle', error: message(e, 'Could not check for the model.') });
  }
}

export async function load(): Promise<void> {
  if (state.phase === 'loading' || state.phase === 'ready') return;
  set({ error: null, phase: 'loading' });
  try {
    await loadModel(model);
    set({ phase: 'ready' });
  } catch (e) {
    set({ error: message(e, 'Could not load the model.'), phase: 'idle' });
  }
}

export async function download(): Promise<void> {
  if (state.phase === 'downloading') return;
  set({ error: null });
  if (!hasRoomFor(model)) {
    set({ error: `Not enough free storage. Free up about ${formatSize(model.sizeBytes)} and try again.` });
    return;
  }
  const controller = new AbortController();
  abort = controller;
  set({ progress: 0, phase: 'downloading' });
  try {
    await downloadModel(model, (progress) => set({ progress }), controller.signal);
    set({ phase: 'downloaded' });
  } catch (e) {
    set({ phase: 'idle', ...(controller.signal.aborted ? {} : { error: message(e, 'Download failed.') }) });
  }
}

export function cancel(): void {
  abort?.abort();
}

export async function remove(): Promise<void> {
  await releaseModel();
  deleteModel(model);
  set({ error: null, phase: 'idle' });
}
