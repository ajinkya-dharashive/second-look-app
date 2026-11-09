import type { DtcEntry } from './dtcDatabase';

/**
 * Generic, safe next steps for codes from the open list, which have no fix data of their own.
 * Used only when the title makes the area clear. Never gives a cost, never says "do not drive", and always
 * points the owner to a workshop (diy is always 'professional').
 */
export interface DerivedGuidance {
  fix_steps: string[];
  diy: 'professional';
}

const SCAN = 'A workshop with a scan tool can read live data and find the exact fault.';

const RULES: { test: RegExp; steps: string[] }[] = [
  { test: /airbag|squib|restraint|seat ?belt|pretensioner/i, steps: ['Do not ignore this. The airbag system may not work in a crash.', 'Have the airbag and seat belt system checked soon.', SCAN] },
  { test: /\b(abs|brake|wheel speed|traction|stability)\b/i, steps: ['Drive gently and leave extra distance. Braking or stability help may be reduced.', 'Check the brake fluid level.', 'Have the brake system checked soon.'] },
  { test: /power steering|steering/i, steps: ['Expect the steering to feel heavy or odd.', 'Have the steering system checked soon.'] },
  { test: /misfire/i, steps: ['Have the spark plugs and ignition parts checked.', SCAN] },
  { test: /oxygen sensor|\bo2 sensor|air.fuel (ratio )?sensor|lambda/i, steps: ['Get the oxygen sensor circuit checked.', SCAN] },
  { test: /catalyst|catalytic/i, steps: ['Get the exhaust and catalytic converter checked.', SCAN] },
  { test: /evap|vapou?r|purge/i, steps: ['Tighten the fuel cap and clear the code.', 'If it returns, have the fuel vapour system checked for leaks.'] },
  { test: /\begr\b|exhaust gas recirculation/i, steps: ['Get the exhaust gas recirculation (EGR) system checked.', SCAN] },
  { test: /throttle|accelerator pedal/i, steps: ['Get the throttle and pedal sensors checked.', SCAN] },
  { test: /injector/i, steps: ['Get the fuel injector circuit checked.', SCAN] },
  { test: /ignition coil|spark plug/i, steps: ['Get the ignition coil and spark plug checked.', SCAN] },
  { test: /transmission|gear|shift|clutch/i, steps: ['Avoid hard driving and heavy loads.', 'Have the gearbox checked at a workshop.', SCAN] },
  { test: /lost communication|communication|network|can bus|\bbus\b|no signal/i, steps: ['Check the battery terminals are tight.', 'Get the wiring and control units on the car network checked.', SCAN] },
  { test: /battery|system voltage|charging|generator/i, steps: ['Check the battery terminals are tight and clean.', 'Have the battery and charging system tested.'] },
  { test: /coolant|thermostat|cooling/i, steps: ['Check the coolant level when the engine is cold.', 'Get the cooling system checked.'] },
  { test: /\bsensor\b/i, steps: ['Get the sensor and its wiring checked.', SCAN] },
  { test: /circuit|solenoid|valve|actuator/i, steps: ['Get the wiring and the part this code names checked.', SCAN] },
];

/** Returns guidance only when the title matches a rule. Otherwise null, and the entry simply shows none. */
export function deriveGuidance(entry: Pick<DtcEntry, 'short_description'>): DerivedGuidance | null {
  const title = entry.short_description;
  for (const r of RULES) if (r.test.test(title)) return { fix_steps: r.steps, diy: 'professional' };
  return null;
}

/** Adds derived guidance to an imported entry that has none of its own. Everything else is returned unchanged. */
export function withDerivedGuidance(entry: DtcEntry): DtcEntry {
  if (entry.source !== 'imported' || entry.fix_steps?.length) return entry;
  const d = deriveGuidance(entry);
  return d ? { ...entry, fix_steps: d.fix_steps, diy: d.diy } : entry;
}

/** True when the steps shown were worked out by rules from the code's category, not written for this code. */
export function isGeneralGuidance(entry: DtcEntry): boolean {
  return entry.source === 'imported' && !!entry.fix_steps?.length;
}
