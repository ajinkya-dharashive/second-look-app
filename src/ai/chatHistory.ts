import { ChatMessage } from './prompt';

/** Most messages kept per saved chat, so storage stays small. */
export const MAX_SAVED_MESSAGES = 40;

/** AsyncStorage key prefix for saved chats; the chat id follows it. */
export const CHAT_KEY_PREFIX = 'ai.chat.';

export const isChatKey = (key: string): boolean => key.startsWith(CHAT_KEY_PREFIX);

const ROLES = new Set(['user', 'assistant']);
const TITLE_MAX = 60;

/** What the chat list shows; `updatedAt` is 0 for chats saved before times were recorded. */
export interface SavedChat {
  id: string;
  title: string;
  updatedAt: number;
  messages: ChatMessage[];
}

/** Id of the saved chat for a scan; each scan keeps its own conversation. */
export const scanChatId = (timestamp: number): string => `scan-${timestamp}`;

/** Id of the saved chat for one fault code opened from its dialog. */
export const codeChatId = (code: string): string => `code-${code.trim().toUpperCase()}`;

/** Chat opened from the Ask AI tab, with no scan attached. */
export const GENERAL_CHAT_ID = 'general';

// A scan, code or the general chat can hold several conversations: `<base>~<time started>`.
const CONVERSATION_SEPARATOR = '~';

/** Id for a new conversation under a base id (`scan-…`, `code-…` or `general`). */
export const newChatId = (baseId: string, now: number = Date.now()): string => `${baseId}${CONVERSATION_SEPARATOR}${now}`;

/** The scan, code or general id a conversation belongs to; chats saved before this had no suffix. */
export const baseChatId = (id: string): string => id.split(CONVERSATION_SEPARATOR)[0];

export type ChatTarget =
  | { kind: 'scan'; timestamp: number }
  | { kind: 'code'; code: string }
  | { kind: 'general' };

/** Reverses the id helpers above, so a saved chat can be reopened with the right context. */
export function parseChatId(id: string): ChatTarget | null {
  const base = baseChatId(id);
  if (base === GENERAL_CHAT_ID) return { kind: 'general' };
  const scan = /^scan-(\d+)$/.exec(base);
  if (scan) return { kind: 'scan', timestamp: Number(scan[1]) };
  const code = /^code-([A-Z0-9]+)$/.exec(base);
  if (code) return { kind: 'code', code: code[1] };
  return null;
}

/** First question, trimmed to fit a list row. */
export function titleFor(messages: ChatMessage[]): string {
  const first = messages.find((m) => m.role === 'user')?.content.trim().replace(/\s+/g, ' ');
  if (!first) return 'Chat';
  return first.length > TITLE_MAX ? `${first.slice(0, TITLE_MAX - 1)}…` : first;
}

function cleanMessages(data: unknown): ChatMessage[] {
  if (!Array.isArray(data)) return [];
  const ok = data.filter(
    (m): m is ChatMessage =>
      typeof m === 'object' &&
      m !== null &&
      ROLES.has((m as ChatMessage).role) &&
      typeof (m as ChatMessage).content === 'string' &&
      (m as ChatMessage).content.length > 0,
  );
  return ok.slice(-MAX_SAVED_MESSAGES);
}

/**
 * Reads a stored chat. Accepts the current format and the first one (a bare message array), and drops
 * anything malformed since storage can be edited or corrupted.
 */
export function parseSavedChat(id: string, raw: string | null): SavedChat | null {
  if (!raw) return null;
  try {
    const data: unknown = JSON.parse(raw);
    const obj = typeof data === 'object' && data !== null && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
    const messages = cleanMessages(obj ? obj.messages : data);
    if (messages.length === 0) return null;
    const title = obj && typeof obj.title === 'string' && obj.title ? obj.title : titleFor(messages);
    const updatedAt = obj && typeof obj.updatedAt === 'number' ? obj.updatedAt : 0;
    return { id, title, updatedAt, messages };
  } catch {
    return null;
  }
}

export function parseChat(raw: string | null): ChatMessage[] {
  return parseSavedChat('', raw)?.messages ?? [];
}

export function serializeChat(messages: ChatMessage[], now: number = Date.now()): string {
  const kept = messages.filter((m) => m.content.length > 0).slice(-MAX_SAVED_MESSAGES);
  return JSON.stringify({ title: titleFor(kept), updatedAt: now, messages: kept });
}
