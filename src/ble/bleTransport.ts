import { PermissionsAndroid, Platform } from 'react-native';
import { BleError, BleManager, Characteristic, Device, State, Subscription } from 'react-native-ble-plx';
import { log } from '../log/logger';
import { LineTransport } from './lineTransport';
import { TransportError } from './transport';
import { pickUart, ServiceInfo, shortUuid } from './uartPick';

export const ADAPTERS_SUPPORTED = true;

export interface AdapterInfo {
  id: string;
  name: string;
  rssi: number | null;
}

export class BlePermissionError extends Error {
  constructor() {
    super('Bluetooth permission denied');
    this.name = 'BlePermissionError';
  }
}

/** Bluetooth is switched off, refused for this app, or missing on the phone. */
export class BleStateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BleStateError';
  }
}

let manager: BleManager | null = null;
const ble = () => (manager ??= new BleManager());

/**
 * Waits until Bluetooth is ready. Right after the app starts, iOS still reports an "unknown" state for a moment,
 * and a scan started then fails. A switched-off or refused Bluetooth fails at once with its own message.
 */
async function waitUntilPoweredOn(timeoutMs = 5000): Promise<void> {
  const m = ble();
  await new Promise<void>((resolve, reject) => {
    // Declared first: the library may report the current state before onStateChange returns.
    let sub: Subscription | null = null;
    let done = false;
    const finish = (error?: Error) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      sub?.remove();
      if (error) reject(error);
      else resolve();
    };
    const timer = setTimeout(() => finish(new Error('Bluetooth did not become ready')), timeoutMs);
    sub = m.onStateChange((state) => {
      if (state === State.PoweredOn) finish();
      else if (state === State.PoweredOff || state === State.Unauthorized || state === State.Unsupported) {
        finish(new BleStateError(`Bluetooth is ${state === State.PoweredOff ? 'turned off' : state === State.Unauthorized ? 'not allowed for this app' : 'not supported on this device'}`));
      }
    }, true);
    if (done) sub.remove();
  });
}

/** Android 12+ needs BLUETOOTH_SCAN/CONNECT; older versions need location for BLE scans. */
const androidPermissions = () =>
  Number(Platform.Version) >= 31
    ? [PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN, PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT]
    : [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION];

/** True on an Android phone that has not yet allowed what scanning needs, so an explanation can come before the system prompt. */
export async function bluetoothPermissionNeeded(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  try {
    const checks = await Promise.all(androidPermissions().map((p) => PermissionsAndroid.check(p)));
    return !checks.every(Boolean);
  } catch {
    return false;
  }
}

export async function ensurePermissions(): Promise<void> {
  if (Platform.OS !== 'android') return;
  const perms = androidPermissions();
  const granted = await PermissionsAndroid.requestMultiple(perms);
  if (!perms.every((p) => granted[p] === PermissionsAndroid.RESULTS.GRANTED)) throw new BlePermissionError();
}

/** Scans for BLE devices; returns a stop function. Scanning stops itself after timeoutMs. */
export function scanForAdapters(
  onFound: (a: AdapterInfo) => void,
  onDone: (error?: Error) => void,
  timeoutMs = 8000,
): () => void {
  const m = ble();
  let stopped = false;
  const seen = new Set<string>();

  const stop = () => {
    if (stopped) return;
    stopped = true;
    m.stopDeviceScan();
    clearTimeout(timer);
    log('ble', `scan finished: ${seen.size} named devices`);
    onDone();
  };
  // Started once permission is granted, so a slow tap on the system prompt cannot use up the scan time.
  let timer: ReturnType<typeof setTimeout> | undefined;
  log('ble', 'scan for adapters started');

  ensurePermissions()
    .then(() => waitUntilPoweredOn())
    .then(() => {
      if (stopped) return;
      timer = setTimeout(stop, timeoutMs);
      m.startDeviceScan(null, { allowDuplicates: false }, (err, device) => {
        if (err) {
          log('ble', `scan error: ${err.message}`);
          stopped = true;
          clearTimeout(timer);
          m.stopDeviceScan();
          onDone(err);
          return;
        }
        if (!device || seen.has(device.id)) return;
        const name = device.name ?? device.localName;
        if (!name) return; // unnamed devices are noise for this use
        seen.add(device.id);
        log('ble', `found "${name}" ${device.id} rssi ${device.rssi}`);
        onFound({ id: device.id, name, rssi: device.rssi });
      });
    })
    .catch((e) => {
      log('ble', `scan could not start: ${e.message}`);
      stopped = true;
      clearTimeout(timer);
      onDone(e);
    });

  return stop;
}

