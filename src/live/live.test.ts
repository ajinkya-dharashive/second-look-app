import { ObdTransport, TransportError } from '../ble/transport';
import { LIVE_PIDS, LivePid } from '../obd/fullCheck';
import { trimSession, withSession, withoutSessions, LiveLogSession, MAX_SAMPLES, MAX_SESSIONS } from '../storage/liveLogStore';
import { CHART_WINDOW_MS, pushPoint, Point } from './liveBuffer';
import { buildLiveCsv, csvCell } from './liveCsv';
import { makeScheduler } from './liveScheduler';
import { LiveSimTransport } from './liveSim';
import { discoverLivePids, streamLive } from './liveStream';
import { gaugeFraction, liveWarning } from './liveWarnings';

const pid = (n: number): LivePid => LIVE_PIDS.find((p) => p.pid === n)!;
const noSleep = () => Promise.resolve();

function carReply(cmd: string): string {
  if (cmd === 'ATZ') return 'ELM327';
  if (cmd.startsWith('AT')) return 'OK';
  if (cmd === '0100') return '41 00 18 18 00 00'; // offers 04, 05, 0C, 0D
  if (cmd === '010C') return '41 0C 1A F8';
  if (cmd === '010D') return '41 0D 3C';
  if (cmd === '0105') return '41 05 5A';
  if (cmd === '0104') return '41 04 66';
  return 'NO DATA';
}

/** A transport that answers like a car. `onSend` can return a TransportError to simulate a miss. */
class FakeTransport implements ObdTransport {
  sent: string[] = [];
  disconnected = 0;
  constructor(private onSend: (cmd: string) => string | Error = carReply) {}
  async connect() {}
  async send(cmd: string): Promise<string> {
    this.sent.push(cmd);
    const r = this.onSend(cmd);
    if (r instanceof Error) throw r;
    return r;
  }
  async disconnect() {
    this.disconnected++;
  }
  onConnectionChange() {
    return () => {};
  }
}

function hooks(sel: LivePid[], stopAfter: number, ctl: AbortController, out: { pid: number; v: number | null }[] = []) {
  return {
    onSupported: () => {},
    onSample: (p: number, v: number | null) => {
      out.push({ pid: p, v });
      if (out.length >= stopAfter) ctl.abort();
    },
    onRate: () => {},
    selection: () => sel,
    running: () => true,
    sleep: noSleep,
  };
}

test('scheduler: fast readings come every round, slow ones share rounds', () => {
  const next = makeScheduler([0x0c, 0x05, 0x0f, 0x0d]);
  const got = Array.from({ length: 12 }, () => next());
  const count = (p: number) => got.filter((x) => x === p).length;
  expect(got.slice(0, 3)).toEqual([0x0c, 0x0d, 0x05]);
  expect(count(0x0c)).toBeGreaterThan(count(0x05));
  expect(count(0x0c)).toBeGreaterThanOrEqual(3);
  expect(count(0x05)).toBeGreaterThanOrEqual(1);
  expect(count(0x0f)).toBeGreaterThanOrEqual(1);
});

test('scheduler: only slow readings still all come up; empty gives null', () => {
  const next = makeScheduler([0x05, 0x0f]);
  const got = new Set(Array.from({ length: 6 }, () => next()));
  expect(got).toEqual(new Set([0x05, 0x0f]));
  expect(makeScheduler([])()).toBeNull();
});

test('streams in round-robin, stops on abort and disconnects', async () => {
  const t = new FakeTransport();
  const ctl = new AbortController();
  const out: { pid: number; v: number | null }[] = [];
  const end = await streamLive(t, hooks([pid(0x0c), pid(0x0d)], 4, ctl, out), ctl.signal);
  expect(end).toBe('stopped');
  expect(out.map((o) => o.pid)).toEqual([0x0c, 0x0d, 0x0c, 0x0d]);
  expect(out[0].v).toBe(1726);
  expect(t.disconnected).toBe(1);
});

test('fast readings are polled more often than slow ones', async () => {
  const t = new FakeTransport();
  const ctl = new AbortController();
  const out: { pid: number; v: number | null }[] = [];
  await streamLive(t, hooks([pid(0x0c), pid(0x05)], 20, ctl, out), ctl.signal);
  const rpm = out.filter((o) => o.pid === 0x0c).length;
  const coolant = out.filter((o) => o.pid === 0x05).length;
  expect(rpm).toBeGreaterThan(coolant);
  expect(coolant).toBeGreaterThan(0);
});

test('stops with "lost" after 3 misses in a row and still disconnects', async () => {
  const t = new FakeTransport((cmd) => (cmd === '010C' ? new TransportError('timeout') : carReply(cmd)));
  const ctl = new AbortController();
  const end = await streamLive(t, hooks([pid(0x0c)], 100, ctl), ctl.signal);
  expect(end).toBe('lost');
  expect(t.sent.filter((c) => c === '010C')).toHaveLength(3);
  expect(t.disconnected).toBe(1);
});

