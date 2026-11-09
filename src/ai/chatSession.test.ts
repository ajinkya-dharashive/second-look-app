import { forgetOpenChats, openChatId, rememberOpenChat } from './chatSession';

beforeEach(forgetOpenChats);

test('a fresh launch has no conversation open', () => expect(openChatId('general')).toBeNull());

test('the open conversation is remembered per group while the app runs', () => {
  rememberOpenChat('general', 'general~1');
  rememberOpenChat('scan-9', 'scan-9~2');
  expect(openChatId('general')).toBe('general~1');
  expect(openChatId('scan-9')).toBe('scan-9~2');
  rememberOpenChat('general', 'general~3'); // a new chat replaces it
  expect(openChatId('general')).toBe('general~3');
});
