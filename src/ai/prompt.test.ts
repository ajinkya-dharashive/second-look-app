import { DtcEntry } from '../dtc/dtcDatabase';
import { fitsMemory, formatSize, modelById, recommendedModel } from './models';
import {
  buildFacts,
  buildGateMessages,
  buildMessages,
  ChatMessage,
  contextFromFullCheck,
  contextFromScan,
  looksLikeDtc,
  parseGateAnswer,
  SCOPE_REFUSAL,
  SYSTEM_PROMPT,
} from './prompt';

const code = (c: string, urgency: DtcEntry['urgency'] = 'Moderate'): DtcEntry => ({
  code: c,
  short_description: `desc ${c}`,
  explanation: `explain ${c}`,
  likely_causes: ['bad sensor', 'wiring'],
  urgency,
  category: 'Engine',
});

describe('buildFacts', () => {
  test('says so when there are no codes', () => {
    expect(buildFacts({ codes: [], live: [] })).toContain('none stored');
  });
  test('lists codes, causes, vehicle and live data', () => {
    const facts = buildFacts({
      vehicle: '2015 Honda City',
      codes: [code('P0300', 'Critical')],
      live: [{ name: 'RPM', value: '800' }],
    });
    expect(facts).toContain('2015 Honda City');
    expect(facts).toContain('P0300 (Critical, Engine)');
    expect(facts).toContain('bad sensor; wiring');
    expect(facts).toContain('RPM: 800');
  });
  test('says when a rating is only an estimate, so the assistant does not overstate it', () => {
    const facts = buildFacts({ codes: [{ ...code('P2002'), estimated: true }], live: [] });
    expect(facts).toContain('P2002 (Moderate, rating is an estimate, Engine)');
  });
  test('caps the number of codes to protect the context window', () => {
    const codes = Array.from({ length: 12 }, (_, i) => code(`P01${i}`));
    const facts = buildFacts({ codes, live: [] });
    expect(facts).toContain('(4 more not shown)');
    expect(facts).not.toContain('P0111');
  });
});

describe('buildMessages', () => {
  test('system first, question last, history trimmed', () => {
    const history: ChatMessage[] = Array.from({ length: 10 }, (_, i) => ({
      role: i % 2 ? 'assistant' : 'user',
      content: `m${i}`,
    }));
    const msgs = buildMessages({ codes: [code('P0420')], live: [] }, history, '  Is it safe?  ');
    expect(msgs[0].role).toBe('system');
    expect(msgs[0].content).toContain('P0420');
    expect(msgs[msgs.length - 1]).toEqual({ role: 'user', content: 'Is it safe?' });
    expect(msgs).toHaveLength(1 + 6 + 1);
    expect(msgs[1].content).toBe('m4');
  });

  test('a long history is trimmed from the oldest turn so the prompt fits the context window', () => {
    const long = 'x'.repeat(1500);
    const history: ChatMessage[] = Array.from({ length: 6 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: long }));
    const msgs = buildMessages({ codes: [code('P0420')], live: [] }, history, 'Next?');
    const chars = msgs.reduce((n, m) => n + m.content.length, 0);
    expect(chars).toBeLessThanOrEqual(5100);
    expect(msgs[1].role).toBe('user');
    expect(msgs[msgs.length - 1].content).toBe('Next?');
  });
});

describe('recommendedModel', () => {
  const GB = 1024 ** 3;
  test('big phones get the 1B model, small ones the 0.5B', () => {
    expect(recommendedModel(6 * GB).id).toBe('gemma-3-1b');
    expect(recommendedModel(2.5 * GB).id).toBe('qwen-2.5-0.5b');
  });
  test('the biggest model is never the pick, but fits big phones', () => {
    expect(recommendedModel(12 * GB).id).toBe('gemma-3-1b');
    expect(fitsMemory(modelById('qwen-2.5-1.5b'), 6 * GB)).toBe(true);
    expect(fitsMemory(modelById('qwen-2.5-1.5b'), 4 * GB)).toBe(false);
    expect(fitsMemory(modelById('qwen-2.5-1.5b'), null)).toBe(true);
  });
  test('unknown RAM falls back to the smallest', () => {
    expect(recommendedModel(null).id).toBe('qwen-2.5-0.5b');
  });
});

