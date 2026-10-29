/** Typical address of a WiFi ELM327 once the phone has joined the adapter's network. */
export const DEFAULT_WIFI_HOST = '192.168.0.10';
export const DEFAULT_WIFI_PORT = 35000;

/** Parses "host" or "host:port"; returns null if it is not a plausible address. */
export function parseWifiAddress(input: string): { host: string; port: number } | null {
  const m = /^\s*([A-Za-z0-9.-]+)(?::(\d{1,5}))?\s*$/.exec(input);
  if (!m) return null;
  const port = m[2] ? Number(m[2]) : DEFAULT_WIFI_PORT;
  if (port < 1 || port > 65535) return null;
  return { host: m[1], port };
}
