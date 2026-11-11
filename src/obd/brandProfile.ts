import { decodeVin } from '../vehicle/vinDecode';

/**
 * What we know about naming a make's control units. A profile holds the names that go with the data-set name a computer
 * reports about itself, and the address ranges worth scanning. Only the VW group is filled in, from a real scan of a
 * Skoda Octavia. The other makes use the generic behaviour until a scan or a public list gives us their names:
 * add rows to `roles`, with `source` saying which (`scan` = confirmed on a car, `list` = from a public list, not yet confirmed).
 */
export type BrandId = 'vwGroup' | 'tata' | 'mg' | 'suzuki' | 'toyota' | 'honda' | 'hyundai' | 'generic';

export interface RoleRule {
  /** Matched against the data-set name the computer reports (identifier F19E). */
  dataSet: RegExp;
  plain: string;
  source: 'scan' | 'list';
}

export interface BrandProfile {
  id: BrandId;
  label: string;
  /** Makes, as the VIN lookup prints them, lower case. */
  makes: readonly string[];
  roles: readonly RoleRule[];
  /**
   * The request address of a computer and what it does, for makes that keep a fixed layout (the VW group's MQB platform).
   * Used only for a car of this make, because the same address means something else on another make.
   */
  addresses?: Readonly<Record<string, { plain: string; source: 'scan' | 'list' }>>;
  /** Request address ranges for the quick scan, [from, to] inclusive. Falls back to the usual ranges. */
  scanRanges?: readonly (readonly [number, number])[];
}

/** The ranges car makers use most: 7E0 to 7E7, 700 to 71F, 740 to 77F and 7F0 to 7F7. */
export const DEFAULT_SCAN_RANGES: readonly (readonly [number, number])[] = [
  [0x7e0, 0x7e7],
  [0x700, 0x71f],
  [0x740, 0x77f],
  [0x7f0, 0x7f7],
];

const scan = (dataSet: RegExp, plain: string): RoleRule => ({ dataSet, plain, source: 'scan' });

export const PROFILES: readonly BrandProfile[] = [
  {
    id: 'vwGroup',
    label: 'Volkswagen group (Skoda, Volkswagen, Audi, Seat)',
    makes: ['skoda', 'volkswagen', 'audi', 'seat', 'cupra'],
    roles: [
      scan(/^EV_ECM/, 'Engine computer'),
      scan(/^EV_TCM/, 'Gearbox computer'),
      scan(/^EV_Gatew/, 'CAN gateway'),
      scan(/^EV_Brake/, 'Brakes (ABS and stability control)'),
      scan(/^EV_SteerAssis/, 'Power steering'),
      scan(/^EV_BCM/, 'Onboard supply and body control'),
      scan(/^EV_DashBoard/, 'Instrument cluster (dashboard)'),
      scan(/^EV_Airba/, 'Airbags (SRS)'),
      scan(/^EV_ACClima/, 'Air conditioning and heating'),
      scan(/^EV_DCUDrive/, 'Driver door electronics'),
      scan(/^EV_DCUPasse/, 'Front passenger door electronics'),
      scan(/^EV_SeatMemor/, 'Seat memory'),
      scan(/^EV_HeadlRegul/, 'Headlight levelling'),
      scan(/^EV_MU/, 'Radio and infotainment'),
      scan(/^EV_EPH/, 'Parking assistant'),
      scan(/^EV_SMLS/, 'Steering column electronics'),
    ],
    // Confirmed on a 2014 Skoda Octavia (MQB), and in line with the VW group's usual address layout.
    addresses: {
      '710': { plain: 'CAN gateway', source: 'scan' },
      '712': { plain: 'Power steering', source: 'scan' },
      '713': { plain: 'Brakes (ABS and stability control)', source: 'scan' },
      '714': { plain: 'Instrument cluster (dashboard)', source: 'scan' },
      '715': { plain: 'Airbags (SRS)', source: 'scan' },
      '70A': { plain: 'Parking assistant', source: 'scan' },
      '70C': { plain: 'Steering column electronics', source: 'scan' },
      '70E': { plain: 'Onboard supply and body control', source: 'scan' },
      '746': { plain: 'Air conditioning and heating', source: 'scan' },
      '74A': { plain: 'Driver door electronics', source: 'scan' },
      '74B': { plain: 'Front passenger door electronics', source: 'scan' },
      '74C': { plain: 'Seat memory', source: 'scan' },
      '754': { plain: 'Headlight levelling', source: 'scan' },
      '773': { plain: 'Radio and infotainment', source: 'scan' },
    },
  },
  // Not filled in yet: no scan or list has given us their names. They get the generic behaviour.
  { id: 'tata', label: 'Tata', makes: ['tata', 'tata motors'], roles: [] },
  { id: 'mg', label: 'MG', makes: ['mg', 'mg motor', 'morris garages'], roles: [] },
  { id: 'suzuki', label: 'Suzuki (Maruti Suzuki)', makes: ['suzuki', 'maruti suzuki', 'maruti'], roles: [] },
  { id: 'toyota', label: 'Toyota', makes: ['toyota', 'lexus'], roles: [] },
  { id: 'honda', label: 'Honda', makes: ['honda', 'acura'], roles: [] },
  { id: 'hyundai', label: 'Hyundai (Hyundai, Kia)', makes: ['hyundai', 'kia', 'genesis'], roles: [] },
];

