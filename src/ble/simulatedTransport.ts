import { ObdTransport, TransportError } from './transport';

/** Canned vehicle behaviours the simulator can replay. */
export type SimScenario =
  | 'twoCodes' // P0171, P0300
  | 'multiFrame' // six codes in an ISO-TP style multi-frame reply
  | 'noCodes' // healthy car: Mode 03 answers `43 00`
  | 'noData' // ELM327 answers NO DATA to Mode 03
  | 'dropsMidScan' // link drops on Mode 03
  | 'initFails'; // init never returns OK

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export class SimulatedTransport implements ObdTransport {
  private connected = false;
  private cleared = false;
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

    if (cmd.startsWith('AT')) {
      if (this.scenario === 'initFails') return '?';
      return cmd === 'ATZ' ? 'ELM327 v1.5' : 'OK';
    }

    switch (cmd) {
      case '03':
        return this.mode03();
      case '04':
        this.cleared = true;
        return '44';
      case '010C': // 2,144 rpm
        return '41 0C 21 80';
      case '0105': // 88 C
        return '41 05 80';
      case '010D': // 54 km/h
        return '41 0D 36';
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
