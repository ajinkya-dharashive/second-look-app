import type { DtcEntry, Urgency } from '../dtc/dtcDatabase';
import { ENGINE_ADDRESSES, TRIM_WARN } from './fullCheck';
import { makeOfCheck } from './brandProfile';
import { isSafetyModule, modulesWithFaults, moduleTitle, splitFaults } from './modulesReport';
import type { FullCheckResult } from './fullScan';
import { bySeverity, healthScore, verdict, VerdictLevel } from './health';

export type FindingLevel = 'stop' | 'careful' | 'note' | 'good';

export interface Finding {
  id: string;
  level: FindingLevel;
  title: string;
  why: string;
  action: string;
  /** Fault codes this finding is about. Tapping one opens its explanation. */
  related: string[];
}

export interface FullVerdict {
  level: VerdictLevel;
  headline: string;
  advice: string;
  score: number;
  findings: Finding[];
}

const URGENCY_LEVEL: Record<Urgency, FindingLevel> = { Critical: 'stop', Moderate: 'careful', Low: 'note', Informational: 'note' };
const LEVEL_RANK: Record<FindingLevel, number> = { stop: 0, careful: 1, note: 2, good: 3 };
/** How much a finding that is not about a code takes off the score, on top of the code penalties. */
const EXTRA_PENALTY: Record<FindingLevel, number> = { stop: 0, careful: 8, note: 3, good: 0 };
const SCORE_CAP: Record<VerdictLevel, number> = { stop: 40, careful: 80, ok: 100 };

const ESTIMATE = 'This is an estimate, not a mechanic’s opinion.';

// Thresholds, in everyday units.
export const COOLANT_HOT = 105;
export const COOLANT_VERY_HOT = 115;
export const COOLANT_COLD = 70;
export const BATTERY_OFF_LOW = 12.0;
export const BATTERY_ON_LOW = 13.2;
export const BATTERY_ON_HIGH = 14.8;

const inRange = (code: string, from: string, to: string) => code >= from && code <= to;

interface CommonCause {
  id: string;
  title: string;
  why: string;
  action: string;
  /** True for a code that belongs to this group. */
  has(code: string): boolean;
  /** How many matching codes it takes. One is enough when the fuel mixture is also far from zero (`withTrim`). */
  min: number;
  withTrim?: boolean;
  /** Never lower than this. */
  floor?: FindingLevel;
}

