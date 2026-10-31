import { useEffect, useSyncExternalStore } from 'react';
import { cancel, check, download, getState, load, model, ModelPhase, remove, subscribe } from './modelController';

export type { ModelPhase };

/**
 * Download, load and delete the on-device model. The state is shared with every screen and outlives them, so a
 * download keeps going when the owner leaves the page. The chat loads the model as soon as it is on the phone;
 * the manage page only looks at the file so opening it does not put the model in memory.
 */
export function useAiModel(autoLoad: boolean) {
  const state = useSyncExternalStore(subscribe, getState);

  useEffect(() => {
    check();
  }, []);

  useEffect(() => {
    if (autoLoad && state.phase === 'downloaded') load();
  }, [autoLoad, state.phase]);

  // Between "on the phone" and "loading" the chat shows loading, not a download button.
  const phase: ModelPhase = autoLoad && state.phase === 'downloaded' ? 'loading' : state.phase;
  return { model, phase, progress: state.progress, error: state.error, download, cancel, remove };
}
