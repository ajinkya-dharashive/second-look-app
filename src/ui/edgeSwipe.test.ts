import { completesBackSwipe, edgeSwipeTracker, startsBackSwipe } from './edgeSwipe';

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

describe('edgeSwipeTracker', () => {
  test('a quick swipe from the edge is recognised even though the first move event is already far in', () => {
    const t = edgeSwipeTracker();
    t.begin(4, 400);
    expect(t.starts(52, 404)).toBe(true); // the first move event arrives 48 points in
    expect(t.completes(160, 410)).toBe(true);
  });
  test('a swipe that begins in the middle of the screen is never taken', () => {
    const t = edgeSwipeTracker();
    t.begin(180, 400);
    expect(t.starts(260, 400)).toBe(false);
    expect(t.completes(340, 400)).toBe(false);
  });
  test('a short flick from the edge does not go back', () => {
    const t = edgeSwipeTracker();
    t.begin(4, 400);
    expect(t.starts(30, 400)).toBe(true);
    expect(t.completes(50, 400)).toBe(false);
  });
  test('each new touch starts again', () => {
    const t = edgeSwipeTracker();
    t.begin(4, 400);
    t.begin(200, 400);
    expect(t.starts(260, 400)).toBe(false);
  });
});
