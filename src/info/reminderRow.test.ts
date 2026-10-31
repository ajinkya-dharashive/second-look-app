import { reminderRow } from './reminderRow';

test('each state says what is true and what a tap does', () => {
  expect(reminderRow('on')).toMatchObject({ action: 'settings' });
  expect(reminderRow('off')).toMatchObject({ action: 'settings' });
  expect(reminderRow('unasked')).toMatchObject({ action: 'ask' });
  expect(reminderRow('on')!.sub).toMatch(/On/);
  expect(reminderRow('off')!.sub).toMatch(/Off/);
});

test('hidden when notifications are unavailable', () => expect(reminderRow('unavailable')).toBeNull());
