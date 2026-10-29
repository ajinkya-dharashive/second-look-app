import { ObdTransport, TransportError } from './transport';

// Browsers cannot open raw TCP sockets; the simulator is used on web.
export const WIFI_SUPPORTED = false;

export class WifiTransport implements ObdTransport {
  constructor(_host?: string, _port?: number) {}
  async connect(): Promise<void> {
    throw new TransportError('WiFi is not available in the browser');
  }
  async send(): Promise<string> {
    throw new TransportError('not connected');
  }
  async disconnect(): Promise<void> {}
  onConnectionChange(): () => void {
    return () => {};
  }
}
