/** Pure functions turning raw ELM327 text into codes and PID values. */

const TYPE_LETTERS = ['P', 'C', 'B', 'U'] as const;

/**
 * Decodes a Mode 03 reply into DTC strings. Empty array means no codes.
 *
 * Handles spaces on/off, multi-frame replies (`0:` / `1:` line prefixes),
 * a leading count byte (CAN) or not, `NO DATA`, and `0000` padding.
 */
export function parseDtcs(raw: string): string[] {
  const text = raw.toUpperCase();
  if (text.includes('NO DATA') || text.includes('UNABLE') || text.includes('ERROR')) {
    return [];
  }

  let hex = '';
  for (const line of text.split(/[\r\n]+/)) {
    let l = line.trim();
    if (l === '' || l === '>' || l.startsWith('SEARCHING')) continue;
    // Multi-frame prefix like "0:" / "1:"; a bare 3-digit length line is dropped.
    const prefix = /^[0-9A-F]:/.exec(l);
    if (prefix) {
      l = l.slice(prefix[0].length);
    } else if (/^[0-9A-F]{3}$/.test(l)) {
      continue;
    }
    hex += l.replace(/[^0-9A-F]/g, '');
  }

  const start = hex.indexOf('43');
  if (start < 0) return [];
  hex = hex.slice(start + 2);

  // CAN replies carry a count byte after 43; legacy protocols do not.
  // With a count byte, the rest is a multiple of 4 hex chars plus 2.
  if (hex.length % 4 === 2) hex = hex.slice(2);

  const codes: string[] = [];
  for (let i = 0; i + 4 <= hex.length; i += 4) {
    const pair = hex.slice(i, i + 4);
    if (pair === '0000') continue;
    const value = parseInt(pair, 16);
    const type = TYPE_LETTERS[(value >> 14) & 0x3];
    const digit2 = (value >> 12) & 0x3;
    const rest = (value & 0xfff).toString(16).toUpperCase().padStart(3, '0');
    codes.push(`${type}${digit2}${rest}`);
  }
  return codes;
}

function dataBytes(raw: string, modePid: string): number[] | null {
  const hex = raw.toUpperCase().replace(/[^0-9A-F]/g, '');
  const i = hex.indexOf(modePid);
  if (i < 0) return null;
  const data = hex.slice(i + modePid.length);
  const bytes: number[] = [];
  for (let k = 0; k + 2 <= data.length; k += 2) bytes.push(parseInt(data.slice(k, k + 2), 16));
  return bytes;
}

export function parseRpm(raw: string): number | null {
  const b = dataBytes(raw, '410C');
  if (!b || b.length < 2) return null;
  return Math.floor((b[0] * 256 + b[1]) / 4);
}

export function parseCoolantTemp(raw: string): number | null {
  const b = dataBytes(raw, '4105');
  if (!b || b.length < 1) return null;
  return b[0] - 40;
}

export function parseSpeed(raw: string): number | null {
  const b = dataBytes(raw, '410D');
  if (!b || b.length < 1) return null;
  return b[0];
}
