/** Turns battery voltage readings (engine off, idling, revved) into a plain-words verdict. All pure. */

export interface BatteryReadings {
  /** Engine off, the battery resting. */
  off: number | null;
  /** Engine idling. */
  idle: number | null;
  /** Engine held at about 2,000 rpm. */
  revved: number | null;
}

export const EMPTY_READINGS: BatteryReadings = { off: null, idle: null, revved: null };

export type BatteryLevel = 'ok' | 'watch' | 'problem';

export interface BatteryVerdict {
  level: BatteryLevel;
  headline: string;
  /** One sentence per thing measured, plus what to do. */
  advice: string[];
}

const volts = (v: number) => `${v.toFixed(1)} V`;

/** Rest voltage: a healthy battery sits at 12.4 V or more. */
function restPart(v: number): { level: BatteryLevel; text: string } {
  if (v >= 12.4) return { level: 'ok', text: `Resting at ${volts(v)}, which is healthy.` };
  if (v >= 12.0) return { level: 'watch', text: `Resting at ${volts(v)}, a little low. Drive for half an hour or charge it, then test again.` };
  return { level: 'problem', text: `Resting at ${volts(v)}, which is flat. Charge it, and if it will not hold a charge, replace it.` };
}

/** With the engine running, the alternator should push the voltage up to about 13.5 to 14.8 V. */
function chargePart(v: number): { level: BatteryLevel; text: string } {
  if (v > 15.2) return { level: 'problem', text: `Charging at ${volts(v)}, which is too high. Overcharging can ruin the battery, so have the charging system checked.` };
  if (v >= 13.5) return { level: 'ok', text: `Charging at ${volts(v)} with the engine running, which is normal.` };
  if (v >= 13.0) return { level: 'watch', text: `Charging at only ${volts(v)}. The charging system is weak, so get it checked soon.` };
  return {
    level: 'problem',
    text: `Charging at ${volts(v)}, so the battery is not being topped up. If the engine was running, check the alternator and belt before the battery runs flat. If it was not running, test again.`,
  };
}

const RANK: Record<BatteryLevel, number> = { ok: 0, watch: 1, problem: 2 };

const HEADLINE: Record<BatteryLevel, string> = {
  ok: 'Battery and charging look healthy',
  watch: 'Keep an eye on the battery',
  problem: 'Battery or charging problem',
};

/** The verdict for whatever readings exist; null when there are none. */
export function batteryVerdict(r: BatteryReadings): BatteryVerdict | null {
  const parts: { level: BatteryLevel; text: string }[] = [];
  if (r.off !== null) parts.push(restPart(r.off));
  // The higher of the two running readings is the one that shows what the alternator can do.
  const running = [r.idle, r.revved].filter((v): v is number => v !== null);
  if (running.length > 0) parts.push(chargePart(Math.max(...running)));
  if (parts.length === 0) return null;

  const level = parts.reduce<BatteryLevel>((worst, p) => (RANK[p.level] > RANK[worst] ? p.level : worst), 'ok');
  const advice = parts.map((p) => p.text);
  if (r.off === null) advice.push('Also take a reading with the engine off to judge the battery itself.');
  else if (running.length === 0) advice.push('Also take a reading with the engine running to check the charging.');
  return { level, headline: HEADLINE[level], advice };
}
