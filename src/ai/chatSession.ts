// Which conversation is open for each chat group (the general chat, a scan, a code), kept only while the app is
// running. A new launch starts the general chat empty; switching tabs and menus inside the app comes back to the
// conversation that was open. The conversations themselves are saved on the phone either way.
const open = new Map<string, string>();

/** The conversation last open for this group during this run of the app, or null on a fresh launch. */
export const openChatId = (baseId: string): string | null => open.get(baseId) ?? null;

export function rememberOpenChat(baseId: string, chatId: string): void {
  open.set(baseId, chatId);
}

/** For tests. */
export function forgetOpenChats(): void {
  open.clear();
}
