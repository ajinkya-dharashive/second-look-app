import { ObdTransport, TransportError } from './transport';

/** Canned vehicle behaviours the simulator can replay. */
export type SimScenario =
  | 'twoCodes' // P0171, P0300
  | 'multiFrame' // six codes in an ISO-TP style multi-frame reply
  | 'noCodes' // healthy car: Mode 03 answers `43 00`
  | 'noData' // ELM327 answers NO DATA to Mode 03
  | 'dropsMidScan' // link drops on Mode 03
  | 'initFails'; // init never returns OK

// Each battery check opens a new simulated link, so the three readings of a check (engine off, idling, revved) step through these.
const SIM_VOLTAGES = [12.5, 14.2, 14.4];
let voltageReads = 0;

// What the simulated car offers for the Full check, as PID numbers, and the replies it gives.
const OFFERED = [0x04, 0x05, 0x06, 0x07, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f, 0x10, 0x11, 0x14, 0x15, 0x1f, 0x20, 0x21, 0x2f, 0x30, 0x31, 0x33, 0x3c, 0x3e, 0x40, 0x42, 0x46, 0x5c];
const LIVE_REPLIES: Record<string, string> = {
  '0104': '41 04 66', // 40 % load
  '0106': '41 06 8C',
  '0107': '41 07 7C',
  '010A': '41 0A 2A', // 126 kPa
  '010B': '41 0B 23', // 35 kPa
  '010E': '41 0E 90',
  '010F': '41 0F 46', // 30 C
  '0110': '41 10 03 E8', // 10 g/s
  '0111': '41 11 40', // 25 %
  '0114': '41 14 5A', // 0.45 V
  '0115': '41 15 5A',
  '011F': '41 1F 00 78', // 2 minutes
  '0121': '41 21 00 00',
  '012F': '41 2F 80', // 50 %
  '0130': '41 30 0C',
  '0131': '41 31 0A 28', // 2,600 km
  '0133': '41 33 63',
  '013C': '41 3C 0B B8',
  '013E': '41 3E 0B 54',
  '0142': '41 42 38 A4', // 14.5 V
  '0146': '41 46 46', // 30 C
  '015C': '41 5C 82', // 90 C
};

/** The four bytes of a "supported readings" reply for the range that starts after `base`. */
function supportedReply(base: number): string {
  const bytes = [0, 0, 0, 0];
  for (const pid of OFFERED) {
    const i = pid - base - 1;
    if (i >= 0 && i < 32) bytes[Math.floor(i / 8)] |= 0x80 >> (i % 8);
  }
  return `41 ${base.toString(16).padStart(2, '0').toUpperCase()} ${bytes.map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ')}`;
}

// Other control units on the simulated car: the address they are asked on, the address they answer from, and what they report.
// An empty string is "no faults"; "refuse" is a unit that does not handle the request.
const MODULES: Record<string, { response: string; faults: string }> = {
  '7E0': { response: '7E8', faults: '' },
  '7B0': { response: '7B8', faults: 'D0 08 00 AF' },
  '713': { response: '77D', faults: 'refuse' },
};

const hexBytes = (bytes: number[]) => bytes.map((b) => b.toString(16).padStart(2, '0').toUpperCase());

/** A reply the way an ELM327 prints a multi-frame CAN message: a length line, then 7-byte frames numbered 0:, 1: ... */
function multiFrame(bytes: number[]): string {
  const h = hexBytes(bytes);
  const lines = [`${bytes.length.toString(16).padStart(3, '0').toUpperCase()}`, `0: ${h.slice(0, 6).join(' ')}`];
  for (let i = 6, n = 1; i < h.length; i += 7, n++) lines.push(`${n.toString(16).toUpperCase()}: ${h.slice(i, i + 7).join(' ')}`);
  return lines.join('\r');
}

/** One Mode 06 test record: test id, unit and scaling id, value, minimum, maximum. */
const record = (tid: number, uasid: number, value: number, min: number, max: number) => [tid, uasid, value >> 8, value & 255, min >> 8, min & 255, max >> 8, max & 255];

/** The bytes of a "supported monitors" reply for the block after `base`. */
function supportedMids(base: number, mids: number[]): number[] {
  const b = [0, 0, 0, 0];
  for (const m of mids) {
    const i = m - base - 1;
    if (i >= 0 && i < 32) b[i >> 3] |= 0x80 >> (i % 8);
  }
  return [0x46, base, ...b];
}

