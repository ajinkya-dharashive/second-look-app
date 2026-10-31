import { REMINDER_DAYS } from '../reminders/expiry';
import type { ReminderStatus } from '../reminders/notifications';

export interface ReminderRow {
  sub: string;
  /** What tapping does: open the phone's settings, or ask for permission now. */
  action: 'settings' | 'ask';
}

/** The Settings row for reminders, in words that match the notification permission. Null when notifications are unavailable. */
export function reminderRow(status: ReminderStatus): ReminderRow | null {
  switch (status) {
    case 'on':
      return { sub: `On. You are reminded ${REMINDER_DAYS} days before a date. Tap to change in your phone settings.`, action: 'settings' };
    case 'off':
      return { sub: "Off in your phone's settings, so no reminders arrive. Tap to open them.", action: 'settings' };
    case 'unasked':
      return { sub: 'Tap to turn on reminders for PUC, insurance and service dates.', action: 'ask' };
    case 'unavailable':
      return null;
  }
}