export const GENERIC_PROFILE: BrandProfile = { id: 'generic', label: 'Other makes', makes: [], roles: [] };

/** The profile for a make as the VIN lookup prints it ("Maruti Suzuki"); the generic one for a make we do not know. */
export function profileFor(make: string | null | undefined): BrandProfile {
  const key = (make ?? '').trim().toLowerCase();
  return (key && PROFILES.find((p) => p.makes.includes(key))) || GENERIC_PROFILE;
}

/** The make of a finished check, from its VIN. Null when there is none. */
export function makeOfCheck(r: { vin: string | null; vinInfo?: { make: string | null } }): string | null {
  return r.vinInfo?.make ?? decodeVin(r.vin)?.make ?? null;
}

/**
 * What a computer does, in plain words, from its data-set name. The make's own profile is tried first, then every other
 * profile, because a data-set name such as "EV_DashBoard..." says what it is whichever make's VIN we decoded.
 */
export function roleFromDataSet(dataSet: string | null | undefined, make?: string | null): RoleRule | null {
  if (!dataSet) return null;
  const own = profileFor(make);
  for (const p of [own, ...PROFILES.filter((x) => x !== own)]) {
    const hit = p.roles.find((r) => r.dataSet.test(dataSet));
    if (hit) return hit;
  }
  return null;
}

/**
 * A rough job for a computer that did not name itself, from the letters of its fault codes: C is chassis (brakes, steering,
 * suspension), B is body (doors, lights, comfort), P is powertrain. U codes are about the network and appear on every
 * computer, so they say nothing. Null when the codes disagree or there are none.
 */
export function guessRoleFromCodes(codes: readonly string[]): string | null {
  const letters = new Set(codes.map((c) => c[0]).filter((l) => l === 'C' || l === 'B' || l === 'P'));
  if (letters.size !== 1) return null;
  const [only] = [...letters];
  return only === 'C' ? 'Chassis computer (guessed from its codes)' : only === 'B' ? 'Body computer (guessed from its codes)' : 'Powertrain computer (guessed from its codes)';
}

/** What a computer does from its request address, only for a make whose profile has a fixed layout. Null otherwise. */
export function roleFromAddress(requestId: string, make?: string | null): string | null {
  const profile = profileFor(make);
  return profile.addresses?.[requestId.toUpperCase()]?.plain ?? null;
}

/**
 * Standard industry abbreviations in the name a computer reports ("BCM", "IPC", "ABS", "SRS"), in plain words. These are the
 * same on every make, so no make is needed. Matched as whole words of the name, so "ESC" is brakes but "ESCAPE" is not.
 */
const ABBREVIATIONS: readonly [readonly string[], string][] = [
  [['ECM', 'EMS', 'DME', 'DDE'], 'Engine computer'],
  [['TCM', 'TCU', 'TCM', 'AGS'], 'Gearbox computer'],
  [['ABS', 'ESC', 'ESP', 'VSA', 'VDC'], 'Brakes (ABS and stability control)'],
  [['SRS', 'AIRBAG'], 'Airbags (SRS)'],
  [['EPS', 'PSS'], 'Power steering'],
  [['BCM'], 'Body control'],
  [['IPC', 'KOMBI', 'CLUSTER', 'MFD', 'METER'], 'Instrument cluster (dashboard)'],
  [['HVAC', 'CLIMATRONIC', 'AHLS'], 'Air conditioning and heating'],
  [['PDC', 'PARKHILFE'], 'Parking assistant'],
  [['IMMO', 'IMMOBILIZER', 'IMMOBILISER'], 'Immobiliser'],
  [['HU', 'INFOTAINMENT'], 'Radio and infotainment'],
  [['GW', 'GATEWAY'], 'CAN gateway'],
  [['SMK', 'KEYLESS'], 'Smart key'],
];

export function roleFromAbbreviation(name: string | null | undefined): string | null {
  if (!name) return null;
  const words = new Set(name.toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean));
  return ABBREVIATIONS.find(([keys]) => keys.some((k) => words.has(k)))?.[1] ?? null;
}
