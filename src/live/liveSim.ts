import { ObdTransport } from '../ble/transport';
import { pidHex } from '../obd/fullCheck';

type Gen = (sec: number) => number[];

const hex = (bytes: number[]) => bytes.map((b) => Math.max(0, Math.min(255, Math.round(b))).toString(16).padStart(2, '0').toUpperCase()).join(' ');
const wave = (sec: number, period: number) => (1 + Math.sin((sec * 2 * Math.PI) / period)) / 2;
const two = (n: number) => {
  const raw = Math.round(n);
  return [raw >> 8, raw & 255];
};

/** Raw data bytes (before the decoder) for each reading the simulated car offers. Values move smoothly with time. */
const GEN: Record<number, Gen> = {
  0x04: (s) => [(25 + 40 * wave(s, 9)) * 2.55],
  0x05: (s) => [40 + Math.min(90, 20 + s * 1.5)], // warms up from 20 C to 90 C
  0x06: (s) => [128 + 6 * Math.sin(s)],
  0x0b: (s) => [30 + 25 * wave(s, 7)],
  0x0c: (s) => two((800 + 2400 * wave(s, 12)) * 4),
  0x0d: (s) => [Math.min(110, s * 4) * (0.8 + 0.2 * wave(s, 15))],
  0x0f: () => [68],
  0x10: (s) => two(300 + 800 * wave(s, 12)),
  0x11: (s) => [(12 + 35 * wave(s, 10)) * 2.55],
  0x2f: () => [128],
  0x42: (s) => two(14200 + 150 * Math.sin(s)),
  0x5c: (s) => [40 + Math.min(95, 25 + s)],
};

const OFFERED = Object.keys(GEN).map(Number);

function supported(base: number): string {
  const b = [0, 0, 0, 0];
  for (const pid of OFFERED) {
    const i = pid - base - 1;
    if (i >= 0 && i < 32) b[Math.floor(i / 8)] |= 0x80 >> i % 8;
  }
  // Last bit says another block follows, while any reading lies beyond this one.
  if (OFFERED.some((p) => p > base + 0x20)) b[3] |= 1;
  return `41 ${pidHex(base)} ${hex(b)}`;
}

/** A car that exists only in memory and answers Mode 01 with moving values, so the Live screen can be tried without one. */
export class LiveSimTransport implements ObdTransport {
  private began = 0;
  constructor(
    private readonly now: () => number = Date.now,
    private readonly delayMs = 20,
  ) {}

  async connect(): Promise<void> {
    this.began = this.now();
  }

  async send(command: string): Promise<string> {
    if (this.delayMs > 0) await new Promise((r) => setTimeout(r, this.delayMs));
    const cmd = command.trim().toUpperCase().replace(/\s+/g, '');
    if (cmd === 'ATZ') return 'ELM327 v1.5';
    if (cmd.startsWith('AT')) return 'OK';
    const m = /^01([0-9A-F]{2})$/.exec(cmd);
    if (!m) return 'NO DATA';
    const pid = parseInt(m[1], 16);
    if (pid % 0x20 === 0) return supported(pid);
    const g = GEN[pid];
    if (!g) return 'NO DATA';
    return `41 ${pidHex(pid)} ${hex(g((this.now() - this.began) / 1000))}`;
  }

  async disconnect(): Promise<void> {}

  onConnectionChange(): () => void {
    return () => {};
  }
}
