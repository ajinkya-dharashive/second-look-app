import { ModelSpec } from './models';
import { ChatMessage } from './prompt';

/** The browser build has no on-device model engine (llama.rn is native only), so importing it there crashed the whole app. */
const UNAVAILABLE = 'The assistant runs in the phone app only.';

export async function loadModel(_model: ModelSpec): Promise<void> {
  throw new Error(UNAVAILABLE);
}

export async function releaseModel(): Promise<void> {}

export const loadedModelId = (): string | null => null;

export function isLoaded(): boolean {
  return false;
}

export async function ask(_messages: ChatMessage[], _onToken: (partial: string) => void): Promise<string> {
  throw new Error(UNAVAILABLE);
}

export async function isOnTopic(_question: string, _lastAssistantReply?: string): Promise<boolean> {
  return true;
}

export async function stop(): Promise<void> {}
