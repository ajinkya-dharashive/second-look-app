import { MODELS } from './models';

test('every download link is pinned to a commit, never a moving branch', () => {
  for (const m of MODELS) {
    expect(m.url).toMatch(/\/resolve\/[0-9a-f]{40}\//);
    expect(m.url).not.toContain('/resolve/main/');
    expect(m.url.endsWith(m.fileName)).toBe(true);
  }
});