test('one miss is forgiven when it is followed by an answer', async () => {
  let n = 0;
  const t = new FakeTransport((cmd) => (cmd === '010C' && n++ === 0 ? new TransportError('timeout') : carReply(cmd)));
  const ctl = new AbortController();
  const out: { pid: number; v: number | null }[] = [];
  const end = await streamLive(t, hooks([pid(0x0c)], 2, ctl, out), ctl.signal);
  expect(end).toBe('stopped');
  expect(out[0].v).toBeNull();
  expect(out[1].v).toBe(1726);
});

test('paused stream asks nothing; connection failure disconnects and throws', async () => {
  const ctl = new AbortController();
  const t = new FakeTransport();
  let polls = 0;
  const h = { ...hooks([pid(0x0c)], 1, ctl), running: () => ++polls > 3 };
  await streamLive(t, h, ctl.signal);
  expect(polls).toBeGreaterThan(3);
  const bad = new FakeTransport(() => new TransportError('x'));
  await expect(streamLive(bad, hooks([], 1, new AbortController()), new AbortController().signal)).rejects.toMatchObject({ kind: 'init' });
  expect(bad.disconnected).toBe(1);
});

test('finds which readings the car offers', async () => {
  const t = new LiveSimTransport(Date.now, 0);
  await t.connect();
  const list = await discoverLivePids((c) => t.send(c));
  const ids = list.map((p) => p.pid);
  expect(ids).toEqual(expect.arrayContaining([0x0c, 0x0d, 0x05, 0x42, 0x5c]));
  expect(ids).not.toContain(0x3c);
});

test('simulator answers with values that move and decode', async () => {
  let now = 0;
  const t = new LiveSimTransport(() => now, 0);
  await t.connect();
  const rpm = pid(0x0c);
  const { decodeLive } = await import('../obd/fullCheck');
  const a = decodeLive(await t.send('010C'), rpm)!;
  now = 3000;
  const b = decodeLive(await t.send('010C'), rpm)!;
  expect(a).toBeGreaterThan(700);
  expect(b).not.toBe(a);
  expect(await t.send('01FF')).toBe('NO DATA');
});

test('chart buffer never holds more than 60 seconds', () => {
  let pts: Point[] = [];
  for (let t = 0; t <= 300_000; t += 100) pts = pushPoint(pts, { t, v: t });
  expect(pts[pts.length - 1].t - pts[0].t).toBeLessThanOrEqual(CHART_WINDOW_MS);
  expect(pts.length).toBeLessThanOrEqual(CHART_WINDOW_MS / 100 + 1);
  const before = pts;
  pushPoint(pts, { t: 400_000, v: 1 });
  expect(pts).toBe(before);
  expect(pts[0].t).toBeGreaterThan(0);
});

test('csv quotes commas and quotes, shows units, handles no samples', () => {
  expect(csvCell('a,b')).toBe('"a,b"');
  expect(csvCell('say "hi"')).toBe('"say ""hi"""');
  expect(csvCell('plain')).toBe('plain');
  const cols = [{ label: 'Speed, driving', unit: 'km/h' }, { label: 'Count', unit: '' }];
  expect(buildLiveCsv(cols, [])).toBe('Time (s),"Speed, driving (km/h)",Count\r\n');
  const csv = buildLiveCsv(cols, [{ t: 1500, values: [60, null] }]);
  expect(csv).toBe('Time (s),"Speed, driving (km/h)",Count\r\n1.50,60,\r\n');
});

test('recording cap: long sessions are trimmed to the newest, store keeps 5', () => {
  const samples = Array.from({ length: MAX_SAMPLES + 500 }, (_, i) => ({ t: i, values: [i] }));
  const s: LiveLogSession = { startedAt: 1, columns: [{ pid: 12, label: 'RPM', unit: 'rpm' }], samples };
  const t = trimSession(s);
  expect(t.samples).toHaveLength(MAX_SAMPLES);
  expect(t.samples[t.samples.length - 1].t).toBe(MAX_SAMPLES + 499);
  let list: LiveLogSession[] = [];
  for (let i = 1; i <= 8; i++) list = withSession(list, { ...s, startedAt: i });
  expect(list).toHaveLength(MAX_SESSIONS);
  expect(list[0].startedAt).toBe(8);
  expect(list[0].samples).toHaveLength(MAX_SAMPLES);
  expect(withSession(list, { ...s, startedAt: 8 })).toHaveLength(MAX_SESSIONS);
});

test('withoutSessions drops only the named recordings', () => {
  const base: LiveLogSession = { startedAt: 1, columns: [], samples: [] };
  const list = [1, 2, 3].map((n) => ({ ...base, startedAt: n }));
  expect(withoutSessions(list, [2]).map((x) => x.startedAt)).toEqual([1, 3]);
  expect(withoutSessions(list, [1, 3, 9]).map((x) => x.startedAt)).toEqual([2]);
  expect(withoutSessions(list, [])).toHaveLength(3);
});

test('warnings use plain words and gauges clamp', () => {
  expect(liveWarning(0x05, 115)).toMatch(/very hot/);
  expect(liveWarning(0x05, 90)).toBeNull();
  expect(liveWarning(0x0c, null)).toBeNull();
  expect(gaugeFraction(0x0c, 3500)).toBeCloseTo(0.5);
  expect(gaugeFraction(0x0c, 99999)).toBe(1);
  expect(gaugeFraction(0x10, 5)).toBeNull();
});