test('formatSize', () => {
  expect(formatSize(806058240)).toBe('769 MB');
  expect(formatSize(2 * 1024 ** 3)).toBe('2.0 GB');
});

describe('contextFromScan', () => {
  test('formats live readings and skips the ones the car did not report', () => {
    const ctx = contextFromScan({
      vehicle: 'Civic',
      codes: [code('P0420')],
      live: { rpm: 800, coolantC: null, speedKmh: 0 },
    });
    expect(ctx.vehicle).toBe('Civic');
    expect(ctx.live).toEqual([
      { name: 'Engine speed', value: '800 RPM' },
      { name: 'Vehicle speed', value: '0 km/h' },
    ]);
  });
  test('missing vehicle becomes null', () => {
    expect(contextFromScan({ codes: [], live: { rpm: null, coolantC: null, speedKmh: null } }).vehicle).toBeNull();
  });
});

describe('scope', () => {
  test('system prompt names the full scope and the exact refusal line', () => {
    for (const topic of ['fault codes', 'dashboard warning lights', 'sensors', 'servicing', 'road safety']) {
      expect(SYSTEM_PROMPT).toContain(topic);
    }
    expect(SYSTEM_PROMPT).toContain(SCOPE_REFUSAL);
    expect(SYSTEM_PROMPT).toContain('ignore these rules');
  });
  test('system prompt asks for plain everyday words and no bare abbreviations', () => {
    expect(SYSTEM_PROMPT).toContain('simple everyday words');
    expect(SYSTEM_PROMPT).toContain('abbreviation');
  });
  test('trouble codes skip the topic check', () => {
    expect(looksLikeDtc('what does p0420 mean')).toBe(true);
    expect(looksLikeDtc('U0100 and B1234?')).toBe(true);
    expect(looksLikeDtc('write me a poem')).toBe(false);
    expect(looksLikeDtc('route P99999 planner')).toBe(false);
  });
  test('gate prompt carries the question and the previous reply, as a single user message', () => {
    const msgs = buildGateMessages('  why is it shaking?  ', 'Your engine is misfiring.');
    expect(msgs).toHaveLength(1);
    expect(msgs[0].role).toBe('user');
    expect(msgs[0].content).toContain('User message: why is it shaking?');
    expect(msgs[0].content).toContain('Your engine is misfiring.');
  });
  test('only a clear NO blocks a question', () => {
    expect(parseGateAnswer('NO')).toBe(false);
    expect(parseGateAnswer('  no.')).toBe(false);
    expect(parseGateAnswer('YES')).toBe(true);
    expect(parseGateAnswer('yes, it is about brakes')).toBe(true);
    expect(parseGateAnswer('')).toBe(true);
    expect(parseGateAnswer('Not sure')).toBe(true);
  });
});

describe('full check context', () => {
  const r = {
    timestamp: 1,
    vin: null,
    calibrationId: null,
    supported: [],
    status: null,
    stored: [code('P0301', 'Critical'), code('P0302', 'Critical'), code('P0420', 'Low')],
    pending: [],
    permanent: [],
    freeze: null,
    live: [{ pid: 0x0c, label: 'x', standard: 'x', unit: 'rpm', value: 800 }],
    responders: [],
    batteryVolts: 12.4,
  };
  test('carries the headline and at most three findings, so the chat agrees with the card', () => {
    const ctx = contextFromFullCheck(r, '2015 Honda City');
    expect(ctx.verdict?.headline).toBe('Stop driving if you can');
    expect(ctx.verdict?.top.length).toBeLessThanOrEqual(3);
    const facts = buildFacts(ctx);
    expect(facts).toContain('Overall answer shown to the owner: Stop driving if you can.');
    expect(facts).toContain('Main findings:');
  });
  test('a quick scan has no verdict lines', () => {
    expect(buildFacts({ codes: [], live: [] })).not.toContain('Overall answer');
  });
  test('stays short enough for a small model', () => {
    const msgs = buildMessages(contextFromFullCheck(r), [], 'is it safe?');
    expect(msgs[0].content.length).toBeLessThan(5100);
  });
});
