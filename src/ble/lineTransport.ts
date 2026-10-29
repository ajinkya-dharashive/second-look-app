import { log, visible } from '../log/logger';
import { ObdTransport, TransportError } from './transport';

/**
 * Shared command/reply handling for byte-pipe transports (BLE, WiFi). A subclass supplies
 * `writeRaw` and calls `onData` / `emit` / `fail`; commands go out one at a time and a reply
 * is complete when the ELM327's '>' prompt arrives.
 */
export abstract class LineTransport implements ObdTransport {
  private listeners = new Set<(connected: boolean) => void>();
  private buffer = '';
  private pending: { resolve: (s: string) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> } | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  abstract connect(): Promise<void>;
  abstract disconnect(): Promise<void>;

  /** Writes `text` to the adapter. Rejects if the link is not ready. */
  protected abstract writeRaw(text: string): Promise<void>;

  onConnectionChange(listener: (connected: boolean) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  protected emit(connected: boolean) {
    this.listeners.forEach((l) => l(connected));
  }

  protected onData(chunk: string) {
    this.buffer += chunk;
    if (!this.pending) log('obd', `RX (no command waiting) ${visible(chunk)}`);
    if (this.buffer.includes('>') && this.pending) {
      const reply = this.buffer.replace(/>/g, '').trim();
      log('obd', `RX ${visible(this.buffer)}`);
      this.buffer = '';
      const p = this.pending;
      this.pending = null;
      clearTimeout(p.timer);
      p.resolve(reply);
    }
  }

  protected fail(e: Error) {
    log('obd', `link error: ${e.message}${this.pending ? '' : ' (no command waiting)'}`);
    if (!this.pending) return;
    const p = this.pending;
    this.pending = null;
    clearTimeout(p.timer);
    p.reject(e);
  }

  send(command: string, timeoutMs = 5000): Promise<string> {
    // Serialise: one outstanding command at a time.
    const run = () =>
      new Promise<string>((resolve, reject) => {
        this.buffer = '';
        const timer = setTimeout(() => {
          this.pending = null;
          // What arrived before the timeout (if anything) is the best clue to why the adapter went quiet.
          log('obd', `TIMEOUT after ${timeoutMs}ms waiting for ${command}; partial reply: "${visible(this.buffer)}"`);
          reject(new TransportError(`timeout waiting for reply to ${command}`));
        }, timeoutMs);
        this.pending = { resolve, reject, timer };
        log('obd', `TX ${command}`);
        this.writeRaw(`${command}\r`).catch((e: Error) => this.fail(e instanceof TransportError ? e : new TransportError(e.message)));
      });

    const next = this.queue.then(run, run);
    this.queue = next.catch(() => {});
    return next;
  }
}
