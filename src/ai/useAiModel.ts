import { useEffect, useRef, useState } from 'react';
import { isLoaded, loadModel, releaseModel } from './llm';
import { formatSize, ModelSpec, recommendedModel } from './models';
import { deleteModel, deviceRamBytes, downloadModel, hasRoomFor, isDownloaded } from './modelStore';

/** `downloaded` = on disk but not loaded into memory (only when autoLoad is off). */
export type ModelPhase = 'checking' | 'idle' | 'downloaded' | 'downloading' | 'loading' | 'ready';

/**
 * Download, load and delete the on-device model. The chat loads it straight away; the manage page only
 * looks at the file so opening it does not put the model in memory.
 */
export function useAiModel(autoLoad: boolean) {
  const [model] = useState<ModelSpec>(() => recommendedModel(deviceRamBytes()));
  const [phase, setPhase] = useState<ModelPhase>(isLoaded() ? 'ready' : 'checking');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  async function load() {
    setError(null);
    setPhase('loading');
    try {
      await loadModel(model);
      setPhase('ready');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the model.');
      setPhase('idle');
    }
  }

  async function download() {
    setError(null);
    if (!hasRoomFor(model)) {
      setError(`Not enough free storage. Free up about ${formatSize(model.sizeBytes)} and try again.`);
      return;
    }
    abort.current = new AbortController();
    setProgress(0);
    setPhase('downloading');
    try {
      await downloadModel(model, setProgress, abort.current.signal);
      if (autoLoad) await load();
      else setPhase('downloaded');
    } catch (e) {
      setPhase('idle');
      if (!abort.current?.signal.aborted) setError(e instanceof Error ? e.message : 'Download failed.');
    }
  }

  function cancel() {
    abort.current?.abort();
  }

  async function remove() {
    await releaseModel();
    deleteModel(model);
    setError(null);
    setPhase('idle');
  }

  useEffect(() => {
    if (phase === 'checking') {
      isDownloaded(model)
        .then((found) => {
          if (!found) {
            setPhase('idle');
            return undefined;
          }
          if (!autoLoad) {
            setPhase('downloaded');
            return undefined;
          }
          setPhase('loading');
          return loadModel(model).then(() => {
            setPhase('ready');
          });
        })
        .catch((e) => {
          setError(e instanceof Error ? e.message : 'Could not load the model.');
          setPhase('idle');
        });
    }
    return () => abort.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { model, phase, progress, error, download, cancel, remove };
}
