import { leftoverJargon, plainWords, shorten } from './plainWords';

/**
 * Maps one OBDex entry (https://github.com/foerbsnavi/OBDex, CC0) to a row of the app's code table.
 * Used only by scripts/build-dtc-db.mjs and the tests; the app itself reads the finished database.
 */

export type Urgency = 'Critical' | 'Moderate' | 'Low' | 'Informational';

export interface ObdexEntry {
  code: string;
  category: string;
  title: { en: string };
  description: { en: string };
  common_causes?: { likelihood?: string; label: { en: string } }[];
  flags?: { mil?: boolean; emissions_relevant?: boolean; limp_mode_possible?: boolean; drive_cycle_required?: boolean };
  reviewed?: string;
}

export interface DtcRow {
  code: string;
  short_description: string;
  explanation: string;
  likely_causes: string[];
  urgency: Urgency;
  category: string;
  /** 'curated' = written by hand for this app; 'imported' = from the open database. */
  source: 'curated' | 'imported';
  /** 1 when the urgency was worked out by rules, not decided by a person. */
  estimated: 0 | 1;
  /** 1 when the open database's own reviewers had checked this entry. */
  reviewed: 0 | 1;
  /** 1 when no unexplained abbreviation is left in the wording. */
  plain: 0 | 1;
}

const EXPLANATION_MAX = 320;
const MAX_CAUSES = 4;
const LIKELIHOOD_ORDER: Record<string, number> = { high: 0, medium: 1, low: 2 };

// Faults that can stop the engine, damage it, or affect the brakes, steering, gearbox or airbags. The list
// follows how the hand-written entries in dtc_codes.json are rated, including the sensors that watch them.
const CRITICAL = new RegExp(
  [
    'misfire', 'oil pressure', 'overheat', 'over temperature', 'overboost',
    'injector', 'ignition coil', 'fuel pump', 'fuel (rail )?pressure', 'fuel rail',
    'crankshaft', 'camshaft position', 'throttle (actuator|position)', '(cooling )?fan \\d? ?control',
    'gear ratio', 'incorrect ratio', 'shift (malfunction|error)', 'transmission fluid temperature', 'power relay',
    'brake (system|pressure|fluid|hydraulic)', 'airbag', 'squib', 'restraint',
    'power steering', 'steering (assist|lock)', 'thermal runaway', 'high.voltage (isolation|interlock)',
  ].join('|'),
  'i',
);
// Mostly about emissions, so the car still drives normally.
// Wording in the description that marks a safety problem even when the title does not say so.
const SAFETY_TEXT = /safety.critical|airbag|pretensioner|will not start|may not start|engine (will|may) (stall|shut)|loss of (braking|steering)|thermal runaway/i;
const EMISSIONS_ONLY = /evap|vapou?r|purge|vent|fuel cap|gas cap|catalyst|secondary air|heater/i;

/**
 * Rules for codes nobody has rated. They lean cautious: unclear means Moderate, never Low, because a
 * wrong "this is fine" is worse than a wrong "get this looked at".
 */
export function estimateUrgency(title: string, flags: ObdexEntry['flags'] = {}, description = ''): Urgency {
  if (CRITICAL.test(title) || SAFETY_TEXT.test(description)) return 'Critical';
  if (/\breserved\b/i.test(title)) return 'Informational';
  if (flags.emissions_relevant && !flags.limp_mode_possible && EMISSIONS_ONLY.test(title)) return 'Low';
  return 'Moderate';
}

const THIN_EXPLANATION =
  "The car's computer has flagged a problem here, but there are no more details for this code yet. A mechanic can read exactly what failed.";

/** Drops the repeated title and the empty "has detected this fault condition" sentence some entries start with. */
export function cleanDescription(title: string, description: string): string {
  let d = description.trim();
  const prefix = `${title.trim()}:`;
  if (d.toLowerCase().startsWith(prefix.toLowerCase())) d = d.slice(prefix.length).trim();
  d = d.replace(/^the control module has detected this fault condition\.?\s*/i, '');
  return d ? d[0].toUpperCase() + d.slice(1) : THIN_EXPLANATION;
}

const capitalise = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

export function mapObdex(e: ObdexEntry): DtcRow {
  const causes = [...(e.common_causes ?? [])]
    .sort((a, b) => (LIKELIHOOD_ORDER[a.likelihood ?? ''] ?? 3) - (LIKELIHOOD_ORDER[b.likelihood ?? ''] ?? 3))
    .slice(0, MAX_CAUSES)
    .map((c) => plainWords(c.label.en));
  const title = plainWords(e.title.en);
  const explanation = shorten(plainWords(cleanDescription(e.title.en, e.description.en)), EXPLANATION_MAX);
  return {
    code: e.code.toUpperCase(),
    short_description: title,
    explanation,
    likely_causes: causes,
    urgency: estimateUrgency(e.title.en, e.flags, e.description.en),
    category: capitalise(e.category),
    source: 'imported',
    estimated: 1,
    reviewed: e.reviewed ? 1 : 0,
    plain: leftoverJargon([title, explanation, ...causes].join(' ')).length === 0 ? 1 : 0,
  };
}
