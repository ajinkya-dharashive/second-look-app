import { useEffect, useState } from 'react';
import { Animated, Easing, ScrollView, Text, View } from 'react-native';
import { Pressable } from './Pressable';
import { AdapterInfo } from '../ble/bleTransport';
import { SimScenario } from '../ble/simulatedTransport';
import { ConnMode } from '../ble/transport';
import { codeCount, DtcEntry } from '../dtc/dtcDatabase';
import { SCAN_STEPS, ScanStepId, stepInfo, stepState } from '../obd/scanSteps';
import { bySeverity } from '../obd/health';
import { describeExpiry, formatDate } from '../reminders/expiry';
import { dismissKey, ServiceDue } from '../service/serviceLog';
import { useReduceMotion } from './useReduceMotion';
import { VehicleDue } from '../storage/garage';
import { DtcModal } from './DtcModal';
import { ScanResult } from '../obd/scanner';
import { HealthCard } from './HealthCard';
import { Icon, IconName } from './icons';
import { Field } from './Field';
import { fonts, makeStyles, useTheme } from './theme';

/** Codes previewed on Home; more than this adds a "Show all" link to the full report. */
const PREVIEW_COUNT = 2;

function greeting(name: string): string {
  const h = new Date().getHours();
  const hello = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  return name ? `${hello}, ${name}` : hello;
}

function todayLabel(): string {
  return new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase();
}

function Metric({
  icon,
  label,
  value,
  unit,
  tint,
  fg,
}: {
  icon: IconName;
  label: string;
  value: number | null | undefined;
  unit: string;
  tint: string;
  fg: string;
}) {
  const styles = useStyles();
  return (
    <View style={styles.metric}>
      <View style={[styles.metricIcon, { backgroundColor: tint }]}>
        <Icon name={icon} size={22} color={fg} />
      </View>
      <View>
        <Text style={styles.metricLabel}>{label}</Text>
        <Text style={styles.metricValue}>
          {value === null || value === undefined ? '—' : value} <Text style={styles.metricUnit}>{value === null || value === undefined ? '' : unit}</Text>
        </Text>
      </View>
    </View>
  );
}

const SCENARIOS: { key: SimScenario; label: string }[] = [
  { key: 'twoCodes', label: '2 codes' },
  { key: 'multiFrame', label: '6 codes' },
  { key: 'noCodes', label: 'No codes' },
  { key: 'noData', label: 'NO DATA' },
  { key: 'dropsMidScan', label: 'Drops' },
  { key: 'initFails', label: 'Init fails' },
];

interface Props {
  scanning: boolean;
  /** Which check is running now; empty until the scan reports its first one. */
  status: ScanStepId | '';
  scenario: SimScenario;
  onScenario: (s: SimScenario) => void;
  onStart: () => void;
  /** Runs a sample scan with made-up codes, for trying the app without an adapter. */
  onStartDemo: () => void;
  /** Opens the Full check, which reads everything the car will report. */
  onOpenFullCheck: () => void;
  /** Opens the Live data screen. */
  onOpenLive: () => void;
  result: ScanResult | null;
  onViewResults: () => void;
  /** Taps on the vehicle chip: pick a vehicle, or add the first one. */
  onVehiclePress: () => void;
  onRenewalPress: (vehicleId: string) => void;
  onOpenLibrary: () => void;
  /** PUC / insurance that are expired or due within the reminder window, across every vehicle. */
  renewals: VehicleDue[];
  /** Name the vehicle on each renewal row (only useful when there is more than one). */
  nameVehicleOnRenewals: boolean;
  profileName: string;
  vehicleLabel: string | null;
  /** Chassis or engine number shown under the vehicle name; empty when neither is set. */
  vehicleId: string;
  adaptersSupported: boolean;
  mode: ConnMode;
  onMode: (m: ConnMode) => void;
  wifiAddress: string;
  wifiValid: boolean;
  onWifiAddress: (text: string) => void;
  adapters: AdapterInfo[];
  findingAdapters: boolean;
  adapterError: string | null;
  selectedAdapter: string | null;
  onFindAdapters: () => void;
  onSelectAdapter: (id: string) => void;
  onAskAi: (entry: DtcEntry) => void;
  /** Service jobs due or coming up for the active vehicle. */
  serviceDue: ServiceDue[];
  /** Hides one due row from Home (the Service log page still lists it). */
  onDismissService: (key: string) => void;
  onServicePress: () => void;
  /** A first-scan tip for someone who has not scanned yet; closing it keeps it closed. */
  showFirstTip: boolean;
  onDismissTip: () => void;
  onOpenHelp: () => void;
}