/** Well-known groups of codes that usually come from one cause, so the owner sees one finding instead of several. */
export const COMMON_CAUSES: readonly CommonCause[] = [
  {
    id: 'misfire',
    title: 'The engine is misfiring',
    why: 'Several misfire codes (P030x), or a misfire with a fuel mixture far from normal, usually point to one cause: worn spark plugs or coils, or air or fuel not getting in as it should.',
    action: 'Have the spark plugs, ignition coils and fuel system checked soon. Avoid hard driving while it shakes, a misfire can damage the exhaust cleaner (catalytic converter).',
    has: (c) => /^P030[0-9A-C]$/.test(c),
    min: 2,
    withTrim: true,
    floor: 'careful',
  },
  {
    id: 'lean',
    title: 'The engine is getting too much air or too little fuel',
    why: 'Lean-mixture codes (P0171, P0174), sometimes with an air-flow sensor (MAF) code, usually mean an air leak after the air-flow sensor, a dirty air-flow sensor, or weak fuel delivery.',
    action: 'Check for cracked air hoses and a dirty air-flow sensor first, then fuel pressure.',
    has: (c) => c === 'P0171' || c === 'P0174' || inRange(c, 'P0100', 'P0104'),
    min: 2,
  },
  {
    id: 'rich',
    title: 'The engine is getting too much fuel',
    why: 'Rich-mixture codes (P0172, P0175) usually come from a leaking injector, a faulty exhaust sensor or a dirty air filter.',
    action: 'Check the air filter and exhaust sensors, then the injectors.',
    has: (c) => c === 'P0172' || c === 'P0175',
    min: 2,
  },
  {
    id: 'catalyst',
    title: 'The exhaust cleaner or its sensors have a problem',
    why: 'A catalytic converter code (P0420, P0430) together with oxygen sensor codes often means a sensor fault rather than a worn converter.',
    action: 'Have the oxygen sensors checked before replacing the converter, which is expensive.',
    has: (c) => c === 'P0420' || c === 'P0430' || inRange(c, 'P0130', 'P0167'),
    min: 2,
  },
  {
    id: 'evap',
    title: 'The fuel tank vapour system is leaking',
    why: 'Several fuel vapour (EVAP) codes usually come from one loose or worn fuel cap, hose or valve.',
    action: 'Tighten or replace the fuel cap first. If the codes return, have the vapour hoses and purge valve checked.',
    has: (c) => inRange(c, 'P0440', 'P0457'),
    min: 2,
  },
  {
    id: 'o2',
    title: 'Several exhaust sensors report trouble',
    why: 'Multiple oxygen sensor codes together can come from an exhaust leak, a wiring fault or a blown fuse, not from every sensor failing at once.',
    action: 'Look for exhaust leaks and check the sensor fuse and wiring before buying sensors.',
    has: (c) => inRange(c, 'P0130', 'P0167'),
    min: 2,
  },
  {
    id: 'crank',
    title: 'The engine position sensors disagree',
    why: 'Crankshaft and camshaft sensor codes together can mean a stretched timing chain or belt, or a wiring problem. The engine may stall or not start.',
    action: 'Get this checked soon. Do not ignore it if the engine stalls.',
    has: (c) => inRange(c, 'P0335', 'P0349') || inRange(c, 'P0016', 'P0019'),
    min: 2,
    floor: 'careful',
  },
  {
    id: 'charging',
    title: 'The charging system may be failing',
    why: 'Charging and system-voltage codes usually point to a weak battery, a worn alternator or loose battery terminals.',
    action: 'Have the battery and alternator tested. A failing alternator can leave you stranded.',
    has: (c) => inRange(c, 'P0560', 'P0563') || inRange(c, 'P0620', 'P0626'),
    min: 1,
    floor: 'careful',
  },
  {
    id: 'comms',
    title: 'The car’s computers are not talking to each other',
    why: 'Several communication codes (U-codes) usually come from low battery voltage, a loose connector or a wiring fault, not from many separate failures.',
    action: 'Check the battery and its terminals first, then have the wiring and connectors checked.',
    has: (c) => c.startsWith('U'),
    min: 2,
  },
  {
    id: 'throttle',
    title: 'The throttle or accelerator sensors have a problem',
    why: 'Several throttle and pedal sensor codes together often mean a dirty throttle body or one faulty connector. The car may feel hesitant or go into limp mode.',
    action: 'Have the throttle body cleaned and the sensors and wiring checked.',
    has: (c) => inRange(c, 'P0120', 'P0124') || inRange(c, 'P0220', 'P0229') || c === 'P2135',
    min: 2,
    floor: 'careful',
  },
  {
    id: 'coolant',
    title: 'The engine temperature system has a problem',
    why: 'Temperature sensor and thermostat codes together usually mean a stuck thermostat or a bad coolant sensor.',
    action: 'Have the thermostat and coolant sensor checked, and keep an eye on the temperature gauge.',
    has: (c) => inRange(c, 'P0115', 'P0119') || c === 'P0125' || c === 'P0128',
    min: 2,
  },
  {
    id: 'egr',
    title: 'The exhaust recycling (EGR) system has a problem',
    why: 'Several EGR codes usually come from a clogged or sticking EGR valve or its passages.',
    action: 'Have the EGR valve cleaned or checked.',
    has: (c) => inRange(c, 'P0400', 'P0409'),
    min: 2,
  },
];

const reading = (r: FullCheckResult, pid: number): number | null => r.live.find((l) => l.pid === pid)?.value ?? null;

function farTrims(r: FullCheckResult): { value: number; name: string }[] {
  return r.live.filter((l) => l.pid >= 0x06 && l.pid <= 0x09 && Math.abs(l.value) >= TRIM_WARN).map((l) => ({ value: l.value, name: l.standard }));
}

// Readiness tests that only apply to one kind of engine, and ones that do not matter for a pollution test.
const PETROL_ONLY = new Set(['Catalyst', 'Heated catalyst', 'Evaporative system (EVAP)', 'Secondary air system', 'Oxygen sensor', 'Oxygen sensor heater']);
const DIESEL_ONLY = new Set(['NMHC catalyst', 'NOx / SCR aftertreatment', 'Boost pressure', 'Exhaust gas sensor', 'PM filter']);
const NOT_FOR_PUC = new Set(['A/C refrigerant', '(reserved)']);

function incompleteMonitors(r: FullCheckResult): { total: number; notReady: string[] } {
  const s = r.status;
  if (!s) return { total: 0, notReady: [] };
  const wrongKind = s.diesel ? PETROL_ONLY : DIESEL_ONLY;
  const applies = s.monitors.filter((m) => !NOT_FOR_PUC.has(m.standard) && !wrongKind.has(m.standard));
  return { total: applies.length, notReady: applies.filter((m) => !m.ready).map((m) => m.name.toLowerCase()) };
}

