import { DtcEntry } from '../dtc/dtcDatabase';
import { codeNote, codeTimeline, recurringNote } from './codeHistory';
import { ScanResult } from './scanner';

const entry = (code: string, urgency: DtcEntry['urgency'] = 'Moderate'): DtcEntry => ({
  code,
  short_description: `desc ${code}`,
  explanation: '',
  likely_causes: [],
  urgency,
  category: 'x',
});

const scan = (timestamp: number, ...codes: string[]): ScanResult => ({
  timestamp,
  codes: codes.map((c) => entry(c)),
  live: { rpm: null, coolantC: null, speedKmh: null },
});

// Stored newest first.
const history = [scan(300, 'P0420', 'P0301'), scan(200, 'P0301'), scan(100, 'P0420', 'P0171')];

describe('codeTimeline', () => {
  test('no scans means no tracks', () => expect(codeTimeline([])).toEqual([]));

  test('marks recurring, new and gone codes', () => {
    const tracks = codeTimeline(history);
    const status = Object.fromEntries(tracks.map((t) => [t.code, t.status]));
    expect(status).toEqual({ P0420: 'recurring', P0301: 'recurring', P0171: 'gone' });
  });

  test('a code only in the latest scan is new', () => {
    const t = codeTimeline([scan(200, 'P0500'), scan(100, 'P0420')]);
    expect(t.find((x) => x.code === 'P0500')).toMatchObject({ status: 'new', timesSeen: 1, firstSeen: 200, lastSeen: 200 });
  });

  test('counts sightings and keeps first and last seen', () => {
    const p0420 = codeTimeline(history).find((t) => t.code === 'P0420');
    expect(p0420).toMatchObject({ timesSeen: 2, firstSeen: 100, lastSeen: 300 });
  });

  test('a code that went away and was not seen again stays gone', () => {
    const t = codeTimeline([scan(300), scan(200, 'P0171'), scan(100, 'P0171')]);
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ code: 'P0171', status: 'gone', timesSeen: 2, lastSeen: 200 });
  });

  test('orders recurring first, then new, then gone', () => {
    const t = codeTimeline([scan(300, 'P0500', 'P0420'), scan(200, 'P0171'), scan(100, 'P0420')]);
    expect(t.map((x) => x.code)).toEqual(['P0420', 'P0500', 'P0171']);
  });

  test('does not change the input', () => {
    const copy = history.map((s) => s.timestamp);
    codeTimeline(history);
    expect(history.map((s) => s.timestamp)).toEqual(copy);
  });
});

describe('notes', () => {
  const tracks = codeTimeline(history);
  test('recurring code says it is back and how often', () => {
    const note = codeNote(tracks.find((t) => t.code === 'P0420')!);
    expect(note).toContain('Back again');
    expect(note).toContain('2 scans');
  });
  test('gone code says when it was last seen', () => {
    expect(codeNote(tracks.find((t) => t.code === 'P0171')!)).toContain('Gone · last seen');
  });
  test('only repeats get a note on the results page', () => {
    expect(recurringNote(tracks, 'P0420')).not.toBeNull();
    expect(recurringNote(tracks, 'P0171')).toBeNull();
    expect(recurringNote(tracks, 'P9999')).toBeNull();
    expect(recurringNote(codeTimeline([scan(200, 'P0500'), scan(100)]), 'P0500')).toBeNull();
  });
});