/** Name hints used to pre-select likely ELM327 adapters in the picker. */
export const looksLikeObd = (name: string) => /obd|elm|v-?link|vgate|modaxe|konnwei|veepeak|carista|viecar/i.test(name);


const b64encode = (s: string) => btoa(s);
const b64decode = (s: string) => atob(s);

export class BleTransport extends LineTransport {
  private device: Device | null = null;
  private writeChar: Characteristic | null = null;
  private monitor: Subscription | null = null;
  private disconnectSub: Subscription | null = null;

  constructor(private readonly deviceId: string) {
    super();
  }

  async connect(): Promise<void> {
    log('ble', `connecting to ${this.deviceId}`);
    try {
      await ensurePermissions();
    } catch (e) {
      log('ble', `permission denied: ${(e as Error).message}`);
      throw e;
    }
    try {
      await waitUntilPoweredOn();
    } catch (e) {
      log('ble', (e as Error).message);
      throw new TransportError((e as Error).message);
    }
    const m = ble();
    let device: Device;
    try {
      device = await m.connectToDevice(this.deviceId, { timeout: 10000 });
      // Kept at once, so disconnect() can close the link even if discovery below fails.
      this.device = device;
      log('ble', 'connected; discovering services');
      await device.discoverAllServicesAndCharacteristics();
    } catch (e) {
      log('ble', `connect failed: ${(e as Error).message}`);
      throw new TransportError(`connect failed: ${(e as Error).message}`);
    }

    let picked: { write: Characteristic; notify: Characteristic };
    try {
      picked = await this.pickCharacteristics(device);
    } catch (e) {
      log('ble', `${(e as Error).message}`);
      throw e;
    }
    const { write, notify } = picked;
    this.writeChar = write;
    log(
      'ble',
      `using write ${shortUuid(write.serviceUUID)}/${shortUuid(write.uuid)} (${write.isWritableWithoutResponse ? 'no response' : 'with response'}), ` +
        `notify ${shortUuid(notify.serviceUUID)}/${shortUuid(notify.uuid)}`,
    );

    this.monitor = notify.monitor((err: BleError | null, c: Characteristic | null) => {
      if (err) return this.fail(new TransportError(err.message));
      if (c?.value) this.onData(b64decode(c.value));
    });

    this.disconnectSub = device.onDisconnected((err) => {
      log('ble', `device disconnected${err ? `: ${err.message}` : ''}`);
      this.fail(new TransportError('connection lost'));
      this.emit(false);
    });
    this.emit(true);
  }

  private async pickCharacteristics(device: Device): Promise<{ write: Characteristic; notify: Characteristic }> {
    const services = await device.services();
    const all: { info: ServiceInfo; chars: Characteristic[] }[] = [];

    for (const s of services) {
      const chars = await s.characteristics();
      // Every service is listed, in case the choice below picks wrong and the adapter's real UUIDs are needed.
      for (const c of chars) {
        const props = [
          c.isReadable && 'read',
          c.isWritableWithResponse && 'write',
          c.isWritableWithoutResponse && 'writeNoResp',
          c.isNotifiable && 'notify',
          c.isIndicatable && 'indicate',
        ].filter(Boolean);
        log('ble', `service ${shortUuid(s.uuid)} char ${shortUuid(c.uuid)} [${props.join(',')}]`);
      }
      all.push({
        info: {
          uuid: s.uuid,
          chars: chars.map((c) => ({
            uuid: c.uuid,
            write: c.isWritableWithResponse || c.isWritableWithoutResponse,
            notify: c.isNotifiable || c.isIndicatable,
          })),
        },
        chars,
      });
    }

    const pick = pickUart(all.map((a) => a.info));
    if (!pick) {
      throw new TransportError(`no serial line found on this device (services: ${all.map((a) => shortUuid(a.info.uuid)).join(', ') || 'none'})`);
    }
    const service = all.find((a) => a.info.uuid === pick.serviceUuid)!;
    const write = service.chars.find((c) => c.uuid === pick.writeUuid)!;
    const notify = service.chars.find((c) => c.uuid === pick.notifyUuid)!;
    return { write, notify };
  }

  protected async writeRaw(text: string): Promise<void> {
    const w = this.writeChar;
    if (!w || !this.device) throw new TransportError('not connected');
    const payload = b64encode(text);
    await (w.isWritableWithoutResponse ? w.writeWithoutResponse(payload) : w.writeWithResponse(payload));
  }

  async disconnect(): Promise<void> {
    this.monitor?.remove();
    this.disconnectSub?.remove();
    this.monitor = this.disconnectSub = null;
    const d = this.device;
    this.device = this.writeChar = null;
    if (d) await d.cancelConnection().catch(() => {});
    this.emit(false);
  }
}
