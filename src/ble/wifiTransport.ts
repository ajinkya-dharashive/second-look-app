import { log } from '../log/logger';
import { LineTransport } from './lineTransport';
import { TransportError } from './transport';
import { DEFAULT_WIFI_HOST, DEFAULT_WIFI_PORT } from './wifiAddress';

export const WIFI_SUPPORTED = true;

/** The slice of a TCP socket this transport uses (react-native-tcp-socket satisfies it). */
export interface TcpLike {
  write(data: string): unknown;
  destroy(): void;
  on(event: 'data', cb: (data: string | { toString(): string }) => void): unknown;
  on(event: 'error', cb: (err: Error) => void): unknown;
  on(event: 'close', cb: () => void): unknown;
}

export type TcpConnect = (host: string, port: number, onConnected: () => void) => TcpLike;

// Loaded lazily so tests and the web build never touch the native module.
const nativeConnect: TcpConnect = (host, port, onConnected) => {
  const TcpSocket = require('react-native-tcp-socket').default;
  return TcpSocket.createConnection({ host, port }, onConnected) as TcpLike;
};

export class WifiTransport extends LineTransport {
  private socket: TcpLike | null = null;

  constructor(
    private readonly host: string = DEFAULT_WIFI_HOST,
    private readonly port: number = DEFAULT_WIFI_PORT,
    private readonly connectFn: TcpConnect = nativeConnect,
    private readonly connectTimeoutMs = 8000,
  ) {
    super();
  }

  connect(): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      let settled = false;
      log('wifi', `connecting to ${this.host}:${this.port}`);
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        log('wifi', `connect timed out after ${this.connectTimeoutMs}ms`);
        this.socket?.destroy();
        this.socket = null;
        reject(new TransportError('connect failed: timed out'));
      }, this.connectTimeoutMs);

      const settle = (err?: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (err) {
          log('wifi', `connect failed: ${err.message}`);
          this.socket?.destroy();
          this.socket = null;
          reject(new TransportError(`connect failed: ${err.message}`));
        } else {
          resolve();
        }
      };

      let socket: TcpLike;
      try {
        socket = this.connectFn(this.host, this.port, () => {
          log('wifi', 'connected');
          this.emit(true);
          settle();
        });
      } catch (e) {
        return settle(e as Error);
      }
      this.socket = socket;

      socket.on('data', (d) => this.onData(typeof d === 'string' ? d : d.toString()));
      socket.on('error', (e) => {
        settle(e);
        this.fail(new TransportError(e.message));
      });
      socket.on('close', () => {
        settle(new Error('closed'));
        if (this.socket) {
          log('wifi', 'socket closed by the adapter');
          this.socket = null;
          this.fail(new TransportError('connection lost'));
          this.emit(false);
        }
      });
    });
  }

  protected async writeRaw(text: string): Promise<void> {
    if (!this.socket) throw new TransportError('not connected');
    this.socket.write(text);
  }

  async disconnect(): Promise<void> {
    const s = this.socket;
    this.socket = null;
    s?.destroy();
    this.emit(false);
  }
}
