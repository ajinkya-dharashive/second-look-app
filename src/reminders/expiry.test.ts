import { dateToIso, describeExpiry, daysUntil, dueItems, expiryStatus, formatDate, maskDate, parseDate, reminderTime, textToDate } from './expiry';

// Local-time dates throughout, matching how the app reads them.
const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h, 0, 0);

describe('parseDate / formatDate / maskDate', () => {
  test('accepts real dates, including leap day', () => {
    expect(parseDate('14/11/2026')).toBe('2026-11-14');
    expect(parseDate('29/02/2028')).toBe('2028-02-29');
  });

  test('rejects impossible or malformed dates', () => {
    for (const bad of ['29/02/2027', '31/04/2026', '00/05/2026', '15/13/2026', '1/1/2026', '2026-11-14', '14-11-2026', '', 'abc', '14/11/1999']) {
      expect(parseDate(bad)).toBeNull();
    }
  });

  test('formats back and forth', () => {
    expect(formatDate('2026-11-14')).toBe('14/11/2026');
    expect(formatDate('')).toBe('');
    expect(formatDate('nope')).toBe('');
  });

  test('mask inserts slashes while typing and ignores other characters', () => {
    expect(maskDate('1')).toBe('1');
    expect(maskDate('141')).toBe('14/1');
    expect(maskDate('14112')).toBe('14/11/2');
    expect(maskDate('14112026')).toBe('14/11/2026');
    expect(maskDate('14/11/2026999')).toBe('14/11/2026');
    expect(maskDate('a1b4')).toBe('14');
  });
});

describe('daysUntil and expiryStatus', () => {
  const now = at(2026, 10, 28, 15);

  test('counts whole calendar days regardless of the time of day', () => {
    expect(daysUntil('2026-10-28', now)).toBe(0);
    expect(daysUntil('2026-10-29', now)).toBe(1);
    expect(daysUntil('2026-11-12', now)).toBe(15);
    expect(daysUntil('2026-10-27', now)).toBe(-1);
    expect(daysUntil('garbage', now)).toBeNull();
  });

  test('status boundaries: 15 days is soon, 16 is ok, yesterday is expired', () => {
    expect(expiryStatus('', now)).toBe('none');
    expect(expiryStatus('2026-10-27', now)).toBe('expired');
    expect(expiryStatus('2026-10-28', now)).toBe('soon');
    expect(expiryStatus('2026-11-12', now)).toBe('soon');
    expect(expiryStatus('2026-11-13', now)).toBe('ok');
  });

  test('describes the remaining time', () => {
    expect(describeExpiry(12)).toBe('expires in 12 days');
    expect(describeExpiry(1)).toBe('expires tomorrow');
    expect(describeExpiry(0)).toBe('expires today');
    expect(describeExpiry(-1)).toBe('expired yesterday');
    expect(describeExpiry(-5)).toBe('expired 5 days ago');
  });
});

describe('reminderTime', () => {
  test('15 days before expiry at 9:00 when that is still ahead', () => {
    const t = reminderTime('2026-12-20', at(2026, 10, 28))!;
    expect(t.getTime()).toBe(at(2026, 12, 5, 9).getTime());
  });

  test('inside the window it is the next 9:00', () => {
    // expiry in 5 days, now is 14:00 -> tomorrow 9:00
    expect(reminderTime('2026-11-02', at(2026, 10, 28, 14))!.getTime()).toBe(at(2026, 10, 29, 9).getTime());
    // before 9:00 -> today 9:00
    expect(reminderTime('2026-11-02', at(2026, 10, 28, 7))!.getTime()).toBe(at(2026, 10, 28, 9).getTime());
  });

  test('expiry today but already past 9:00: the next 9:00 would be after expiry, so none', () => {
    expect(reminderTime('2026-10-28', at(2026, 10, 28, 14))).toBeNull();
    expect(reminderTime('2026-10-28', at(2026, 10, 28, 7))!.getTime()).toBe(at(2026, 10, 28, 9).getTime());
  });

  test('expiry tomorrow: tomorrow 9:00 still counts', () => {
    expect(reminderTime('2026-10-29', at(2026, 10, 28, 14))!.getTime()).toBe(at(2026, 10, 29, 9).getTime());
  });

  test('expired or invalid gives none', () => {
    expect(reminderTime('2026-10-01', at(2026, 10, 28))).toBeNull();
    expect(reminderTime('', at(2026, 10, 28))).toBeNull();
  });
});

describe('dueItems', () => {
  const now = at(2026, 10, 28);

  test('lists only expired and due-soon documents, most urgent first', () => {
    const items = dueItems({ pucExpiry: '2026-11-05', insuranceExpiry: '2026-10-20' }, now);
    expect(items.map((i) => [i.kind, i.status])).toEqual([
      ['insurance', 'expired'],
      ['puc', 'soon'],
    ]);
  });

  test('skips documents that are far off or not set', () => {
    expect(dueItems({ pucExpiry: '2027-03-01', insuranceExpiry: '' }, now)).toEqual([]);
  });
});

describe('picker helpers', () => {
  test('dateToIso uses the local calendar day', () => {
    expect(dateToIso(at(2026, 11, 4, 23))).toBe('2026-11-04');
    expect(dateToIso(new Date(2026, 0, 1, 0, 5))).toBe('2026-01-01');
  });
  test('textToDate reads a typed date, or null', () => {
    expect(textToDate('14/11/2026')?.getTime()).toBe(new Date(2026, 10, 14).getTime());
    expect(textToDate('31/02/2026')).toBeNull();
    expect(textToDate('')).toBeNull();
  });
});