// Monitors the simulated car answers. Blocks 00, 20, 40, 60 and 80 each point to the next, as a real car does.
const SIM_MIDS = [0x01, 0x02, 0x21, 0x39, 0xa1, 0xa2];
const SIM_MID_BLOCKS = [0x00, 0x20, 0x40, 0x60, 0x80, 0xa0];

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export class SimulatedTransport implements ObdTransport {
  private connected = false;
  private cleared = false;
  private headers = false;
  private askAddress = '7DF';
  private listeners = new Set<(connected: boolean) => void>();

  constructor(
    private readonly scenario: SimScenario,
    private readonly latencyMs = 250,
  ) {}

  onConnectionChange(listener: (connected: boolean) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(connected: boolean) {
    this.listeners.forEach((l) => l(connected));
  }

  async connect(): Promise<void> {
    await sleep(this.latencyMs * 2);
    this.connected = true;
    this.emit(true);
  }

  async send(command: string): Promise<string> {
    if (!this.connected) throw new TransportError('not connected');
    await sleep(this.latencyMs);

    const cmd = command.trim().toUpperCase().replace(/ /g, '');

    if (this.scenario === 'dropsMidScan' && cmd === '03') {
      this.connected = false;
      this.emit(false);
      throw new TransportError('connection lost');
    }

    if (cmd === 'ATRV' && this.scenario !== 'initFails') return `${SIM_VOLTAGES[voltageReads++ % SIM_VOLTAGES.length].toFixed(1)}V`;

    if (cmd.startsWith('ATSH')) {
      this.askAddress = cmd.slice(4);
      return 'OK';
    }
    if (cmd === 'ATDPN') return 'A6';
    if (cmd === 'ATDP') return 'AUTO, ISO 15765-4 (CAN 11/500)';

    if (cmd === 'ATH1' || cmd === 'ATH0') {
      this.headers = cmd === 'ATH1';
      return 'OK';
    }

    if (cmd.startsWith('AT')) {
      if (this.scenario === 'initFails') return '?';
      return cmd === 'ATZ' ? 'ELM327 v1.5' : 'OK';
    }

    const unit = MODULES[this.askAddress];
    if ((cmd === '3E00' || cmd === '1902AF') && this.askAddress !== '7DF') {
      // Only the engine unit exists on a car with no faults; the others belong to the cars that have them.
      if (!unit || (!this.hasCodes() && this.askAddress !== '7E0')) return 'NO DATA';
      const head = this.headers ? `${unit.response} ` : '';
      if (cmd === '3E00') return `${head}02 7E 00`;
      if (unit.faults === 'refuse') return `${head}03 7F 19 11`;
      return unit.faults === '' ? `${head}03 59 02 FF` : `${head}07 59 02 FF ${unit.faults}`;
    }

    switch (cmd) {
      case '03':
        return this.mode03();
      case '04':
        this.cleared = true;
        return '44';
      case '07':
        return this.mode07();
      case '0202': // the code that caused the freeze frame
        return this.hasCodes() ? '42 02 00 01 71' : 'NO DATA';
      case '020C00':
        return this.hasCodes() ? '42 0C 00 21 80' : 'NO DATA';
      case '020500':
        return this.hasCodes() ? '42 05 00 80' : 'NO DATA';
      case '020D00':
        return this.hasCodes() ? '42 0D 00 36' : 'NO DATA';
      case '020400': // 40 % load
        return this.hasCodes() ? '42 04 00 66' : 'NO DATA';
      case '020600': // +9.4 % short-term trim
        return this.hasCodes() ? '42 06 00 8C' : 'NO DATA';
      case '020700': // -3.1 % long-term trim
        return this.hasCodes() ? '42 07 00 7C' : 'NO DATA';
      case '0100':
        // With headers on, each unit's reply starts with its address (7E8 engine, 7E9 transmission).
        return this.headers ? `${'7E8 06 ' + supportedReply(0)}\r${'7E9 06 41 00 98 18 80 01'}` : supportedReply(0);
      case '0120':
        return supportedReply(0x20);
      case '0140':
        return supportedReply(0x40);
      case '0101': // light on with two codes and two tests unfinished, or light off with every test done
        return this.hasCodes() ? '41 01 82 07 65 05' : '41 01 00 07 65 00';
      case '0A': // a permanent code stays until the repair is confirmed
        return this.hasCodes() ? '4A 01 71 00 00 00 00' : '4A 00 00 00 00 00 00';
      case '0902':
        return '014\r0: 49 02 01 57 56 57\r1: 5A 5A 5A 31 4B 5A 36\r2: 57 30 30 30 30 30 31';
      case '0904':
        return '0: 49 04 01 36 31 41\r1: 30 33 31 00 00';
      case '090A': // ECU name "ECM-EngineControl", padded to 20 bytes
        return multiFrame([0x49, 0x0a, 0x01, ...Array.from('ECM-EngineControl', (c) => c.charCodeAt(0)), 0, 0, 0]);
      case '0908': // in-use performance tracking: 20 counters, the first two are 1,000 and 500
        return multiFrame([0x49, 0x08, 0x14, 0x03, 0xe8, 0x01, 0xf4, ...new Array(36).fill(0)]);
      case '021F00': // 2 minutes
        return this.hasCodes() ? '42 1F 00 00 78' : 'NO DATA';
      case '020B00': // 35 kPa
        return this.hasCodes() ? '42 0B 00 23' : 'NO DATA';
      case '020F00': // 30 C
        return this.hasCodes() ? '42 0F 00 46' : 'NO DATA';
      case '021100': // 25 %
        return this.hasCodes() ? '42 11 00 40' : 'NO DATA';
      case '020300': // closed loop
        return this.hasCodes() ? '42 03 00 02 00' : 'NO DATA';
      case '010C': // 2,144 rpm
        return '41 0C 21 80';
      case '0105': // 88 C
        return '41 05 80';
      case '010D': // 54 km/h
        return '41 0D 36';
      default:
        if (/^06[0-9A-F]{2}$/.test(cmd)) return this.mode06(parseInt(cmd.slice(2), 16));
        return LIVE_REPLIES[cmd] ?? 'NO DATA';
    }
  }

  /** Mode 06 test results. A car with problems has a weak catalyst and a misfiring cylinder; `noData` does not do Mode 06. */
  private mode06(mid: number): string {
    if (this.scenario === 'noData') return 'NO DATA';
    const sick = this.hasCodes();
    if (SIM_MID_BLOCKS.includes(mid)) return hexBytes(supportedMids(mid, SIM_MIDS.concat(SIM_MID_BLOCKS.slice(1)))).join(' ');
    switch (mid) {
      case 0x01: // exhaust sensor 1 switching voltage 0.45 V, allowed 0.30 to 0.90
        return multiFrame([0x46, mid, ...record(0x01, 0x0b, 450, 300, 900)]);
      case 0x02:
        return multiFrame([0x46, mid, ...record(0x01, 0x0b, 450, 100, 900), ...record(0x02, 0x0b, 300, 100, 900)]);
      case 0x21: // catalyst: close to its limit on a car with problems
        return multiFrame([0x46, mid, ...record(0x80, 0x03, sick ? 150 : 80, 0, 160)]);
      case 0x39: // fuel tank leak test, counts
        return multiFrame([0x46, mid, ...record(0x80, 0x01, 12, 0, 40)]);
      case 0xa1: // misfires, all cylinders; no minimum, no real maximum
        return multiFrame([0x46, mid, ...record(0x0b, 0x01, 0, 0, 0xffff)]);
      case 0xa2: // misfires, cylinder 1: over its limit on a car with problems
        return multiFrame([0x46, mid, ...record(0x0c, 0x01, sick ? 12 : 0, 0, 8)]);
      default:
        return 'NO DATA';
    }
  }

  private hasCodes(): boolean {
    return !this.cleared && (this.scenario === 'twoCodes' || this.scenario === 'multiFrame');
  }

  /** Pending codes: one the car has seen but not confirmed (P0420). */
  private mode07(): string {
    if (this.cleared) return '47 00 00 00 00 00 00';
    switch (this.scenario) {
      case 'twoCodes':
      case 'multiFrame':
        return '47 04 20 00 00 00 00';
      case 'noCodes':
        return '47 00 00 00 00 00 00';
      default:
        return 'NO DATA';
    }
  }

  private mode03(): string {
    if (this.cleared) return '43 00 00 00 00 00 00';
    switch (this.scenario) {
      case 'twoCodes':
        return '43 01 71 03 00 00 00';
      case 'multiFrame':
        return '0: 43 07 01 71 03 00\r1: 04 20 04 42 01 33\r2: 06 06 00 00 00 00';
      case 'noCodes':
        return '43 00 00 00 00 00 00';
      default:
        return 'NO DATA';
    }
  }

  async disconnect(): Promise<void> {
    this.connected = false;
    this.emit(false);
  }
}