/** Saved and permanent codes, each once. These are the codes the verdict is based on, as in the quick scan. */
function activeCodes(r: FullCheckResult): DtcEntry[] {
  const seen = new Set<string>();
  return [...r.stored, ...r.permanent].filter((e) => {
    if (seen.has(e.code)) return false;
    seen.add(e.code);
    return true;
  });
}

function worstLevel(list: DtcEntry[], floor?: FindingLevel): FindingLevel {
  let level: FindingLevel = 'note';
  for (const e of list) if (LEVEL_RANK[URGENCY_LEVEL[e.urgency]] < LEVEL_RANK[level]) level = URGENCY_LEVEL[e.urgency];
  if (floor && LEVEL_RANK[floor] < LEVEL_RANK[level]) level = floor;
  return level;
}

function codeFindings(r: FullCheckResult, codes: DtcEntry[]): Finding[] {
  const out: Finding[] = [];
  const trims = farTrims(r).length > 0;
  const used = new Set<string>();
  for (const g of COMMON_CAUSES) {
    const members = codes.filter((e) => g.has(e.code) && !used.has(e.code));
    if (members.length >= g.min || (g.withTrim && trims && members.length >= 1)) {
      members.forEach((e) => used.add(e.code));
      out.push({
        id: `group:${g.id}`,
        level: worstLevel(members, g.floor),
        title: g.title,
        why: g.why,
        action: g.action,
        related: members.map((e) => e.code),
      });
    }
  }
  for (const e of bySeverity(codes)) {
    if (used.has(e.code)) continue;
    const level = e.do_not_drive ? 'stop' : URGENCY_LEVEL[e.urgency];
    const fallback = level === 'stop' ? 'Get this checked before driving further.' : level === 'careful' ? 'Get this checked this week.' : 'Mention it at your next service.';
    out.push({
      id: `code:${e.code}`,
      level,
      title: `${e.code}: ${e.short_description}`,
      why: e.explanation,
      action: e.fix_steps?.[0] ?? fallback,
      related: [e.code],
    });
  }
  return out;
}

/**
 * Problems kept by the car's other computers. One finding for each computer that has a problem happening now (brakes, airbags,
 * steering, engine and gearbox make the answer "drive carefully"; the rest are only a note), and one short note for the older
 * records the computers still remember. Never "stop": a code alone does not say how serious it is.
 */
function moduleFindings(r: FullCheckResult): Finding[] {
  const m = r.modules;
  if (!m) return r.modulesNote ? [{ id: 'modules-unread', level: 'note', title: 'The car’s other computers were not read', why: r.modulesNote, action: 'Run the check again if you want them included.', related: [] }] : [];
  if (!m.scannable) {
    return [{ id: 'modules-unread', level: 'note', title: 'The car’s other computers were not checked', why: 'This car’s other computers talk in an older way that a plug-in Bluetooth scanner usually cannot reach.', action: 'A workshop tool can read them if you have warning lights.', related: [] }];
  }
  const out: Finding[] = [];
  const make = makeOfCheck(r);
  let older = 0;
  for (const u of modulesWithFaults(m)) {
    const { now, older: old } = splitFaults(u);
    older += old.length;
    if (now.length === 0) continue;
    const name = moduleTitle(u, make);
    const safety = isSafetyModule(u, make);
    out.push({
      id: `module:${u.requestId}`,
      level: safety ? 'careful' : 'note',
      title: `${name}: ${now.length === 1 ? 'a problem is' : `${now.length} problems are`} happening now`,
      why: safety
        ? `This computer is reporting ${now.length === 1 ? 'a problem' : 'problems'} right now. It is part of how the car drives, brakes or protects you, so it is worth having looked at.`
        : `This computer is reporting ${now.length === 1 ? 'a problem' : 'problems'} right now. It is usually not about safety, but it can mean something is not working properly.`,
      action: safety ? 'Have it checked this week. Mention that the car’s own computer reports it.' : 'Mention it to a workshop at your next visit.',
      related: now.slice(0, 8).map((d) => d.sae),
    });
  }
  if (older > 0) {
    out.push({
      id: 'modules-older',
      level: 'note',
      title: `${older} older saved problem${older === 1 ? '' : 's'} in the car’s other computers`,
      why: 'Computers remember problems that happened before and are not happening now. Low battery voltage or a loose wire often leaves records like this in several computers at once.',
      action: 'If you notice warning lights or odd behaviour, show this report to a workshop. Otherwise there is nothing to do.',
      related: [],
    });
  }
  return out;
}

