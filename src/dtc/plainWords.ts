/**
 * Turns the technical wording of imported fault-code text into everyday words. Pure and dependency-free,
 * because the database build script (run by Node) imports this file directly.
 */

// Order matters: longer phrases first, so "NTC thermistor" is handled before "thermistor" on its own.
const GLOSSARY: readonly (readonly [RegExp, string])[] = [
  [/\bNTC thermistor\b/g, 'temperature-sensing part'],
  [/\bthermistor\b/g, 'temperature-sensing part'],
  [/\bNTC sensor\b/g, 'temperature sensor'],
  [/\ban NTC\b/g, 'a temperature-sensing part'],
  [/\bNTC\b/g, 'temperature-sensing part'],
  [/\bCAN\/LIN\b/g, 'data network'],
  [/\bCAN bus\b/g, 'data network'],
  [/\b(?:vehicle |CAN )?data bus\b/g, 'data network'],
  [/\bCAN\b/g, 'data network'],
  [/\bLIN\b/g, 'data network'],
  [/\bDC\/DC\b/g, 'voltage converter'],
  [/\bDC\/AC\b/g, 'power inverter'],
  [/\bA\/C\b/g, 'air conditioning'],
  [/\bHVAC\b/g, 'heating and cooling'],
  [/\bECM\b/g, 'engine computer'],
  [/\bECU\b/g, 'control computer'],
  [/\bPCM\b/g, 'engine computer'],
  [/\bTCM\b/g, 'gearbox computer'],
  [/\bBCM\b/g, 'body computer'],
  [/\bBMS\b/g, 'battery controller'],
  [/\bABS\b/g, 'anti-lock brakes'],
  [/\bESC\b/g, 'stability control'],
  [/\bESP\b/g, 'stability control'],
  [/\bEPB\b/g, 'electric parking brake'],
  [/\bSRS\b/g, 'airbag system'],
  [/\bADAS\b/g, 'driver-assist system'],
  [/\bMIL\b/g, 'check engine light'],
  [/\bOBD\b/g, 'self-check system'],
  [/\bCARB\b/g, 'California emissions rules'],
  [/\bEGR\b/g, 'exhaust recirculation'],
  [/\bEVAP\b/g, 'fuel vapour'],
  [/\bDPF\b/g, 'diesel soot filter'],
  [/\bGPF\b/g, 'petrol soot filter'],
  [/\bSCR\b/g, 'exhaust cleaning'],
  [/\bDEF\b/g, 'diesel exhaust fluid'],
  [/\bEGT\b/g, 'exhaust temperature'],
  [/\bPCV\b/g, 'crankcase ventilation'],
  [/\bPWM\b/g, 'pulsed'],
  [/\bMAF\b/g, 'air flow sensor'],
  [/\bMAP\b/g, 'air pressure sensor'],
  [/\bO2\b/g, 'oxygen'],
  [/\bPHEV\b/g, 'plug-in hybrid'],
  [/\bEVSE\b/g, 'charging station'],
  [/\bHVIL\b/g, 'high-voltage safety loop'],
  [/\bHV\b/g, 'high-voltage'],
  [/\bEV\b/g, 'electric vehicle'],
  [/\bAWD\b/g, 'all-wheel drive'],
  [/\bPTO\b/g, 'power take-off'],
  [/\bCVT\b/g, 'continuously variable gearbox'],
  [/\bDCT\b/g, 'dual-clutch gearbox'],
  [/\bGM\b/g, 'General Motors'],
  [/\bVW\b/g, 'Volkswagen'],
  [/\bFCA\b/g, 'Fiat Chrysler'],
];

// Capital-letter names a driver already knows from the car itself (engine sizes, models, fuels).
const KNOWN = new Set([
  'V6', 'V8', 'V10', 'V12', 'TDI', 'CDTI', 'L5P', 'LML', 'LBZ', 'LLY', 'LMM', 'DPS6', 'LPG', 'CNG', 'CO2', 'II', 'III', 'IV', 'USA', 'EU', 'UK',
]);

const ABBREVIATION = /\b[A-Z][A-Z0-9]{1,5}\b/g;
const TROUBLE_CODE = /^[PBCU][0-3][0-9A-F]{3}$/;

export function plainWords(text: string): string {
  let out = text;
  for (const [pattern, plain] of GLOSSARY) out = out.replace(pattern, plain);
  return out
    .replace(/\b(engine computer|gearbox computer|control computer)(?:\/\1)+/g, '$1')
    .replace(/\bthe the\b/g, 'the')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/** Abbreviations still in the text after the glossary, so the app can say the wording is technical. */
export function leftoverJargon(text: string): string[] {
  const found = new Set<string>();
  for (const m of text.match(ABBREVIATION) ?? []) {
    if (!TROUBLE_CODE.test(m) && !KNOWN.has(m)) found.add(m);
  }
  return [...found];
}

/** Whole sentences up to `max` characters; always keeps the first sentence, even if it is long. */
export function shorten(text: string, max: number): string {
  const sentences = text.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g)?.map((s) => s.trim()) ?? [text];
  let out = '';
  for (const s of sentences) {
    const next = out ? `${out} ${s}` : s;
    if (out && next.length > max) break;
    out = next;
  }
  return out;
}
