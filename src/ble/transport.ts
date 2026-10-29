/**
 * A link to an ELM327 adapter. The real BLE implementation and the
 * simulator both satisfy this, so the scan flow never knows which is in use.
 */
export interface ObdTransport {
  connect(): Promise<void>;

  /**
   * Sends `command` (without the trailing CR) and returns the raw reply,
   * with the `>` prompt stripped. Rejects with TransportError on timeout
   * or a dropped link.
   */
  send(command: string, timeoutMs?: number): Promise<string>;

  disconnect(): Promise<void>;

  /** Subscribe to link state; callback receives false when the link drops. */
  onConnectionChange(listener: (connected: boolean) => void): () => void;
}

/** How the app reaches the car: a Bluetooth LE adapter, a WiFi adapter, or the built-in simulator. */
export type ConnMode = 'bluetooth' | 'wifi' | 'simulator';

export class TransportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TransportError';
  }
}