function conditionFindings(r: FullCheckResult, codes: DtcEntry[]): Finding[] {
  const out: Finding[] = [...moduleFindings(r)];

  // Other computers answered but the engine's did not: the codes, self-tests and readings below are missing, not clean.
  if (r.responders.length > 0 && !r.responders.some((a) => ENGINE_ADDRESSES.includes(a))) {
    out.push({
      id: 'engine-silent',
      level: 'careful',
      title: 'The engine computer did not answer',
      why: 'Only other computers (such as the gearbox) replied, so the engine’s fault codes, self-tests and sensor readings could not be read. This result is incomplete, not an all-clear.',
      action: 'Switch the ignition on (the engine can stay off), wait a few seconds, then run the check again.',
      related: [],
    });
  }

  if (r.status?.milOn && codes.length === 0) {
    out.push({
      id: 'mil-no-codes',
      level: 'careful',
      title: 'Check-engine light is on, but no problems are saved',
      why: 'The light is on but the car lists no saved problems. The codes may have been erased recently, which also resets the car’s own tests. Permanent codes would normally still show, until the repair is confirmed.',
      action: 'Drive normally for a few days and scan again. If the light stays on, have a workshop read it with a full scan tool.',
      related: [],
    });
  }

  if (r.permanent.length > 0) {
    out.push({
      id: 'permanent',
      level: 'careful',
      title: 'Problems that stay until the repair is confirmed',
      why: 'Permanent codes cannot be erased with a scanner. The car removes them only after it tests and sees the repair worked. Until then the car will fail a pollution (PUC) test.',
      action: 'Fix the cause, then drive normally so the car can re-check itself. Erasing codes will not help.',
      related: r.permanent.map((e) => e.code),
    });
  }

  if (codes.length === 0 && r.pending.length > 0) {
    out.push({
      id: 'pending-only',
      level: 'note',
      title: 'Possible problems, not confirmed yet',
      why: 'The car noticed something once but has not seen it again, so nothing is saved yet. It may come back.',
      action: 'Keep an eye on it. If the check-engine light comes on, get it checked.',
      related: r.pending.map((e) => e.code),
    });
  }

  const mon = incompleteMonitors(r);
  if (mon.notReady.length > 0) {
    out.push({
      id: 'readiness',
      level: 'note',
      title: `${mon.notReady.length} of ${mon.total} of the car’s own tests are not finished`,
      why: `Still to finish: ${mon.notReady.join(', ')}. This is normal after the battery was disconnected or codes were erased. It matters if you are about to take a pollution (PUC) test.`,
      action: 'Drive normally for a few days, including some highway driving, before the PUC test.',
      related: [],
    });
  }

  const trims = farTrims(r);
  if (trims.length > 0) {
    const adding = trims.some((t) => t.value > 0);
    const list = trims.map((t) => `${t.name} ${t.value}%`).join(', ');
    out.push({
      id: 'fuel-trim',
      level: 'careful',
      title: adding ? 'The engine is adding a lot of fuel' : 'The engine is cutting a lot of fuel',
      why: adding
        ? `The car is adding extra fuel to make up for something (${list}). Usual causes are an air leak, weak fuel delivery or a dirty air-flow sensor.`
        : `The car is cutting fuel to make up for something (${list}). Usual causes are a leaking injector, a faulty exhaust sensor or a dirty air filter.`,
      action: 'Have it checked within a week or two. Left alone it wastes fuel and can harm the exhaust cleaner.',
      related: [],
    });
  }

  const coolant = reading(r, 0x05);
  const rpm = reading(r, 0x0c);
  const load = reading(r, 0x04);
  const thermostatCode = codes.some((e) => e.code === 'P0128');
  if (coolant !== null && coolant >= COOLANT_VERY_HOT) {
    out.push({
      id: 'coolant-hot',
      level: 'stop',
      title: 'The engine is overheating',
      why: `The engine temperature reads ${coolant} °C, which is dangerously high. Driving on can wreck the engine.`,
      action: 'Switch off safely and let it cool. Do not open the cap while hot. Check the coolant level and get it checked before driving.',
      related: [],
    });
  } else if (coolant !== null && coolant >= COOLANT_HOT) {
    out.push({
      id: 'coolant-hot',
      level: 'careful',
      title: 'The engine is running hot',
      why: `The engine temperature reads ${coolant} °C, which is higher than normal.`,
      action: 'Watch the temperature gauge, and have the coolant level, fan and thermostat checked soon.',
      related: [],
    });
  } else if (thermostatCode || (coolant !== null && coolant < COOLANT_COLD && rpm !== null && rpm > 0 && load !== null && load > 25)) {
    out.push({
      id: 'coolant-cold',
      level: 'note',
      title: 'The engine may not be warming up properly',
      why: 'The engine is not reaching its normal running temperature, or the car says so. A thermostat stuck open is the usual cause. It uses more fuel and wears the engine faster.',
      action: 'Mention it to a workshop at your next service. If this was a short trip on a cold morning, it can be normal.',
      related: thermostatCode ? ['P0128'] : [],
    });
  }

  const volts = r.batteryVolts;
  if (volts !== null && rpm !== null) {
    if (rpm <= 300 && volts < BATTERY_OFF_LOW) {
      out.push({
        id: 'battery',
        level: 'careful',
        title: 'The battery is low',
        why: `With the engine off, the battery reads ${volts} V. A healthy battery reads about 12.4 to 12.7 V.`,
        action: 'Have the battery tested. If it is old, it may need replacing soon.',
        related: [],
      });
    } else if (rpm > 300 && (volts < BATTERY_ON_LOW || volts > BATTERY_ON_HIGH)) {
      out.push({
        id: 'battery',
        level: 'careful',
        title: volts < BATTERY_ON_LOW ? 'The battery is not charging well' : 'The battery is charging too hard',
        why: `With the engine running, the system reads ${volts} V. It should be about 13.2 to 14.8 V. The alternator or battery may be at fault.`,
        action: 'Have the alternator and battery tested soon, before you are stranded.',
        related: [],
      });
    }
  }

  const failed = r.mode06?.tests?.filter((t) => t.pass === false) ?? [];
  if (failed.length > 0) {
    out.push({
      id: 'mode06',
      level: 'note',
      title: `${failed.length} of the car’s detailed self-tests failed`,
      why: 'The car’s own detailed tests found a reading outside its limits. This can be an early sign of a fault that has no code yet.',
      action: 'Show this report to a mechanic at your next service.',
      related: [],
    });
  }

  return out;
}