export function ScanScreen({
  scanning,
  status,
  scenario,
  onScenario,
  onStart,
  onStartDemo,
  onOpenFullCheck,
  onOpenLive,
  result,
  onViewResults,
  onVehiclePress,
  onRenewalPress,
  onOpenLibrary,
  renewals,
  nameVehicleOnRenewals,
  profileName,
  vehicleLabel,
  vehicleId,
  adaptersSupported,
  mode,
  onMode,
  wifiAddress,
  wifiValid,
  onWifiAddress,
  adapters,
  findingAdapters,
  adapterError,
  selectedAdapter,
  onFindAdapters,
  onSelectAdapter,
  onAskAi,
  serviceDue,
  onDismissService,
  onServicePress,
  showFirstTip,
  onDismissTip,
  onOpenHelp,
}: Props) {
  const styles = useStyles();
  const { colors, urgency, scheme } = useTheme();
  const needsAdapter = (mode === 'bluetooth' && !selectedAdapter) || (mode === 'wifi' && !wifiValid);
  const [selected, setSelected] = useState<DtcEntry | null>(null);
  const [progress] = useState(() => new Animated.Value(0));

  const reduceMotion = useReduceMotion();

  useEffect(() => {
    if (!scanning) return;
    // With Reduce Motion on, the bar sits still instead of sweeping across.
    if (reduceMotion) {
      progress.setValue(0.4);
      return;
    }
    progress.setValue(0);
    const loop = Animated.loop(
      Animated.timing(progress, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.ease), useNativeDriver: false }),
    );
    loop.start();
    return () => loop.stop();
  }, [scanning, progress, reduceMotion]);

  const barLeft = progress.interpolate({ inputRange: [0, 1], outputRange: ['-35%', '100%'] });

  return (
    <>
    <ScrollView contentContainerStyle={styles.scroll}>
      <View style={styles.page}>
        <Text style={styles.overline}>{todayLabel()}</Text>
        <Text style={styles.h1}>{greeting(profileName)}</Text>

        <Pressable onPress={onVehiclePress} accessibilityRole="button" style={styles.vehicleChip}>
          <View style={styles.vehicleIcon}>
            <Icon name="car" size={20} color={colors.lime} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.vehicleName}>{vehicleLabel ?? 'Add your vehicle'}</Text>
            <Text style={styles.vehicleId}>{vehicleId || 'Tap to add details'}</Text>
          </View>
          <Icon name="chevron" size={16} color={colors.muted} />
        </Pressable>

        <HealthCard result={result} onViewReport={onViewResults} />

        {showFirstTip && (
          <View style={styles.tip}>
            <View style={[styles.faultIcon, { backgroundColor: urgency.Informational.bg }]}>
              <Icon name="info" size={20} color={urgency.Informational.accent} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.faultTitle}>New here?</Text>
              <Text style={styles.faultSub}>
                Plug your OBD2 adapter into the diagnostic port, usually under the dashboard near your knees. Turn the ignition on, then choose your adapter below.
              </Text>
              <Pressable onPress={onOpenHelp} accessibilityRole="link" hitSlop={8}>
                <Text style={[styles.tipLink, { color: urgency.Informational.fg }]}>Which adapter works?</Text>
              </Pressable>
            </View>
            <Pressable onPress={onDismissTip} accessibilityRole="button" accessibilityLabel="Close tip" hitSlop={16}>
              <Icon name="close" size={16} color={colors.muted} />
            </Pressable>
          </View>
        )}

        {renewals.length > 0 && (
          <View style={styles.attention}>
            <View>
              <Text style={styles.overline}>RENEWALS</Text>
              <Text style={styles.h2}>Needs renewing</Text>
            </View>
            {renewals.map((r) => {
              const u = urgency[r.status === 'expired' ? 'Critical' : 'Moderate'];
              return (
                <Pressable key={`${r.vehicleId}-${r.kind}`} onPress={() => onRenewalPress(r.vehicleId)} accessibilityRole="button" style={styles.faultRow}>
                  <View style={[styles.faultIcon, { backgroundColor: u.bg }]}>
                    <Icon name="clock" size={20} color={u.accent} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.faultTitle}>{r.label}</Text>
                    <Text style={styles.faultSub}>
                      {nameVehicleOnRenewals && r.vehicle ? `${r.vehicle} · ` : ''}
                      {describeExpiry(r.days)} · {formatDate(r.iso)}
                    </Text>
                  </View>
                  <View style={[styles.pill, { backgroundColor: u.bg }]}>
                    <Text style={[styles.pillText, { color: u.fg }]}>{r.status === 'expired' ? 'EXPIRED' : 'DUE SOON'}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}

        {serviceDue.length > 0 && (
          <View style={styles.attention}>
            <View>
              <Text style={styles.overline}>SERVICE</Text>
              <Text style={styles.h2}>Service due</Text>
            </View>
            {serviceDue.map((d) => {
              const u = urgency[d.status === 'overdue' ? 'Critical' : 'Moderate'];
              return (
                <View key={d.entry.id} style={styles.faultRow}>
                  <Pressable onPress={onServicePress} accessibilityRole="button" style={styles.dueMain}>
                    <View style={[styles.faultIcon, { backgroundColor: u.bg }]}>
                      <Icon name="clock" size={20} color={u.accent} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.faultTitle}>{d.label}</Text>
                      <Text style={styles.faultSub}>{d.detail}</Text>
                    </View>
                    <View style={[styles.pill, { backgroundColor: u.bg }]}>
                      <Text style={[styles.pillText, { color: u.fg }]}>{d.status === 'overdue' ? 'OVERDUE' : 'DUE SOON'}</Text>
                    </View>
                  </Pressable>
                  <Pressable onPress={() => onDismissService(dismissKey(d))} accessibilityRole="button" accessibilityLabel="Dismiss reminder" hitSlop={16}>
                    <Icon name="close" size={16} color={colors.muted} />
                  </Pressable>
                </View>
              );
            })}
          </View>
        )}

        <View style={[styles.hero, scanning && styles.heroBusy]}>
          <View style={styles.heroHead}>
            <View style={styles.iconSquare}>
              <Icon name={scanning ? 'activity' : 'scan'} size={25} color={colors.lime} />
            </View>
            <View style={styles.connection}>
              <View style={[styles.dot, scanning && styles.dotLive]} />
              <Text style={styles.connectionText}>{scanning ? stepInfo(status).title : 'Ready to scan'}</Text>
            </View>
          </View>

          <Text style={styles.heroOverline}>{scanning ? 'DIAGNOSTIC IN PROGRESS' : 'QUICK SCAN'}</Text>
          <Text style={styles.heroTitle}>{scanning ? 'Checking your vehicle' : 'Know what your car knows.'}</Text>
          <Text style={styles.heroCopy}>
            {scanning
              ? 'This usually takes under a minute. Keep the scanner plugged in.'
              : 'Read stored fault codes and get a plain-English explanation and urgency for each.'}
          </Text>

          {scanning && (
            <View style={styles.steps} accessibilityLiveRegion="polite">
              {SCAN_STEPS.map((s, i) => {
                const st = stepState(s.id, status);
                return (
                  <View
                    key={s.id}
                    style={styles.stepRow}
                    accessible
                    accessibilityLabel={`Step ${i + 1} of ${SCAN_STEPS.length}: ${s.title}. ${st === 'done' ? 'Done' : st === 'current' ? s.detail : 'Waiting'}`}
                  >
                    <Text style={[styles.stepMark, st === 'waiting' && styles.stepDim]}>
                      {st === 'done' ? '✓' : st === 'current' ? '●' : '○'}
                    </Text>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.stepTitle, st === 'waiting' && styles.stepDim]}>{s.title}</Text>
                      {st === 'current' && <Text style={styles.stepDetail}>{s.detail}</Text>}
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {scanning && (
            <View style={styles.track}>
              <Animated.View style={[styles.bar, { left: barLeft }]} />
            </View>
          )}

          <Pressable
            accessibilityRole="button"
            onPress={onStart}
            disabled={scanning || needsAdapter}
            style={[styles.button, (scanning || needsAdapter) && styles.buttonBusy]}
          >
            <Text style={styles.buttonText}>
              {scanning ? 'Scanning…' : needsAdapter ? 'Choose an adapter below' : 'Start vehicle scan'}
            </Text>
          </Pressable>
          <Text style={styles.note}>Ignition on, engine can be off</Text>
          {!scanning && !needsAdapter && (
            <Pressable onPress={onOpenFullCheck} accessibilityRole="button" style={styles.demoLink}>
              <Text style={styles.demoLinkText}>Want everything? Run a Full check</Text>
            </Pressable>
          )}
          {!scanning && !needsAdapter && (
            <Pressable onPress={onOpenLive} accessibilityRole="button" style={styles.demoLink}>
              <Text style={styles.demoLinkText}>Watch live data</Text>
            </Pressable>
          )}
          {!scanning && (
            <Pressable onPress={onStartDemo} accessibilityRole="button" style={styles.demoLink}>
              <Text style={styles.demoLinkText}>No adapter yet? Try a demo scan</Text>
            </Pressable>
          )}
        </View>

        <View>
          <Text style={styles.overline}>LIVE DATA</Text>
          <Text style={styles.h2}>At a glance</Text>
        </View>
        <View style={styles.metrics}>
          <Metric icon="engine" label="ENGINE TEMP" value={result?.live.coolantC} unit="°C" tint={urgency.Informational.bg} fg={urgency.Informational.fg} />
          <Metric icon="gauge" label="ENGINE SPEED" value={result?.live.rpm} unit="RPM" tint={urgency.Moderate.bg} fg={urgency.Moderate.fg} />
          <Metric icon="activity" label="VEHICLE SPEED" value={result?.live.speedKmh} unit="km/h" tint="rgba(191,231,34,0.18)" fg={scheme === 'dark' ? colors.lime : '#789500'} />
        </View>

        {result && result.codes.length > 0 && (
          <View style={styles.attention}>
            <View style={styles.attentionHead}>
              <View>
                <Text style={styles.overline}>DIAGNOSTICS</Text>
                <Text style={styles.h2}>Needs attention</Text>
              </View>
              <View style={styles.count}>
                <Text style={styles.countText}>{result.codes.length} ACTIVE</Text>
              </View>
            </View>
            {bySeverity(result.codes)
              .slice(0, PREVIEW_COUNT)
              .map((c) => {
                const u = urgency[c.urgency];
                return (
                  <Pressable key={c.code} onPress={() => setSelected(c)} accessibilityRole="button" style={styles.faultRow}>
                    <View style={[styles.faultIcon, { backgroundColor: u.bg }]}>
                      <Icon name="warning" size={20} color={u.accent} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.faultCode, { color: u.fg }]}>{c.code}</Text>
                      <Text style={styles.faultTitle} numberOfLines={1}>
                        {c.short_description}
                      </Text>
                    </View>
                    <View style={[styles.pill, { backgroundColor: u.bg }]}>
                      <Text style={[styles.pillText, { color: u.fg }]}>{c.urgency.toUpperCase()}</Text>
                    </View>
                  </Pressable>
                );
              })}
            {result.codes.length > PREVIEW_COUNT && (
              <Pressable onPress={onViewResults} accessibilityRole="button">
                <Text style={styles.more}>Show all ›</Text>
              </Pressable>
            )}
          </View>
        )}

        <Pressable onPress={onOpenLibrary} accessibilityRole="button" style={styles.libraryCard}>
          <View style={styles.libraryIcon}>
            <Icon name="book" size={22} color={colors.lime} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.libraryTitle}>Code library</Text>
            <Text style={styles.librarySub}>
              Look up {codeCount().toLocaleString()} fault codes and what your dashboard lights mean
            </Text>
          </View>
          <Icon name="chevron" size={16} color={colors.muted} />
        </Pressable>

        <View style={styles.sim}>
          {adaptersSupported && (
            <View style={styles.chips}>
              {(['bluetooth', 'wifi', 'simulator'] as const).map((m) => (
                <Pressable hitSlop={2}
                  key={m}
                  onPress={() => onMode(m)}
                  disabled={scanning}
                  style={[styles.chip, mode === m && styles.chipOn]}
                >
                  <Text style={[styles.chipText, mode === m && styles.chipTextOn]}>
                    {m === 'bluetooth' ? 'Bluetooth' : m === 'wifi' ? 'WiFi' : 'Simulator'}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}

          {mode === 'simulator' ? (
            <>
              <Text style={styles.overline}>SIMULATOR</Text>
              <View style={styles.chips}>
                {SCENARIOS.map((s) => (
                  <Pressable hitSlop={2}
                    key={s.key}
                    onPress={() => onScenario(s.key)}
                    disabled={scanning}
                    style={[styles.chip, scenario === s.key && styles.chipOn]}
                  >
                    <Text style={[styles.chipText, scenario === s.key && styles.chipTextOn]}>{s.label}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : mode === 'wifi' ? (
            <>
              <Text style={styles.overline}>WIFI ADAPTER</Text>
              <Field
                label="ADAPTER ADDRESS"
                value={wifiAddress}
                onChangeText={onWifiAddress}
                placeholder="192.168.0.10:35000"
                autoCapitalize="none"
                autoCorrect={false}
                editable={!scanning}
                error={!wifiValid ? 'Enter an address like 192.168.0.10 or 192.168.0.10:35000' : undefined}
                mono
              />
              <Text style={styles.hint}>
                First join the adapter&apos;s WiFi network in your phone&apos;s settings. Your phone has no internet while connected to it.
              </Text>
            </>
          ) : (
            <>
              <Text style={styles.overline}>BLUETOOTH ADAPTER</Text>
              <Pressable onPress={onFindAdapters} disabled={scanning || findingAdapters} style={styles.findBtn}>
                <Text style={styles.lastText}>{findingAdapters ? 'Looking for devices…' : 'Find adapters'}</Text>
              </Pressable>
              {adapterError && <Text style={styles.errorText}>{adapterError}</Text>}
              {!findingAdapters && adapters.length === 0 && !adapterError && (
                <Text style={styles.hint}>Plug in the adapter, turn the ignition on, then tap Find adapters.</Text>
              )}
              {adapters.map((a) => (
                <Pressable
                  key={a.id}
                  onPress={() => onSelectAdapter(a.id)}
                  disabled={scanning}
                  style={[styles.lastRow, selectedAdapter === a.id && styles.rowOn]}
                >
                  <Text style={[styles.lastText, selectedAdapter === a.id && styles.onLime]}>{a.name}</Text>
                  <Text style={[styles.hint, selectedAdapter === a.id && styles.onLime]}>
                    {selectedAdapter === a.id ? 'Selected' : a.rssi === null ? '' : `${a.rssi} dBm`}
                  </Text>
                </Pressable>
              ))}
            </>
          )}
        </View>
      </View>
    </ScrollView>
    <DtcModal
      entry={selected}
      onClose={() => setSelected(null)}
      onAsk={(e) => {
        setSelected(null);
        onAskAi(e);
      }}
    />
    </>
  );
}

const useStyles = makeStyles((t) => {
  const c = t.colors;
  const card = { backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 18 } as const;
  return {
    scroll: { flexGrow: 1 },
    page: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 22, gap: 14 },
    overline: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1.4, color: c.muted },
    h1: { fontFamily: fonts.uiBold, fontSize: 30, letterSpacing: -1, color: c.text, marginBottom: 6 },

    hero: { backgroundColor: c.lime, borderRadius: 18, padding: 26, ...t.shadow },
    heroBusy: { backgroundColor: c.limeBusy },
    heroHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    iconSquare: { width: 46, height: 46, borderRadius: 11, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' },
    connection: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: c.onLime },
    dotLive: { boxShadow: '0 0 0 5px rgba(23,25,21,0.12)' },
    connectionText: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.9, textTransform: 'uppercase', color: c.onLime },
    heroOverline: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1.4, color: '#626b37', marginTop: 34 },
    heroTitle: { fontFamily: fonts.uiBold, fontSize: 28, lineHeight: 32, letterSpacing: -1, color: c.onLime, marginTop: 7, maxWidth: 280 },
    heroCopy: { fontFamily: fonts.ui, fontSize: 15, lineHeight: 24, color: '#555b35', marginTop: 12, maxWidth: 300 },
    steps: { marginTop: 18, gap: 10 },
    stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    stepMark: { width: 16, fontFamily: fonts.uiBold, fontSize: 15, lineHeight: 23, color: c.onLime },
    stepTitle: { fontFamily: fonts.uiBold, fontSize: 16, lineHeight: 23, color: c.onLime },
    stepDetail: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21, color: '#555b35', marginTop: 2 },
    stepDim: { opacity: 0.45 },
    track: { height: 4, borderRadius: 2, backgroundColor: 'rgba(23,25,21,0.15)', overflow: 'hidden', marginTop: 24 },
    bar: { position: 'absolute', width: '35%', height: 4, borderRadius: 2, backgroundColor: c.onLime },
    button: { backgroundColor: '#171915', borderRadius: 11, minHeight: 50, alignItems: 'center', justifyContent: 'center', marginTop: 24 },
    buttonBusy: { opacity: 0.8 },
    buttonText: { fontFamily: fonts.uiBold, fontSize: 16, color: '#fbfaf5' },
    note: { fontFamily: fonts.ui, fontSize: 12, color: '#69703d', textAlign: 'center', marginTop: 11 },

    lastRow: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 16 },
    lastText: { fontFamily: fonts.uiBold, fontSize: 15, color: c.text },
    onLime: { color: c.onLime },
    h2: { fontFamily: fonts.uiBold, fontSize: 21, letterSpacing: -0.7, color: c.text },
    libraryCard: { ...card, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, ...t.shadow },
    libraryIcon: { width: 44, height: 44, borderRadius: 11, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' },
    libraryTitle: { fontFamily: fonts.uiBold, fontSize: 17, color: c.text },
    librarySub: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21, color: c.muted, marginTop: 2 },
    vehicleChip: { ...card, flexDirection: 'row', alignItems: 'center', gap: 11, borderRadius: 12, padding: 8, paddingRight: 12 },
    vehicleIcon: { width: 38, height: 34, borderRadius: 9, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' },
    dueMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
    vehicleName: { fontFamily: fonts.uiBold, fontSize: 14, color: c.text },
    vehicleId: { fontFamily: fonts.mono, fontSize: 12, color: c.muted, marginTop: 2 },

    metrics: { gap: 10 },
    metric: { ...card, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, ...t.shadow },
    metricIcon: { width: 42, height: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    metricLabel: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1.2, color: c.muted },
    metricValue: { fontFamily: fonts.uiBold, fontSize: 21, letterSpacing: -0.8, color: c.text, marginTop: 2 },
    metricUnit: { fontFamily: fonts.ui, fontSize: 12, letterSpacing: 0, color: c.muted },

    attention: { ...card, padding: 16, gap: 10, ...t.shadow },
    tip: { ...card, padding: 16, flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    demoLink: { minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
    demoLinkText: { fontFamily: fonts.uiBold, fontSize: 15, color: '#171915', textDecorationLine: 'underline' },
    tipLink: { fontFamily: fonts.uiBold, fontSize: 14, minHeight: 20 },
    attentionHead: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 4 },
    count: { backgroundColor: t.urgency.Critical.bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
    countText: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.8, color: t.urgency.Critical.fg },
    faultRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.raised, borderRadius: 12, padding: 12 },
    faultIcon: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    faultCode: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1 },
    faultTitle: { fontFamily: fonts.uiBold, fontSize: 15, color: c.text, marginTop: 2 },
    faultSub: { fontFamily: fonts.ui, fontSize: 12, color: c.muted, marginTop: 2 },
    pill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
    pillText: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 0.8 },
    more: { fontFamily: fonts.uiBold, fontSize: 14, color: c.text, textAlign: 'center', paddingTop: 2 },

    findBtn: { borderColor: c.text, borderWidth: 1, borderRadius: 11, minHeight: 46, alignItems: 'center', justifyContent: 'center' },
    rowOn: { borderColor: c.lime, backgroundColor: c.lime },
    hint: { fontFamily: fonts.ui, fontSize: 12, lineHeight: 19, color: c.muted },
    errorText: { fontFamily: fonts.ui, fontSize: 14, color: c.danger },

    sim: { marginTop: 10, gap: 10, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 16 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: { borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7, minHeight: 44, justifyContent: 'center' },
    chipOn: { backgroundColor: c.lime, borderColor: c.lime },
    chipText: { fontFamily: fonts.mono, fontSize: 12, color: c.text },
    chipTextOn: { color: c.onLime },
  };
});