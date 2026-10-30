import {
  codeChatId,
  GENERAL_CHAT_ID,
  baseChatId,
  isChatKey,
  MAX_SAVED_MESSAGES,
  newChatId,
  parseChat,
  parseChatId,
  parseSavedChat,
  scanChatId,
  serializeChat,
  titleFor,
} from './chatHistory';
import { ChatMessage } from './prompt';

const msg = (i: number): ChatMessage => ({ role: i % 2 ? 'assistant' : 'user', content: `m${i}` });

describe('parseChat', () => {
  test('null, garbage and non-arrays give an empty chat', () => {
    expect(parseChat(null)).toEqual([]);
    expect(parseChat('not json')).toEqual([]);
    expect(parseChat('{"a":1}')).toEqual([]);
  });
  test('round-trips a saved chat', () => {
    const chat = [msg(0), msg(1)];
    expect(parseChat(serializeChat(chat))).toEqual(chat);
  });
  test('drops malformed entries, system messages and empty text', () => {
    const raw = JSON.stringify([
      msg(0),
      { role: 'system', content: 'secret prompt' },
      { role: 'user' },
      { role: 'assistant', content: '' },
      null,
      42,
    ]);
    expect(parseChat(raw)).toEqual([msg(0)]);
  });
  test('keeps only the newest messages', () => {
    const many = Array.from({ length: MAX_SAVED_MESSAGES + 5 }, (_, i) => msg(i));
    const back = parseChat(serializeChat(many));
    expect(back).toHaveLength(MAX_SAVED_MESSAGES);
    expect(back[back.length - 1]).toEqual(msg(MAX_SAVED_MESSAGES + 4));
  });
});

describe('serializeChat', () => {
  test('does not save a half-streamed empty reply', () => {
    const saved = JSON.parse(serializeChat([msg(0), { role: 'assistant', content: '' }]));
    expect(saved.messages).toEqual([msg(0)]);
  });
});

describe('chat ids', () => {
  test('one per scan, and one per code regardless of case', () => {
    expect(scanChatId(1700000000000)).toBe('scan-1700000000000');
    expect(codeChatId(' p0420 ')).toBe('code-P0420');
  });
});

test('isChatKey only matches saved chats, not other app data', () => {
  expect(isChatKey('ai.chat.scan-1')).toBe(true);
  expect(isChatKey('obd.profile')).toBe(false);
  expect(isChatKey('ai.chatter')).toBe(false);
});

describe('saved chat format', () => {
  test('stores a title from the first question and the save time', () => {
    const saved = parseSavedChat('scan-1', serializeChat([msg(0), msg(1)], 1234));
    expect(saved).toEqual({ id: 'scan-1', title: 'm0', updatedAt: 1234, messages: [msg(0), msg(1)] });
  });
  test('still opens chats saved as a bare message array, with no time', () => {
    const saved = parseSavedChat('code-P0420', JSON.stringify([msg(0), msg(1)]));
    expect(saved?.title).toBe('m0');
    expect(saved?.updatedAt).toBe(0);
    expect(saved?.messages).toHaveLength(2);
  });
  test('empty or corrupt chats are not listed', () => {
    expect(parseSavedChat('x', null)).toBeNull();
    expect(parseSavedChat('x', '[]')).toBeNull();
    expect(parseSavedChat('x', 'nope')).toBeNull();
    expect(parseSavedChat('x', JSON.stringify({ title: 't', updatedAt: 1, messages: [] }))).toBeNull();
  });
  test('a bad title or time falls back instead of breaking the row', () => {
    const raw = JSON.stringify({ title: 5, updatedAt: 'later', messages: [msg(0)] });
    expect(parseSavedChat('x', raw)).toEqual({ id: 'x', title: 'm0', updatedAt: 0, messages: [msg(0)] });
  });
});

describe('titleFor', () => {
  test('uses the first user message, collapsed and trimmed', () => {
    expect(titleFor([{ role: 'user', content: '  Is   it\nsafe? ' }])).toBe('Is it safe?');
  });
  test('long questions are cut with an ellipsis', () => {
    const t = titleFor([{ role: 'user', content: 'x'.repeat(100) }]);
    expect(t).toHaveLength(60);
    expect(t.endsWith('…')).toBe(true);
  });
  test('no user message gives a generic title', () => {
    expect(titleFor([{ role: 'assistant', content: 'hi' }])).toBe('Chat');
  });
});

describe('parseChatId', () => {
  test('reverses the id helpers', () => {
    expect(parseChatId(scanChatId(1700000000000))).toEqual({ kind: 'scan', timestamp: 1700000000000 });
    expect(parseChatId(codeChatId('p0420'))).toEqual({ kind: 'code', code: 'P0420' });
    expect(parseChatId(GENERAL_CHAT_ID)).toEqual({ kind: 'general' });
  });
  test('unknown ids are rejected', () => {
    expect(parseChatId('scan-abc')).toBeNull();
    expect(parseChatId('whatever')).toBeNull();
  });
});

describe('conversation ids', () => {
  test('a base id can hold many conversations', () => {
    const a = newChatId(scanChatId(1700000000000), 111);
    const b = newChatId(scanChatId(1700000000000), 222);
    expect(a).toBe('scan-1700000000000~111');
    expect(a).not.toBe(b);
    expect(baseChatId(a)).toBe('scan-1700000000000');
    expect(baseChatId(b)).toBe(baseChatId(a));
  });
  test('ids saved before conversations existed are their own base', () => {
    expect(baseChatId('code-P0420')).toBe('code-P0420');
    expect(baseChatId('general')).toBe('general');
  });
  test('parseChatId sees through the conversation suffix', () => {
    expect(parseChatId(newChatId(scanChatId(1700000000000), 5))).toEqual({ kind: 'scan', timestamp: 1700000000000 });
    expect(parseChatId(newChatId(codeChatId('p0420'), 5))).toEqual({ kind: 'code', code: 'P0420' });
    expect(parseChatId(newChatId(GENERAL_CHAT_ID, 5))).toEqual({ kind: 'general' });
  });
});
