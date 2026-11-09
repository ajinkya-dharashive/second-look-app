import { isLoaded, loadedModelId, loadModel, releaseModel } from './llm';
import { fitsMemory, formatSize, MODELS, modelById, ModelSpec, recommendedModel } from './models';
import { deleteModel, deviceRamBytes, downloadModel, hasRoomFor, isDownloaded } from './modelStore';

/** `downloaded` = on disk but not loaded into memory. `broken` = on disk, but it would not start (the reason is in `error`). */
export type ModelPhase = 'checking' | 'idle' | 'downloaded' | 'downloading' | 'loading' | 'ready' | 'broken';

export interface ModelState {
  phase: ModelPhase;
  /** 0..1 while downloading. */
  progress: number;
  error: string | null;
  /** The model on the phone, or the one chosen to download next. Only one model is kept at a time. */
  modelId: string;
}

/**
 * The model's download and load state lives here, outside any screen, so a download keeps going when the
 * owner switches tab or page, and the screen picks up where it is when they come back.
 * Only one model is kept on the phone: to switch, the owner deletes it and picks another.
 */
export const recommended: ModelSpec = recommendedModel(deviceRamBytes());

let state: ModelState = { phase: isLoaded() ? 'ready' : 'checking', progress: 0, error: null, modelId: loadedModelId() ?? recommended.id };
const listeners = new Set<() => void>();
let abort: AbortController | null = null;
let checked = false;

function set(patch: Partial<ModelState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export const getState = (): ModelState => state;

export const currentModel = (): ModelSpec => modelById(state.modelId);

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const message = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

/** Looks on the phone for a downloaded model, once. Later calls do nothing. */
export async function check(): Promise<void> {
  if (checked || state.phase !== 'checking') return;
  checked = true;
  try {
    let kept: ModelSpec | null = null;
    for (const m of MODELS) {
      if (!(await isDownloaded(m))) continue;
      // Only one model is kept: any further complete file is leftover and is removed.
      if (kept) deleteModel(m);
      else kept = m;
    }
    set(kept ? { phase: 'downloaded', modelId: kept.id } : { phase: 'idle' });
  } catch (e) {
    set({ phase: 'idle', error: message(e, 'Could not check for the model.') });
  }
}

/** Picks which model to download next. Only possible while none is on the phone and nothing is downloading. */
export function select(id: string): void {
  if (state.phase !== 'idle') return;
  const model = MODELS.find((m) => m.id === id);
  if (!model || !fitsMemory(model, deviceRamBytes())) return;
  set({ modelId: id, error: null });
}

export async function load(): Promise<void> {
  if (state.phase === 'loading' || state.phase === 'ready' || state.phase === 'downloading') return;
  set({ error: null, phase: 'loading' });
  try {
    await loadModel(currentModel());
    set({ phase: 'ready' });
  } catch (e) {
    // The file is still on the phone, so the choice stays closed; the owner can try again or delete it.
    set({ error: message(e, 'Could not load the model.'), phase: 'broken' });
  }
}

export async function download(): Promise<void> {
  if (state.phase === 'downloading') return;
  set({ error: null });
  const model = currentModel();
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

/** Deletes the model on the phone, freeing the choice again. If that fails the model stays and the reason is shown. */
export async function remove(): Promise<void> {
  try {
    await releaseModel();
    deleteModel(currentModel());
    set({ error: null, phase: 'idle' });
  } catch (e) {
    set({ error: message(e, 'Could not delete the model. Close the app and try again.') });
  }
}