/**
 * One plain answer for a whole Full check. The code part comes from `verdict()` and `healthScore()`, the same as the quick scan,
 * so the two never disagree; the other readings can only make the answer more careful, never less. An estimate.
 */
export function fullVerdict(r: FullCheckResult): FullVerdict {
  const codes = activeCodes(r);
  const base = verdict(codes);
  const findings = [...codeFindings(r, codes), ...conditionFindings(r, codes)];

  if (findings.length === 0) {
    findings.push({
      id: 'all-good',
      level: 'good',
      title: 'Nothing worrying was found',
      why: 'No saved problems, and the readings the car gave look normal.',
      action: 'Nothing to do right now.',
      related: [],
    });
  }
  findings.sort((a, b) => LEVEL_RANK[a.level] - LEVEL_RANK[b.level]);

  // Readings can raise the answer, never lower it. A Critical code that is only pending is not confirmed, but still rules out "safe".
  const worst = findings[0].level;
  const pendingCritical = r.pending.some((e) => e.urgency === 'Critical');
  let level: VerdictLevel = base.level;
  if (worst === 'stop') level = 'stop';
  else if (level === 'ok' && (worst === 'careful' || pendingCritical)) level = 'careful';

  let headline = base.headline;
  let advice = base.advice;
  if (level !== base.level) {
    const first = findings[0];
    if (level === 'stop') {
      headline = 'Stop driving if you can';
      advice = `${first.title}. Switch off somewhere safe and get the car checked before driving further. ${ESTIMATE}`;
    } else {
      headline = 'Drive carefully to a workshop';
      advice = `Something needs attention soon. Short, gentle trips are usually fine, but get it checked this week. ${ESTIMATE}`;
    }
  } else if (level === 'ok' && codes.length === 0 && worst === 'note') {
    advice = `No problems are saved. A few small things are worth knowing, see below. ${ESTIMATE}`;
  }

  if (level !== 'stop' && findings.some((f) => f.id === 'engine-silent')) {
    headline = 'Not fully checked';
    advice = `The engine computer did not answer, so this is not an all-clear. Switch the ignition on and run the check again. ${ESTIMATE}`;
  }

  // Codes already cost points through healthScore(); only findings that are not about a code add more.
  const extra = findings.filter((f) => !f.id.startsWith('code:') && !f.id.startsWith('group:')).reduce((n, f) => n + EXTRA_PENALTY[f.level], 0);
  const score = Math.max(0, Math.min(healthScore(codes) - extra, SCORE_CAP[level]));

  return { level, headline, advice, score, findings };
}
