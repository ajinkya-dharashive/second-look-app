import { completesBackSwipe, startsBackSwipe } from './edgeSwipe';

describe('startsBackSwipe', () => {
  test('a rightward drag from the left edge starts it', () => expect(startsBackSwipe(5, 20, 3)).toBe(true));
  test('a drag that starts away from the edge does not', () => expect(startsBackSwipe(120, 40, 0)).toBe(false));
  test('a tiny move or a mostly vertical drag does not', () => {
    expect(startsBackSwipe(5, 6, 0)).toBe(false);
    expect(startsBackSwipe(5, 20, 40)).toBe(false);
  });
  test('a leftward drag does not', () => expect(startsBackSwipe(5, -30, 0)).toBe(false));
});

describe('completesBackSwipe', () => {
  test('a long, fairly straight swipe from the edge goes back', () => expect(completesBackSwipe(8, 90, 20)).toBe(true));
  test('a short swipe does not', () => expect(completesBackSwipe(8, 40, 0)).toBe(false));
  test('a diagonal swipe does not', () => expect(completesBackSwipe(8, 90, 70)).toBe(false));
  test('a swipe from the middle of the screen does not', () => expect(completesBackSwipe(150, 120, 0)).toBe(false));
});
