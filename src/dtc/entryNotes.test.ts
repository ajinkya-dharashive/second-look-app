import type { DtcEntry } from './dtcDatabase';
import { entryNotes, starterQuestion } from './entryNotes';

const entry = (over: Partial<DtcEntry> = {}): DtcEntry => ({
  code: 'P2002',
  short_description: 'x',
  explanation: 'y',
  likely_causes: [],
  urgency: 'Moderate',
  category: 'Powertrain',
  source: 'imported',
  estimated: true,
  reviewed: false,
  plain: true,
  ...over,
});

describe('entryNotes', () => {
  test('a guessed, unchecked entry says both', () => {
    const notes = entryNotes(entry());
    expect(notes).toHaveLength(2);
    expect(notes[0]).toContain('best guess');
    expect(notes[1]).toContain('not been double-checked');
  });
  test('a checked entry drops the second note', () => {
    expect(entryNotes(entry({ reviewed: true }))).toHaveLength(1);
  });
  test('technical wording adds a pointer to the simple explanation', () => {
    expect(entryNotes(entry({ reviewed: true, estimated: false, plain: false }))[0]).toContain('Explain in simple words');
  });
  test('hand-written codes and unknown codes need no notes', () => {
    expect(entryNotes(entry({ source: 'curated' }))).toEqual([]);
    expect(entryNotes(entry({ source: 'unknown' }))).toEqual([]);
    expect(entryNotes(entry({ source: undefined }))).toEqual([]);
  });
  test('the notes use everyday words', () => {
    const all = entryNotes(entry({ plain: false })).join(' ');
    expect(all).not.toMatch(/\b(estimated|heuristic|imported|OBDex|CC0|DTC)\b/);
  });
});

describe('starterQuestion', () => {
  test('asks for very simple words when the entry is technical', () => {
    expect(starterQuestion(entry({ plain: false }))).toContain('very simple words');
  });
  test('otherwise a normal simple-terms question', () => {
    expect(starterQuestion(entry())).toBe('Explain P2002 in simple terms. Is it safe to keep driving?');
  });
});
