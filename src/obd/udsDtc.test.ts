import { describeStatus, describeStatusStandard, isActiveFault, isRealFault, parseUdsDid, parseUdsDtcs, parseUnitReply, readDtcs } from './udsDtc';

describe('parseUdsDtcs', () => {
  test('reads one fault with its status', () => {
    const r = parseUdsDtcs('7B8 07 59 02 FF D0 08 00 AF');
    expect(r).toEqual({ kind: 'faults', dtcs: [{ raw: 'D00800', sae: 'U1008', failureType: '00', status: 0xaf }] });
  });
  test('reads several faults in one reply, with frame numbers and a length line', () => {
    const r = parseUdsDtcs('7B8 0B\r0: 59 02 FF 01 71 00 08\r1: 03 00 00 2F 00 00 00');
    expect(r.kind).toBe('faults');
    if (r.kind === 'faults') {
      expect(r.dtcs.map((d) => d.sae)).toEqual(['P0171', 'P0300']);
      expect(r.dtcs.map((d) => d.status)).toEqual([0x08, 0x2f]);
    }
  });
  test('a long reply with headers on keeps the address and frame numbers out of the codes', () => {
    // The real shape from a car: every frame starts with its address, then 1x (first) or 2x (next) frame numbers, padded with AA.
    const r = parseUdsDtcs('7E8 10 0B 59 02 FF 01 71 00\r7E8 21 08 03 00 00 2F AA AA');
    expect(r.kind).toBe('faults');
    if (r.kind === 'faults') {
      expect(r.dtcs.map((d) => d.raw)).toEqual(['017100', '030000']);
      expect(r.dtcs.map((d) => d.status)).toEqual([0x08, 0x2f]);
    }
  });
  test('many frames with headers on, wrapping the frame counter', () => {
    const faults: string[] = [];
    for (let i = 1; i <= 20; i++) faults.push(`01 ${i.toString(16).padStart(2, '0').toUpperCase()} 00 08`);
    const bytes = ['59', '02', 'FF', ...faults.join(' ').split(' ')];
    const total = bytes.length;
    const lines = [`7E8 10 ${total.toString(16).padStart(2, '0').toUpperCase()} ${bytes.slice(0, 5).join(' ')}`];
    let n = 1;
    for (let i = 5; i < bytes.length; i += 7) {
      const chunk = bytes.slice(i, i + 7);
      while (chunk.length < 7) chunk.push('AA');
      lines.push(`7E8 2${(n++ % 16).toString(16).toUpperCase()} ${chunk.join(' ')}`);
    }
    const r = parseUdsDtcs(lines.join('\r'));
    expect(r.kind === 'faults' && r.dtcs.length).toBe(20);
    expect(r.kind === 'faults' && r.dtcs.every((d) => d.raw.startsWith('01') && d.status === 8)).toBe(true);
  });
  test('a unit with no faults gives an empty list', () => expect(parseUdsDtcs('7E8 03 59 02 FF')).toEqual({ kind: 'faults', dtcs: [] }));
  test('a refusal reports the reason', () => {
    expect(parseUdsDtcs('77D 03 7F 19 11')).toEqual({ kind: 'refused', code: 0x11 });
  });
  test('no answer', () => {
    expect(parseUdsDtcs('NO DATA')).toEqual({ kind: 'none' });
    expect(parseUdsDtcs('')).toEqual({ kind: 'none' });
  });
});

