import { clearConfirmText, deleteConfirmText, deleteConfirmTitle } from './clearText';

test('clearing every code does not mention others', () => {
  const t = clearConfirmText(['P0171', 'P0300'], 2);
  expect(t).toContain('2 codes: P0171, P0300');
  expect(t).not.toContain('other');
  expect(t).toContain('PUC');
});

test('a partial choice says the car clears everything', () => {
  expect(clearConfirmText(['P0171'], 3)).toContain('You chose P0171.');
  expect(clearConfirmText(['P0171'], 3)).toContain('the other 2 codes will be cleared too');
  expect(clearConfirmText(['P0171', 'P0300'], 3)).toContain('the other 1 code will be cleared too');
});

test('delete wording is singular and plural', () => {
  expect(deleteConfirmTitle(1, 'scan')).toBe('Delete this scan?');
  expect(deleteConfirmTitle(3)).toBe('Delete 3 entries?');
  expect(deleteConfirmText(1)).toContain('removes it from this phone only');
  expect(deleteConfirmText(3)).toContain('3 entries');
});
