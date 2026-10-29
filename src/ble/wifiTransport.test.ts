import { TransportError } from './transport';
import { parseWifiAddress } from './wifiAddress';
import { TcpConnect, TcpLike, WifiTransport } from './wifiTransport';

/** A fake TCP socket that behaves like an ELM327: replies to each command and ends with '>'. */
function fakeAdapter(replies: Record<string, string>, opts: { connect?: boolean; chunked?: boolean } = {}) {
  const handlers: Record<string, (a?: any) => void> = {};
  const written: string[] = [];
  const socket: TcpLike = {
    write(data) {
      written.push(data);
      const reply = replies[data.replace('\r', '')];
      if (reply === undefined) return;
      const text = `${reply}\r\r>`;
      if (opts.chunked) {
        for (const part of [text.slice(0, 3), text.slice(3)]) setTimeout(() => handlers.data?.(part), 0);
      } else {
        setTimeout(() => handlers.data?.(text), 0);
      }
    },
    destroy() {
      setTimeout(() => handlers.close?.(), 0);
    },
    on(event: string, cb: (a?: any) => void) {
      handlers[event] = cb;
    },
  } as TcpLike;
  const connect: TcpConnect = (_h, _p, onConnected) => {
    if (opts.connect !== false) setTimeout(onConnected, 0);
    return socket;
  };
  return { connect, written, handlers };
}

describe('parseWifiAddress', () => {
  it('uses the default port when none is given', () => {
    expect(parseWifiAddress('192.168.0.10')).toEqual({ host: '192.168.0.10', port: 35000 });
  });
  it('reads host:port', () => {
    expect(parseWifiAddress(' 10.0.0.5:6000 ')).toEqual({ host: '10.0.0.5', port: 6000 });
  });
  it('rejects junk and bad ports', () => {
    expect(parseWifiAddress('')).toBeNull();
    expect(parseWifiAddress('a b')).toBeNull();
    expect(parseWifiAddress('10.0.0.5:0')).toBeNull();
    expect(parseWifiAddress('10.0.0.5:70000')).toBeNull();
  });
});

describe('WifiTransport', () => {
  it('sends a command with CR and returns the reply without the prompt', async () => {
    const a = fakeAdapter({ ATZ: 'ELM327 v1.5' });
    const t = new WifiTransport('h', 1, a.connect);
    await t.connect();
    await expect(t.send('ATZ')).resolves.toBe('ELM327 v1.5');
    expect(a.written).toEqual(['ATZ\r']);
  });

  it('reassembles a reply split across chunks', async () => {
    const a = fakeAdapter({ '03': '43 01 01 71' }, { chunked: true });
    const t = new WifiTransport('h', 1, a.connect);
    await t.connect();
    await expect(t.send('03')).resolves.toBe('43 01 01 71');
  });

  it('runs commands one at a time, in order', async () => {
    const a = fakeAdapter({ A: '1', B: '2' });
    const t = new WifiTransport('h', 1, a.connect);
    await t.connect();
    const [x, y] = await Promise.all([t.send('A'), t.send('B')]);
    expect([x, y]).toEqual(['1', '2']);
    expect(a.written).toEqual(['A\r', 'B\r']);
  });

  it('times out when the adapter never answers', async () => {
    const a = fakeAdapter({});
    const t = new WifiTransport('h', 1, a.connect);
    await t.connect();
    await expect(t.send('ATZ', 20)).rejects.toThrow(/timeout/);
  });

  it('fails to connect when the socket never opens', async () => {
    const a = fakeAdapter({}, { connect: false });
    const t = new WifiTransport('h', 1, a.connect, 20);
    await expect(t.connect()).rejects.toBeInstanceOf(TransportError);
  });

  it('fails to connect on a socket error', async () => {
    const a = fakeAdapter({}, { connect: false });
    const t = new WifiTransport('h', 1, a.connect, 500);
    const p = t.connect();
    a.handlers.error(new Error('ECONNREFUSED'));
    await expect(p).rejects.toThrow(/ECONNREFUSED/);
  });

  it('rejects the pending command and reports disconnect when the link drops', async () => {
    const a = fakeAdapter({});
    const t = new WifiTransport('h', 1, a.connect);
    const states: boolean[] = [];
    t.onConnectionChange((c) => states.push(c));
    await t.connect();
    const p = t.send('03', 1000);
    await new Promise((r) => setTimeout(r, 0)); // let the command go out
    a.handlers.close();
    await expect(p).rejects.toThrow(/connection lost/);
    expect(states).toEqual([true, false]);
  });

  it('refuses to send when not connected', async () => {
    const t = new WifiTransport('h', 1, fakeAdapter({}).connect);
    await expect(t.send('ATZ', 50)).rejects.toThrow(/not connected/);
  });
});