describe('real replies from the Skoda', () => {
  test('entries that only say "test not completed" are not faults', () => {
    // 59 02 FF, then 00 1B E8 2C (a real fault: pending, confirmed, failed since clear), 00 1F FB 50 and 00 4B 14 40 (not completed only)
    const r = parseUdsDtcs('7E8 10 0B 59 02 FF 00 1B E8\r7E8 21 2C 00 1F FB 50 AA\r');
    expect(r.kind).toBe('faults');
    expect(readDtcs(r).map((d) => d.raw)).toEqual(['001BE8']);
  });
  test('a first frame that promises more than arrived is a cut-short list, not an empty one', () => {
    const r = parseUdsDtcs('774 10 5F 59 02 19 10 7A 16');
    expect(r.kind).toBe('partial');
  });
  test('BUFFER FULL means the adapter dropped the end of the list', () => {
    const r = parseUdsDtcs('7E8 10 0B 59 02 FF 00 1B E8\r7E8 21 2C 00 1F FB 50 AA\rBUFFER FULL');
    expect(r.kind).toBe('partial');
    expect(readDtcs(r).map((d) => d.raw)).toEqual(['001BE8']);
  });
  test('"response pending" is not a refusal: the real answer follows it', () => {
    const r = parseUdsDtcs('77D 03 7F 19 78\r77D 10 0B 59 02 99 00 1B E8\r77D 21 2C 00 1F FB 50 AA');
    expect(r.kind).toBe('faults');
    expect(readDtcs(r).map((d) => d.raw)).toEqual(['001BE8']);
  });
  test('a real refusal is still a refusal', () => expect(parseUdsDtcs('7F9 03 7F 19 11')).toEqual({ kind: 'refused', code: 0x11 }));
  test('which status bytes count as faults', () => {
    for (const s of [0x01, 0x02, 0x04, 0x08, 0x20, 0x80, 0x2c, 0xaf]) expect(isRealFault(s)).toBe(true);
    for (const s of [0x00, 0x10, 0x40, 0x50]) expect(isRealFault(s)).toBe(false);
  });
});

describe('status bits', () => {
  test('names only the bits that are set', () => {
    expect(describeStatus(0x00)).toEqual([]);
    expect(describeStatus(0x09)).toEqual(['happening now', 'confirmed']);
    expect(describeStatus(0xaf)).toEqual(['happening now', 'happened on this drive', 'noticed, not yet confirmed', 'confirmed', 'happened since last erased', 'asked for a warning light']);
  });
  test('active means failing now, failed this drive, or pending; confirmed alone is an older record', () => {
    expect(isActiveFault(0x01)).toBe(true);
    expect(isActiveFault(0x02)).toBe(true);
    expect(isActiveFault(0x2c)).toBe(true); // pending + confirmed + failed since cleared (an engine fault seen live)
    expect(isActiveFault(0x08)).toBe(false);
    expect(isActiveFault(0x28)).toBe(false);
    expect(isActiveFault(0x20)).toBe(false);
  });
});

test('the same bits in the standard names', () => {
  expect(describeStatusStandard(0x00)).toEqual([]);
  expect(describeStatusStandard(0x09)).toEqual(['Test failed', 'Confirmed DTC']);
  expect(describeStatusStandard(0xaf)).toHaveLength(6);
  expect(describeStatusStandard(0x80)).toEqual(['Warning indicator requested']);
});

describe('parseUnitReply', () => {
  test('a normal answer', () => expect(parseUnitReply('7E8 02 7E 00')).toEqual({ responseId: '7E8', positive: true }));
  test('a "not supported" answer still means a unit is there', () => expect(parseUnitReply('77D 03 7F 3E 11')).toEqual({ responseId: '77D', positive: false }));
  test('nobody answered', () => {
    expect(parseUnitReply('NO DATA')).toBeNull();
    expect(parseUnitReply('')).toBeNull();
  });
  test('takes the first line when several units answer', () => expect(parseUnitReply('7E8 02 7E 00\r7E9 02 7E 00')?.responseId).toBe('7E8'));
});

describe('parseUdsDid', () => {
  const bytes = (s: string) => [...s].map((c) => c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')).join(' ');

  test('reads a name from a multi-frame reply with headers on', () => {
    // 62 F1 97 + "ECM-EngineControl" (17 characters) = 20 bytes
    const raw = `7E8 10 14 62 F1 97 ${bytes('ECM')}\r7E8 21 ${bytes('-Engine')}\r7E8 22 ${bytes('Control')}`;
    expect(parseUdsDid(raw, 'F197')).toBe('ECM-EngineControl');
  });

  test('reads a short reply', () => {
    // 62 F1 87 + "5Q0907" = 9 bytes, so it needs a first frame and one more.
    expect(parseUdsDid(`77A 10 09 62 F1 87 ${bytes('5Q0')}\r77A 21 ${bytes('907')} AA AA AA`, 'F187')).toBe('5Q0907');
  });

  test('a refusal, silence or a reply for another identifier is null', () => {
    expect(parseUdsDid('77A 03 7F 22 31', 'F197')).toBeNull();
    expect(parseUdsDid('NO DATA', 'F197')).toBeNull();
    expect(parseUdsDid(`7E8 06 62 F1 87 ${bytes('AB')}`, 'F197')).toBeNull();
  });
});
