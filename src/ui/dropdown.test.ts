import { dropdownSummary, nextValue } from './dropdownLogic';

const opts = [
  { id: 'a', label: 'Alpha' },
  { id: 'b', label: 'Beta' },
  { id: 'c', label: 'Gamma' },
];

test('summary shows the all label, one name, or a count', () => {
  expect(dropdownSummary(opts, [], 'Everything')).toBe('Everything');
  expect(dropdownSummary(opts, ['b'], 'Everything')).toBe('Beta');
  expect(dropdownSummary(opts, ['a', 'c'], 'Everything')).toBe('2 selected');
  expect(dropdownSummary(opts, ['zzz'], 'Everything')).toBe('Everything');
});

test('multi mode toggles an id and keeps the option order', () => {
  expect(nextValue(opts, ['c'], 'a', false)).toEqual(['a', 'c']);
  expect(nextValue(opts, ['a', 'c'], 'a', false)).toEqual(['c']);
});

test('single mode swaps the choice and clears on a second tap', () => {
  expect(nextValue(opts, ['a'], 'b', true)).toEqual(['b']);
  expect(nextValue(opts, ['b'], 'b', true)).toEqual([]);
});
