import { allSelected, deselectAll, emptySelection, pruneSelection, selectAll, toggle, toggleAll } from './selection';

test('toggle ticks and unticks without changing the original', () => {
  const a = toggle(emptySelection, 'x');
  expect([...a]).toEqual(['x']);
  expect([...emptySelection]).toEqual([]);
  expect([...toggle(a, 'x')]).toEqual([]);
});

test('selectAll and deselectAll', () => {
  expect([...selectAll(['a', 'b'])].sort()).toEqual(['a', 'b']);
  expect([...deselectAll()]).toEqual([]);
});

test('allSelected is false for an empty list and true only when every id is ticked', () => {
  expect(allSelected([], emptySelection)).toBe(false);
  expect(allSelected(['a', 'b'], new Set(['a']))).toBe(false);
  expect(allSelected(['a', 'b'], new Set(['a', 'b', 'c']))).toBe(true);
});

test('toggleAll selects everything first, then clears', () => {
  const ids = ['a', 'b'];
  const first = toggleAll(ids, new Set(['a']));
  expect([...first].sort()).toEqual(['a', 'b']);
  expect([...toggleAll(ids, first)]).toEqual([]);
  expect([...toggleAll([], emptySelection)]).toEqual([]);
});

test('pruneSelection drops ids that are no longer in the list', () => {
  expect([...pruneSelection(['a'], new Set(['a', 'gone']))]).toEqual(['a']);
});
