import AsyncStorage from '@react-native-async-storage/async-storage';
import { CHAT_KEY_PREFIX, isChatKey, parseChat, parseSavedChat, SavedChat, serializeChat } from './chatHistory';
import { ChatMessage } from './prompt';

const key = (chatId: string) => `${CHAT_KEY_PREFIX}${chatId}`;

export async function loadChat(chatId: string): Promise<ChatMessage[]> {
  try {
    return parseChat(await AsyncStorage.getItem(key(chatId)));
  } catch {
    return [];
  }
}

export async function saveChat(chatId: string, messages: ChatMessage[]): Promise<void> {
  try {
    await AsyncStorage.setItem(key(chatId), serializeChat(messages));
  } catch {
    // A chat that fails to save is not worth interrupting the conversation.
  }
}

export async function deleteChat(chatId: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(key(chatId));
  } catch {
    // Nothing useful to do; the next save overwrites it anyway.
  }
}

export async function countChats(): Promise<number> {
  try {
    return (await AsyncStorage.getAllKeys()).filter(isChatKey).length;
  } catch {
    return 0;
  }
}

export async function clearAllChats(): Promise<void> {
  try {
    await AsyncStorage.multiRemove((await AsyncStorage.getAllKeys()).filter(isChatKey));
  } catch {
    // Nothing useful to do; the manage page re-counts afterwards.
  }
}

/** Every saved chat, newest first; chats saved before times were recorded sort last. */
export async function listChats(): Promise<SavedChat[]> {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter(isChatKey);
    const rows = await AsyncStorage.multiGet(keys);
    return rows
      .map(([k, raw]) => parseSavedChat(k.slice(CHAT_KEY_PREFIX.length), raw))
      .filter((c): c is SavedChat => c !== null)
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}
