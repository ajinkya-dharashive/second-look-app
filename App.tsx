import AsyncStorage from '@react-native-async-storage/async-storage';
import { DMMono_500Medium } from '@expo-google-fonts/dm-mono';
import { Manrope_500Medium, Manrope_700Bold } from '@expo-google-fonts/manrope';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { Alert, BackHandler, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { DtcDatabaseGate } from './src/dtc/DtcDatabaseGate';
import {
  AdapterInfo,
  ADAPTERS_SUPPORTED,
  bluetoothPermissionNeeded,
  BleTransport,
  BlePermissionError,
  looksLikeObd,
  scanForAdapters,
} from './src/ble/bleTransport';
import { explainBluetooth } from './src/ble/explainBluetooth';
import { SimScenario, SimulatedTransport } from './src/ble/simulatedTransport';
import { ConnMode, ObdTransport } from './src/ble/transport';
import { DEFAULT_WIFI_HOST, DEFAULT_WIFI_PORT, parseWifiAddress } from './src/ble/wifiAddress';
import { WIFI_SUPPORTED, WifiTransport } from './src/ble/wifiTransport';
import appJson from './app.json';
import { getLog, log, startLogging } from './src/log/logger';
import { buildReport } from './src/log/report';
import { deviceSummary, shareReport } from './src/log/share';
import { clearCodes, readBatteryVoltage, runScan, ScanError, ScanResult } from './src/obd/scanner';
import * as StoreReview from 'expo-store-review';
import { codeTimeline } from './src/obd/codeHistory';
import { verdict } from './src/obd/health';
import { noteFirstUse, recordScanForReview } from './src/info/reviewPrompt';
import { ScanStepId } from './src/obd/scanSteps';
import {
  activeVehicle,
  allDueItems,
  EMPTY_GARAGE,
  Garage,
  loadGarage,
  removeVehicle,
  saveGarage,
  setActive,
  upsertVehicle,
} from './src/storage/garage';
import { claimUnassigned, latestScan, loadHistory, removeScans, saveHistory, scansUpTo, withScan } from './src/storage/scanStore';
import { newVehicle, Vehicle, vehicleIdLine, vehicleLabel } from './src/storage/vehicleStore';
import { BottomNav, Tab } from './src/ui/BottomNav';
import { Header } from './src/ui/Header';
import { Toast } from './src/ui/Toast';
import { HistoryScreen } from './src/ui/HistoryScreen';
import { CheckDetailScreen } from './src/ui/CheckDetailScreen';
import { loadLiveLogs, LiveLogSession, saveLiveLogs, withoutSessions } from './src/storage/liveLogStore';
import { shareLiveCsv } from './src/live/liveShare';
import { checkKey, loadChecks, removeChecks, SavedCheck, saveChecks, withCheck, worthSaving } from './src/storage/checkStore';
import { clearConfirmText, deleteConfirmText, deleteConfirmTitle } from './src/obd/clearText';
import { ResultsScreen } from './src/ui/ResultsScreen';
import { ScanScreen } from './src/ui/ScanScreen';
import { useEdgeSwipeBack } from './src/ui/useEdgeSwipeBack';
import { ServiceScreen } from './src/ui/ServiceScreen';
import { AboutScreen } from './src/ui/AboutScreen';
import { BackupScreen } from './src/ui/BackupScreen';
import { HelpScreen } from './src/ui/HelpScreen';
import { PrivacyScreen } from './src/ui/PrivacyScreen';
import { BatteryScreen, VoltageRead } from './src/ui/BatteryScreen';
import { FullCheckOutcome, FullCheckScreen } from './src/ui/FullCheckScreen';
import { LiveScreen } from './src/ui/LiveScreen';
import { runFullCheck } from './src/obd/fullScan';
import { withAdapter } from './src/obd/session';
import { ModulesOutcome, ModulesScreen } from './src/ui/ModulesScreen';
import { scanModules } from './src/obd/modulesScan';
import { buildModulesReport } from './src/obd/modulesReport';
import { buildFullReport } from './src/obd/fullReport';
import { DocumentsScreen } from './src/ui/DocumentsScreen';
import { ThemeProvider, useTheme } from './src/ui/theme';
import { baseChatId, codeChatId, GENERAL_CHAT_ID, parseChatId, SavedChat, scanChatId } from './src/ai/chatHistory';
import { ChatContext, contextFromScan } from './src/ai/prompt';
import { DtcEntry, lookupDtc } from './src/dtc/dtcDatabase';
import { starterQuestion } from './src/dtc/entryNotes';
import { AssistantScreen } from './src/ui/AssistantScreen';
import { ChatsScreen } from './src/ui/ChatsScreen';
import { ManageAiScreen } from './src/ui/ManageAiScreen';
import { LibraryScreen } from './src/ui/LibraryScreen';
import { ProfileScreen } from './src/ui/ProfileScreen';
import { SettingsScreen } from './src/ui/SettingsScreen';
import { VehiclePicker } from './src/ui/VehiclePicker';
import { VehicleScreen } from './src/ui/VehicleScreen';
import { VehiclesScreen } from './src/ui/VehiclesScreen';
import { EMPTY_PROFILE, firstName, loadProfile, Profile, saveProfile } from './src/storage/profileStore';
import { requestReminderPermission, syncExpiryReminders, syncServiceReminders } from './src/reminders/notifications';
import { dueServices, parseKm, ServiceEntry, visibleDue, withOdometer } from './src/service/serviceLog';
import { deleteBillPhotos } from './src/service/billPhotos';
import { loadTipDismissed, saveTipDismissed, shouldShowFirstTip } from './src/info/firstTip';
import { loadDocuments, saveDocuments } from './src/storage/documentStore';
import { addDocPhoto, DocKind, removeDocPhoto, removeVehicleDocs, vehicleDocPhotos, VehicleDocs } from './src/vehicle/documents';
import { addEntry, entriesFor, loadDismissed, loadService, photosOf, removeEntry, removeVehicleEntries, saveDismissed, saveService } from './src/storage/serviceStore';

// The three tabs (Ask AI, Home, Settings), plus pages opened from them (History is a page under Settings). Back from a page returns to the tab it was opened from.
type Page = 'detail' | 'library' | 'profile' | 'vehicles' | 'vehicle' | 'manageAi' | 'chats' | 'serviceLog' | 'history' | 'documents' | 'battery' | 'backup' | 'help' | 'privacy' | 'about' | 'fullCheck' | 'modules' | 'checkDetail' | 'live';
type Screen = Tab | Page;

const NO_CONTEXT: ChatContext = { codes: [], live: [] };
const WIFI_KEY = 'obd.wifiAddress';
const DEFAULT_WIFI = `${DEFAULT_WIFI_HOST}:${DEFAULT_WIFI_PORT}`;

const ERROR_TEXT: Record<string, string> = {
  connect: "Device not found. Make sure it's plugged in and powered.",
  init: "The adapter didn't respond. Unplug it, plug it back in, and try again.",
  lost: 'Connection lost. Check the adapter and rescan.',
  refused: 'The car did not accept the request. Turn the ignition on with the engine off, then try again.',
  permission: 'Bluetooth permission is needed to find your adapter. Allow it in Settings, then try again.',
  bluetooth: 'Bluetooth is turned off or not allowed for this app. Turn it on in Settings, then try again.',
  cancelled: 'Stopped.',
  busy: 'Another check is still using the adapter. Wait for it to finish, then try again.',
  noData: 'The car had nothing to say. Turn the ignition on, then try again.',
  busFault: "The adapter couldn't talk to the car (a bus fault). Check it is pushed in fully, turn the ignition on, then try again.",
  lowVoltage: "The adapter's power is low (under 10 volts). Check the car battery and the adapter's plug, then try again.",
  badReply: 'The adapter sent a garbled reply (a data error). Unplug it, plug it back in, and try again.',
  unsupported: 'This car did not answer that request (not supported, or the ignition is off). Turn the ignition on and try again.',
};

function confirm(title: string, message: string, confirmLabel: string, onConfirm: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title} ${message}`)) onConfirm();
  } else {
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel' },
      { text: confirmLabel, style: 'destructive', onPress: onConfirm },
    ]);
  }
}

/** The same question as `confirm`, as a promise: true when the owner chose the button, false on Cancel. */
function ask(title: string, message: string, confirmLabel: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (Platform.OS === 'web') {
      resolve(window.confirm(`${title} ${message}`));
      return;
    }
    Alert.alert(
      title,
      message,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: confirmLabel, style: 'destructive', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <DtcDatabaseGate>
          <AppContent />
        </DtcDatabaseGate>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function AppContent() {
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const [fontsLoaded] = useFonts({ Manrope_500Medium, Manrope_700Bold, DMMono_500Medium });
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function showToast(message: string) {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = setTimeout(() => setToast(null), 2800);
  }
  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
  }, []);
  /** Tells the owner what happened after Share: only copying and failing need a word; the share sheet speaks for itself. */
  function announceShare(result: Awaited<ReturnType<typeof shareReport>>) {
    if (result === 'copied') showToast('Report copied to your clipboard');
    else if (result === 'failed') showToast("Couldn't share the report. Try again.");
  }
  const [screen, setScreen] = useState<Screen>('scan');
  // Live recordings, shown in History. Reloaded each time History opens, since the Live screen saves them itself.
  const [recordings, setRecordings] = useState<LiveLogSession[]>([]);
  useEffect(() => {
    if (screen === 'history') loadLiveLogs().then(setRecordings);
  }, [screen]);
  async function shareRecording(s: LiveLogSession) {
    const r = await shareLiveCsv(s);
    if (r === 'copied') showToast('Copied to your clipboard');
    else if (r === 'failed') showToast("Couldn't share the file. Try again.");
  }
  const [assistantCtx, setAssistantCtx] = useState<ChatContext>(NO_CONTEXT);
  const [assistantReturn, setAssistantReturn] = useState<Screen | null>(null);
  const [assistantStarter, setAssistantStarter] = useState<string | undefined>(undefined);
  const [assistantBaseId, setAssistantBaseId] = useState(GENERAL_CHAT_ID);
  const [assistantResumeId, setAssistantResumeId] = useState<string | undefined>(undefined);
  const [scanning, setScanning] = useState(false);
  const [status, setStatus] = useState<ScanStepId | ''>('');
  const [scenario, setScenario] = useState<SimScenario>('twoCodes');

  const [history, setHistory] = useState<ScanResult[]>([]);
  const historyRef = useRef<ScanResult[]>([]);
  const [checks, setChecks] = useState<SavedCheck[]>([]);
  const checksRef = useRef<SavedCheck[]>([]);
  const [openCheck, setOpenCheck] = useState<SavedCheck | null>(null);
  // Set after clearing codes from a saved Full check, so the Full check screen looks again as soon as it opens.
  const [autoRunFull, setAutoRunFull] = useState(false);
  const [detail, setDetail] = useState<ScanResult | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  // Which tab a detail/library page was opened from; Back returns there.
  const [backTo, setBackTo] = useState<Tab>('scan');
  // True when the scan on the detail page was opened from the History page, so Back returns there.
  const [detailViaHistory, setDetailViaHistory] = useState(false);
  // True when the scan on the detail page is the sample demo scan, which is shown but never saved.
  const [detailDemo, setDetailDemo] = useState(false);

  // Set when the last Bluetooth scan was refused permission.
  const permissionRefused = useRef(false);
  const [mode, setMode] = useState<ConnMode>(ADAPTERS_SUPPORTED ? 'bluetooth' : 'simulator');
  const [adapters, setAdapters] = useState<AdapterInfo[]>([]);
  const [findingAdapters, setFindingAdapters] = useState(false);
  const [adapterError, setAdapterError] = useState<string | null>(null);
  const [selectedAdapter, setSelectedAdapter] = useState<string | null>(null);
  const [wifiAddress, setWifiAddress] = useState(DEFAULT_WIFI);
  const wifi = parseWifiAddress(wifiAddress);

  const [garage, setGarage] = useState<Garage>(EMPTY_GARAGE);
  const [service, setService] = useState<ServiceEntry[]>([]);
  const [docs, setDocs] = useState<VehicleDocs>({});
  // The first-scan tip counts as closed until storage says otherwise, so it never flashes up for people who closed it.
  const [tipDismissed, setTipDismissed] = useState(true);
  // Home 'Service due' rows the owner has dismissed.
  const [dismissed, setDismissed] = useState<string[]>([]);
  // The vehicle on the edit page (a copy of a saved one, or a blank new one), and whether Back returns to the list.
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [editedViaList, setEditedViaList] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [profile, setProfile] = useState<Profile>(EMPTY_PROFILE);

  const active = activeVehicle(garage);
  const activeRef = active ? { id: active.id, label: vehicleLabel(active) } : null;
  const latest = latestScan(history, activeRef);

  /** Reads everything saved on the phone into state. Runs at launch, and again after a backup is restored. */
  function loadAll() {
    loadHistory().then((h) => {
      historyRef.current = h;
      setHistory(h);
    });
    loadChecks().then((c) => {
      checksRef.current = c;
      setChecks(c);
    });
    loadGarage().then((g) => {
      setGarage(g);
      // Re-sync on every launch so reminders survive reinstalls of the schedule; never prompts here.
      syncExpiryReminders(g.vehicles, { askPermission: false });
      loadService().then((entries) => {
        setService(entries);
        syncServiceReminders(entries, g.vehicles, { askPermission: false });
      });
    });
    loadDismissed().then(setDismissed);
    loadDocuments().then(setDocs);
    loadTipDismissed().then(setTipDismissed);
    loadProfile().then(setProfile);
  }

  useEffect(() => {
    startLogging().then(() => log('app', `---- launched: v${appJson.expo.version}, ${deviceSummary()} ----`));
    loadAll();
    noteFirstUse(Date.now()).catch(() => {});
    AsyncStorage.getItem(WIFI_KEY)
      .then((v) => v && setWifiAddress(v))
      .catch(() => {});
  }, []);

  function changeWifiAddress(text: string) {
    setWifiAddress(text);
    AsyncStorage.setItem(WIFI_KEY, text).catch(() => {});
  }

  useEffect(() => {
    if (screen !== 'fullCheck') setAutoRunFull(false);
  }, [screen]);

  // The simulated car that just had its codes cleared, handed to the very next request so the re-check shows it cleared.
  const clearedSim = useRef<{ t: SimulatedTransport; scenario: string } | null>(null);
  const makeTransport = (): ObdTransport => {
    if (mode === 'bluetooth' && selectedAdapter) return new BleTransport(selectedAdapter);
    if (mode === 'wifi' && wifi) return new WifiTransport(wifi.host, wifi.port);
    if (clearedSim.current?.scenario === scenario) {
      const t = clearedSim.current.t;
      clearedSim.current = null;
      return t;
    }
    return new SimulatedTransport(scenario);
  };

  function openDetail(scan: ScanResult | null, error: string | null, from: Tab, viaHistory = false, demo = false) {
    setDetailViaHistory(viaHistory);
    setDetailDemo(demo);
    setDetail(scan);
    setDetailError(error);
    setBackTo(from);
    setScreen('detail');
  }

  function openPage(page: Exclude<Page, 'detail'>, from: Tab) {
    setBackTo(from);
    setScreen(page);
  }

  function openVehicleForm(v: Vehicle, from: Tab, viaList: boolean) {
    setEditing(v);
    setEditedViaList(viaList);
    openPage('vehicle', from);
  }

  const isPage = screen !== 'scan' && screen !== 'settings' && screen !== 'assistant';
  const parent = (): Screen =>
    screen === 'assistant' && assistantReturn
      ? assistantReturn
      : (screen === 'detail' && detailViaHistory) || screen === 'checkDetail'
        ? 'history'
      : screen === 'vehicle' && editedViaList
        ? 'vehicles'
        : isPage
          ? backTo
          : 'scan';

  /**
   * `baseId` is the scan, code or general chat; it opens that chat's latest conversation, or a new one.
   * `resumeId` opens one specific saved conversation instead. `returnTo` is where Back goes.
   */
  function openAssistant(context: ChatContext, baseId: string, returnTo: Screen | null, starter?: string, resumeId?: string) {
    setAssistantCtx(context);
    setAssistantBaseId(baseId);
    setAssistantResumeId(resumeId);
    setAssistantReturn(returnTo);
    setAssistantStarter(starter);
    setScreen('assistant');
  }

  /** Reopens a saved chat with the context it was started with, where that still exists. */
  function resumeChat(chat: SavedChat) {
    const target = parseChatId(chat.id);
    let context: ChatContext = NO_CONTEXT;
    if (target?.kind === 'scan') {
      const scan = history.find((s) => s.timestamp === target.timestamp);
      if (scan) context = contextFromScan(scan);
    } else if (target?.kind === 'code') {
      context = { vehicle: active ? vehicleLabel(active) : null, codes: [lookupDtc(target.code)], live: [] };
    }
    // Back from the chat returns to the list, and Back from the list then goes Home (not back into the chat).
    setBackTo('scan');
    openAssistant(context, baseChatId(chat.id), 'chats', undefined, chat.id);
  }

  function askAboutCode(entry: DtcEntry, returnTo: Screen) {
    openAssistant(
      { vehicle: active ? vehicleLabel(active) : null, codes: [entry], live: [] },
      codeChatId(entry.code),
      returnTo,
      starterQuestion(entry),
    );
  }

  function goBack() {
    setScreen(parent());
  }

  function onVehiclePress() {
    if (garage.vehicles.length === 0) openVehicleForm(newVehicle(), 'scan', false);
    else if (garage.vehicles.length === 1) openVehicleForm(garage.vehicles[0], 'scan', false);
    else setPickerOpen(true);
  }

  function commitGarage(next: Garage) {
    setGarage(next);
    saveGarage(next).catch(() => {});
  }

  async function saveVehicleForm(v: Vehicle) {
    const first = garage.vehicles.length === 0;
    commitGarage(upsertVehicle(garage, v));
    setEditing(v);
    if (first) {
      // Scans taken before any vehicle was added now belong to it, so Home keeps showing them.
      const claimed = claimUnassigned(historyRef.current, { id: v.id, label: vehicleLabel(v) });
      historyRef.current = claimed;
      setHistory(claimed);
      saveHistory(claimed).catch(() => {});
    }
    return syncExpiryReminders(upsertVehicle(garage, v).vehicles, { askPermission: true });
  }

  async function addService(entry: ServiceEntry) {
    const next = addEntry(service, entry);
    setService(next);
    saveService(next).catch(() => {});
    let vehicles = garage.vehicles;
    const car = vehicles.find((x) => x.id === entry.vehicleId);
    if (car) {
      // A job logged at a higher odometer reading also brings the vehicle's odometer up to date.
      const raised = withOdometer(car, entry.odometerKm);
      if (raised !== car) {
        const g = upsertVehicle(garage, raised);
        commitGarage(g);
        vehicles = g.vehicles;
      }
    }
    return syncServiceReminders(next, vehicles, { askPermission: true });
  }

  /** From the Reminders row: asks for permission now, then schedules what is already saved. */
  async function enableReminders() {
    if (await requestReminderPermission()) {
      await syncExpiryReminders(garage.vehicles, { askPermission: false });
      await syncServiceReminders(service, garage.vehicles, { askPermission: false });
    }
  }

  function dismissServiceDue(key: string) {
    // Newest 50 only, so the list cannot grow forever.
    const next = [...dismissed.filter((k) => k !== key), key].slice(-50);
    setDismissed(next);
    saveDismissed(next).catch(() => {});
  }

  function removeService(id: string) {
    deleteBillPhotos(service.find((e) => e.id === id)?.photos ?? []);
    const next = removeEntry(service, id);
    setService(next);
    saveService(next).catch(() => {});
    syncServiceReminders(next, garage.vehicles, { askPermission: false });
  }

  function addDocument(vehicleId: string, kind: DocKind, name: string) {
    const next = addDocPhoto(docs, vehicleId, kind, name);
    setDocs(next);
    saveDocuments(next).catch(() => {});
  }

  function removeDocument(vehicleId: string, kind: DocKind, name: string) {
    const next = removeDocPhoto(docs, vehicleId, kind, name);
    setDocs(next);
    saveDocuments(next).catch(() => {});
  }

  /** One battery voltage reading over the chosen connection, with failures turned into plain words. */
  async function readVoltage(): Promise<VoltageRead> {
    try {
      return { volts: await withAdapter(() => readBatteryVoltage(makeTransport())) };
    } catch (e) {
      return { error: e instanceof ScanError ? ERROR_TEXT[e.kind] : 'Something went wrong. Try again.' };
    }
  }

  /** Runs a read over the chosen connection and turns any failure into plain words. */
  async function outcomeOf<T>(run: (t: ObdTransport) => Promise<T>): Promise<{ result: T } | { error: string }> {
    try {
      return { result: await withAdapter(() => run(makeTransport())) };
    } catch (e) {
      return { error: e instanceof ScanError ? ERROR_TEXT[e.kind] : 'Something went wrong. Try again.' };
    }
  }

  /** Keeps a finished Full check or other-computers scan in History. Never lets a storage problem spoil the result. */
  function rememberCheck(check: SavedCheck) {
    if (!worthSaving(check)) return;
    const stamped = { ...check, vehicle: active ? vehicleLabel(active) : null, vehicleId: active?.id } as SavedCheck;
    const next = withCheck(checksRef.current, stamped);
    checksRef.current = next;
    setChecks(next);
    saveChecks(next).catch(() => {});
  }

  const runFullCheckNow = async (onStep: Parameters<typeof runFullCheck>[2], leave: AbortSignal): Promise<FullCheckOutcome> => {
    const outcome = await outcomeOf((t) => runFullCheck(t, lookupDtc, onStep, leave));
    if ('result' in outcome) rememberCheck({ kind: 'full', timestamp: outcome.result.timestamp, result: outcome.result });
    return outcome;
  };

  const runModulesScan = async (onProgress: Parameters<typeof scanModules>[1], signal: AbortSignal, leave: AbortSignal): Promise<ModulesOutcome> => {
    const outcome = await outcomeOf((t) => scanModules(t, onProgress, signal, leave));
    if ('result' in outcome) rememberCheck({ kind: 'modules', timestamp: outcome.result.timestamp, result: outcome.result });
    return outcome;
  };

  async function shareText(text: string) {
    announceShare(await shareReport(text));
  }

  const shareModules = (r: Parameters<typeof buildModulesReport>[0]) => shareText(buildModulesReport(r, active ? vehicleLabel(active) : null));

  const shareFullCheck = (r: Parameters<typeof buildFullReport>[0]) => shareText(buildFullReport(r, active ? vehicleLabel(active) : null));

  function deleteVehicle(v: Vehicle) {
    confirm('Delete this vehicle?', 'Its saved details, service log, documents and reminders are removed. Past scans stay in History.', 'Delete', () => {
      const next = removeVehicle(garage, v.id);
      commitGarage(next);
      deleteBillPhotos([...photosOf(entriesFor(service, v.id)), ...vehicleDocPhotos(docs, v.id)]);
      const keptDocs = removeVehicleDocs(docs, v.id);
      setDocs(keptDocs);
      saveDocuments(keptDocs).catch(() => {});
      const kept = removeVehicleEntries(service, v.id);
      setService(kept);
      saveService(kept).catch(() => {});
      syncExpiryReminders(next.vehicles, { askPermission: false });
      syncServiceReminders(kept, next.vehicles, { askPermission: false });
      setScreen(editedViaList ? 'vehicles' : backTo);
    });
  }

  async function findAdapters() {
    if (findingAdapters) return;
    setFindingAdapters(true);
    // Android's own Bluetooth prompt says little about why, so explain first. Skipped after a refusal: the
    // system may not show its prompt again, so the explanation would lead nowhere.
    if (!permissionRefused.current && (await bluetoothPermissionNeeded())) await explainBluetooth();
    setAdapters([]);
    setAdapterError(null);
    setSelectedAdapter(null);
    scanForAdapters(
      (a) =>
        setAdapters((prev) => {
          const next = [...prev, a];
          // Likely OBD adapters first, then strongest signal.
          return next.sort((x, y) => Number(looksLikeObd(y.name)) - Number(looksLikeObd(x.name)) || (y.rssi ?? -999) - (x.rssi ?? -999));
        }),
      (err) => {
        setFindingAdapters(false);
        permissionRefused.current = err instanceof BlePermissionError;
        if (err) {
          setAdapterError(
            err instanceof BlePermissionError
              ? ERROR_TEXT.permission
              : 'Bluetooth scan failed. Make sure Bluetooth is turned on.',
          );
        }
      },
    );
  }

  /** Opens the share sheet with the settings, recent scans and event log in one text report. */
  async function shareDiagnostics() {
    const adapter = adapters.find((a) => a.id === selectedAdapter);
    const text = buildReport({
      appVersion: appJson.expo.version,
      device: deviceSummary(),
      generatedAt: Date.now(),
      mode,
      target: mode === 'bluetooth' ? (adapter ? `${adapter.name} ${adapter.id}` : selectedAdapter) : mode === 'wifi' ? wifiAddress : null,
      vehicle: active ? vehicleLabel(active) : null,
      scans: historyRef.current,
      log: getLog(),
    });
    const result = await shareReport(text);
    announceShare(result);
  }

  async function start(transport: ObdTransport = makeTransport()) {
    log('app', `scan requested: mode ${mode}${mode === 'wifi' ? ` ${wifiAddress}` : mode === 'bluetooth' ? ` ${selectedAdapter ?? 'no adapter chosen'}` : ` (${scenario})`}`);
    setScanning(true);
    try {
      const scan: ScanResult = {
        ...(await withAdapter(() => runScan(transport, setStatus, active?.make))),
        vehicle: active ? vehicleLabel(active) : null,
        vehicleId: active?.id,
      };
      const next = withScan(historyRef.current, scan);
      historyRef.current = next;
      setHistory(next);
      saveHistory(next).catch(() => {});
      openDetail(scan, null, 'scan');
      void noteFinishedScan(scan);
    } catch (e) {
      log('app', `scan error shown to user: ${e instanceof ScanError ? e.kind : `unexpected ${(e as Error)?.message}`}`);
      openDetail(null, e instanceof ScanError ? ERROR_TEXT[e.kind] : 'Something went wrong. Try again.', 'scan');
    } finally {
      setScanning(false);
    }
  }

  /**
   * A sample scan with made-up codes, for trying the app without an adapter. It is shown but never saved, so it
   * cannot mix into the owner's history, and it does not count towards the review prompt.
   */
  async function startDemo() {
    if (scanning) return;
    log('app', 'demo scan requested (the scan lines that follow are made-up sample data)');
    setScanning(true);
    try {
      const scan = await runScan(new SimulatedTransport('twoCodes', 150), setStatus, active?.make);
      openDetail({ ...scan, vehicle: active ? vehicleLabel(active) : null, vehicleId: active?.id }, null, 'scan', false, true);
    } catch {
      openDetail(null, 'The demo could not run. Try again.', 'scan');
    } finally {
      setScanning(false);
    }
  }

  /** Counts a finished real scan, and asks for a store review at a calm moment (see reviewPrompt). Never throws. */
  async function noteFinishedScan(scan: ScanResult) {
    try {
      const calm = verdict(scan.codes).level !== 'stop';
      const available = async () => (await StoreReview.isAvailableAsync()) && (await StoreReview.hasAction());
      if (await recordScanForReview(Date.now(), calm, available)) {
        // A moment after the results are showing, so it does not cover them.
        setTimeout(() => StoreReview.requestReview().catch(() => {}), 2500);
      }
    } catch {
      // Not worth interrupting a scan for.
    }
  }

  /** Clears the car's codes after a question. The car clears all of them at once, whatever was ticked. */
  async function clearCarCodes(selected: string[], total: number): Promise<'cleared' | 'cancelled' | { error: string }> {
    if (!(await ask('Clear codes?', clearConfirmText(selected, total), 'Clear codes'))) return 'cancelled';
    try {
      const t = makeTransport();
      await withAdapter(() => clearCodes(t));
      if (t instanceof SimulatedTransport) clearedSim.current = { t, scenario };
      return 'cleared';
    } catch (e) {
      return { error: e instanceof ScanError ? ERROR_TEXT[e.kind] : ERROR_TEXT.lost };
    }
  }

  async function clear(selected: string[]) {
    const total = detail?.codes.length ?? selected.length;
    if (!(await ask('Clear codes?', clearConfirmText(selected, total), 'Clear codes'))) return;
    try {
      // Same transport for the rescan, so the simulated car stays cleared.
      const t = makeTransport();
      await withAdapter(() => clearCodes(t));
      await start(t);
    } catch (e) {
      openDetail(null, e instanceof ScanError ? ERROR_TEXT[e.kind] : ERROR_TEXT.lost, 'scan');
    }
  }

  /** The newest saved Full check for the active vehicle: the only one that may clear the car's codes. */
  const latestFull = checks.find((c) => c.kind === 'full' && (!active || (c.vehicleId ? c.vehicleId === active.id : (c.vehicle ?? null) === vehicleLabel(active)))) ?? null;

  function deleteScans(timestamps: number[]) {
    const next = removeScans(historyRef.current, timestamps);
    historyRef.current = next;
    setHistory(next);
    saveHistory(next).catch(() => {});
  }

  function deleteChecks(keys: string[]) {
    const next = removeChecks(checksRef.current, keys);
    checksRef.current = next;
    setChecks(next);
    saveChecks(next).catch(() => {});
  }

  /** Removes the chosen History entries after a question. */
  async function deleteEntries(chosen: { scans: number[]; checks: string[]; recordings: number[] }) {
    const n = chosen.scans.length + chosen.checks.length + chosen.recordings.length;
    if (n === 0) return;
    if (!(await ask(deleteConfirmTitle(n), deleteConfirmText(n), 'Delete'))) return;
    deleteScans(chosen.scans);
    deleteChecks(chosen.checks);
    if (chosen.recordings.length > 0) {
      // Read the stored list again: the Live screen may have saved a recording since this one loaded.
      const next = withoutSessions(await loadLiveLogs(), chosen.recordings);
      setRecordings(next);
      saveLiveLogs(next).catch(() => {});
    }
    showToast(n === 1 ? 'Deleted' : `${n} entries deleted`);
  }

  async function deleteOpenScan(scan: ScanResult) {
    if (!(await ask(deleteConfirmTitle(1, 'scan'), deleteConfirmText(1), 'Delete'))) return;
    deleteScans([scan.timestamp]);
    setDetail(null);
    setScreen('history');
    showToast('Deleted');
  }

  async function deleteOpenCheck(check: SavedCheck) {
    if (!(await ask(deleteConfirmTitle(1, check.kind === 'full' ? 'check' : 'scan'), deleteConfirmText(1), 'Delete'))) return;
    deleteChecks([checkKey(check)]);
    setOpenCheck(null);
    setScreen('history');
    showToast('Deleted');
  }

  // iPhone: swipe in from the left edge to go back (Home has nothing to go back to).
  const swipeBack = useEdgeSwipeBack(() => setScreen(parent()), screen !== 'scan' && !pickerOpen);

  // Android back: pages return to where they were opened from, other tabs return Home; on Home let the OS handle it.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (pickerOpen) {
        setPickerOpen(false);
        return true;
      }
      if (screen === 'scan') return false;
      setScreen(parent());
      return true;
    });
    return () => sub.remove();
  }, [screen, backTo, isPage, editedViaList, pickerOpen, assistantReturn, detailViaHistory]);

  if (!fontsLoaded) return null;

  const adapterReady = mode === 'simulator' || (mode === 'bluetooth' && selectedAdapter !== null) || (mode === 'wifi' && wifi !== null);
  const renewals = allDueItems(garage.vehicles);
  const serviceDue = active ? dueServices(entriesFor(service, active.id), parseKm(active.odometerKm)) : [];

  return (
    <View {...swipeBack} style={[styles.root, { backgroundColor: colors.paper }, { paddingTop: insets.top }]}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <View style={styles.body}>
        <Header onBack={isPage || (screen === 'assistant' && assistantReturn !== null) ? goBack : undefined} showBrand={screen === 'scan'} />
        {screen === 'scan' && (
          <ScanScreen
            onAskAi={(e) => askAboutCode(e, 'scan')}
            vehicleLabel={active ? vehicleLabel(active) : null}
            vehicleId={active ? active.registrationNumber || 'Add registration number' : ''}
            onVehiclePress={onVehiclePress}
            onRenewalPress={(id) => {
              const v = garage.vehicles.find((x) => x.id === id);
              if (v) openVehicleForm(v, 'scan', false);
            }}
            onOpenBattery={() => openPage('battery', 'scan')}
            renewals={renewals}
            serviceDue={visibleDue(serviceDue, dismissed)}
            onDismissService={dismissServiceDue}
            onServicePress={() => openPage('serviceLog', 'scan')}
            showFirstTip={shouldShowFirstTip(history.length > 0, tipDismissed)}
            onDismissTip={() => {
              setTipDismissed(true);
              saveTipDismissed().catch(() => {});
            }}
            onOpenHelp={() => openPage('help', 'scan')}
            nameVehicleOnRenewals={garage.vehicles.length > 1}
            profileName={firstName(profile)}
            result={latest}
            onViewResults={() => latest && openDetail(latest, null, 'scan')}
            scanning={scanning}
            status={status}
            scenario={scenario}
            onScenario={setScenario}
            onStart={() => start()}
            onStartDemo={startDemo}
            onOpenFullCheck={() => openPage('fullCheck', 'scan')}
            onOpenLive={() => openPage('live', 'scan')}
            adaptersSupported={ADAPTERS_SUPPORTED || WIFI_SUPPORTED}
            mode={mode}
            onMode={setMode}
            wifiAddress={wifiAddress}
            wifiValid={wifi !== null}
            onWifiAddress={changeWifiAddress}
            adapters={adapters}
            findingAdapters={findingAdapters}
            adapterError={adapterError}
            selectedAdapter={selectedAdapter}
            onFindAdapters={findAdapters}
            onSelectAdapter={setSelectedAdapter}
          />
        )}
        {screen === 'history' && (
          <HistoryScreen
            history={history}
            checks={checks}
            recordings={recordings}
            onShareRecording={shareRecording}
            vehicles={garage.vehicles}
            onOpen={(s) => openDetail(s, null, 'settings', true)}
            onOpenCheck={(c) => {
              setOpenCheck(c);
              openPage('checkDetail', 'settings');
            }}
            onDeleteMany={deleteEntries}
            onGoHome={() => setScreen('scan')}
          />
        )}
        {screen === 'detail' && (
          <ResultsScreen
            result={detail}
            error={detailError}
            onScanAgain={() => setScreen('scan')}
            demo={detailDemo}
            tracks={detail && !detailDemo ? codeTimeline(scansUpTo(history, detail)) : undefined}
            onClear={detail && detail === latest ? clear : undefined}
            onDelete={detail && !detailDemo ? () => deleteOpenScan(detail) : undefined}
            onShareReport={shareDiagnostics}
            onAskAi={detail && !detailDemo ? () => openAssistant(contextFromScan(detail), scanChatId(detail.timestamp), 'detail') : undefined}
          />
        )}
        {screen === 'library' && <LibraryScreen onAskAi={(e) => askAboutCode(e, 'library')} />}
        {screen === 'manageAi' && <ManageAiScreen />}
        {screen === 'chats' && <ChatsScreen history={history} onOpen={resumeChat} />}
        {screen === 'assistant' && <AssistantScreen
            context={assistantCtx}
            baseId={assistantBaseId}
            resumeId={assistantResumeId}
            starter={assistantStarter}
            onOpenChats={() => openPage('chats', 'assistant')}
          />}
        {screen === 'settings' && (
          <SettingsScreen
            profile={profile}
            garage={garage}
            activeLabel={active ? vehicleLabel(active) : null}
            onOpenProfile={() => openPage('profile', 'settings')}
            onOpenVehicles={() => openPage('vehicles', 'settings')}
            onOpenLibrary={() => openPage('library', 'settings')}
            onOpenManageAi={() => openPage('manageAi', 'settings')}
            onOpenService={() => openPage('serviceLog', 'settings')}
            onOpenHistory={() => openPage('history', 'settings')}
            onOpenDocuments={() => openPage('documents', 'settings')}
            onOpenBattery={() => openPage('battery', 'settings')}
            onOpenFullCheck={() => openPage('fullCheck', 'settings')}
            onOpenLive={() => openPage('live', 'settings')}
            onOpenModules={() => openPage('modules', 'settings')}
            onOpenBackup={() => openPage('backup', 'settings')}
            onOpenHelp={() => openPage('help', 'settings')}
            onOpenPrivacy={() => openPage('privacy', 'settings')}
            onOpenAbout={() => openPage('about', 'settings')}
            onEnableReminders={enableReminders}
            historyCount={history.length + checks.length}
            onShareReport={shareDiagnostics}
          />
        )}
        {screen === 'serviceLog' && (
          <ServiceScreen
            vehicle={active}
            entries={active ? entriesFor(service, active.id) : []}
            onAdd={addService}
            onRemove={removeService}
            onAddVehicle={() => openVehicleForm(newVehicle(), 'settings', false)}
          />
        )}
        {screen === 'documents' && (
          <DocumentsScreen
            vehicle={active}
            docs={docs}
            onAdd={addDocument}
            onRemove={removeDocument}
            onAddVehicle={() => openVehicleForm(newVehicle(), 'settings', false)}
          />
        )}
        {screen === 'battery' && <BatteryScreen ready={adapterReady} onRead={readVoltage} onGoHome={() => setScreen('scan')} />}
        {screen === 'checkDetail' && openCheck && (
          <CheckDetailScreen
            check={openCheck}
            lookup={lookupDtc}
            onShareFull={shareFullCheck}
            onShareModules={shareModules}
            onDelete={deleteOpenCheck}
            onClear={
              openCheck.kind === 'full' && latestFull && checkKey(latestFull) === checkKey(openCheck)
                ? async (selected, total) => {
                    const outcome = await clearCarCodes(selected, total);
                    if (outcome === 'cleared') {
                      setAutoRunFull(true);
                      openPage('fullCheck', 'settings');
                    } else if (outcome !== 'cancelled') showToast(outcome.error);
                  }
                : undefined
            }
          />
        )}
        {screen === 'fullCheck' && <FullCheckScreen ready={adapterReady} onRun={runFullCheckNow} onShare={shareFullCheck} onClear={clearCarCodes} autoRun={autoRunFull} onGoHome={() => setScreen('scan')} />}
        {screen === 'modules' && <ModulesScreen ready={adapterReady} onRun={runModulesScan} onShare={shareModules} lookup={lookupDtc} onGoHome={() => setScreen('scan')} />}
        {screen === 'live' && <LiveScreen ready={adapterReady} simulated={mode === 'simulator'} makeTransport={makeTransport} vehicle={active ? vehicleLabel(active) : null} onGoHome={() => setScreen('scan')} />}
        {screen === 'backup' && <BackupScreen onRestored={loadAll} />}
        {screen === 'help' && <HelpScreen appVersion={appJson.expo.version} onShareReport={shareDiagnostics} />}
        {screen === 'privacy' && (
          <PrivacyScreen
            onDeleted={() => {
              setWifiAddress(DEFAULT_WIFI);
              loadAll();
              setScreen('scan');
            }}
          />
        )}
        {screen === 'about' && <AboutScreen appVersion={appJson.expo.version} />}
        {screen === 'profile' && (
          <ProfileScreen
            profile={profile}
            onSave={(p) => {
              setProfile(p);
              saveProfile(p).catch(() => {});
            }}
          />
        )}
        {screen === 'vehicles' && (
          <VehiclesScreen
            garage={garage}
            onEdit={(v) => openVehicleForm(v, backTo, true)}
            onAdd={() => openVehicleForm(newVehicle(), backTo, true)}
            onMakeActive={(id) => commitGarage(setActive(garage, id))}
          />
        )}
        {screen === 'vehicle' && editing && (
          <VehicleScreen
            key={editing.id}
            vehicle={editing}
            onSave={saveVehicleForm}
            onDelete={garage.vehicles.some((v) => v.id === editing.id) ? () => deleteVehicle(editing) : undefined}
          />
        )}
      </View>
      <VehiclePicker
        visible={pickerOpen}
        garage={garage}
        onPick={(id) => {
          commitGarage(setActive(garage, id));
          setPickerOpen(false);
        }}
        onManage={() => {
          setPickerOpen(false);
          openPage('vehicles', 'scan');
        }}
        onClose={() => setPickerOpen(false)}
      />
      <Toast message={toast} />
      <BottomNav
        active={isPage ? backTo : (screen as Tab)}
        onChange={(t) => {
          // Opening the assistant from the bar starts the general chat; already there, do nothing so a
          // scan's chat is not swapped under its own messages.
          if (t === 'assistant') {
            if (screen !== 'assistant') openAssistant(NO_CONTEXT, GENERAL_CHAT_ID, null);
          } else {
            setScreen(t);
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  // Both platforms draw edge to edge; the top inset (status bar, notch or camera cutout) comes from
  // react-native-safe-area-context and is applied inline in AppContent.
  root: { flex: 1 },
  body: { flex: 1 },
});
