import { initLlama, LlamaContext } from 'llama.rn';
import { Platform } from 'react-native';
import { ModelSpec } from './models';
import { modelPath } from './modelStore';
import { buildGateMessages, ChatMessage, looksLikeDtc, parseGateAnswer } from './prompt';

let ctx: LlamaContext | null = null;
let loadedId: string | null = null;

/** Loads the model once and keeps it; switching models releases the old one first. */
export async function loadModel(model: ModelSpec): Promise<void> {
  if (ctx && loadedId === model.id) return;
  await releaseModel();
  ctx = await initLlama({
    model: modelPath(model),
    n_ctx: 2048,
    // Metal on iOS; CPU on Android for the widest device support.
    n_gpu_layers: Platform.OS === 'ios' ? 99 : 0,
  });
  loadedId = model.id;
}

export async function releaseModel(): Promise<void> {
  const c = ctx;
  ctx = null;
  loadedId = null;
  if (c) await c.release();
}

/** Which model is in memory now, or null. */
export const loadedModelId = (): string | null => loadedId;

export function isLoaded(): boolean {
  return ctx != null;
}

/** Streams the reply token by token and resolves with the full text. */
export async function ask(messages: ChatMessage[], onToken: (partial: string) => void): Promise<string> {
  if (!ctx) throw new Error('Model is not loaded.');
  let text = '';
  const result = await ctx.completion(
    { messages, n_predict: 256, temperature: 0.3, stop: ['<end_of_turn>', '<|im_end|>'] },
    (t) => {
      text += t.token;
      onToken(text);
    },
  );
  return (result.text || text).trim();
}

/**
 * Quick yes/no check that a question is about vehicles. Trouble codes skip it, and any failure lets the
 * question through, since the main prompt is scoped too.
 */
export async function isOnTopic(question: string, lastAssistantReply?: string): Promise<boolean> {
  if (!ctx || looksLikeDtc(question)) return true;
  try {
    const result = await ctx.completion({
      messages: buildGateMessages(question, lastAssistantReply),
      n_predict: 4,
      temperature: 0,
    });
    return parseGateAnswer(result.text);
  } catch {
    return true;
  }
}

export async function stop(): Promise<void> {
  if (ctx) await ctx.stopCompletion();
}
