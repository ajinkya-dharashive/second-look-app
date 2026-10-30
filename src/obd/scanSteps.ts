/** The checks a scan runs, in order, worded for someone who has never heard of OBD. */
export type ScanStepId = 'connect' | 'wake' | 'codes' | 'live';

export interface ScanStep {
  id: ScanStepId;
  /** Short heading shown while this check runs. */
  title: string;
  /** One plain sentence on what is happening and why. */
  detail: string;
}

export const SCAN_STEPS: readonly ScanStep[] = [
  { id: 'connect', title: 'Connecting to your scanner', detail: 'Finding the small device plugged into your car.' },
  { id: 'wake', title: "Waking up the car's computer", detail: "Saying hello so the car knows we want to talk to it." },
  { id: 'codes', title: 'Looking for problems', detail: 'Asking the car whether it has noticed anything wrong.' },
  { id: 'live', title: 'Checking how the engine is doing', detail: 'Reading engine speed, engine heat and driving speed right now.' },
];

export type StepState = 'done' | 'current' | 'waiting';

/** Where a step stands while `current` is running. With no current step yet, the first one is. */
export function stepState(id: ScanStepId, current: ScanStepId | ''): StepState {
  const now = current === '' ? 0 : SCAN_STEPS.findIndex((s) => s.id === current);
  const mine = SCAN_STEPS.findIndex((s) => s.id === id);
  if (mine < now) return 'done';
  return mine === now ? 'current' : 'waiting';
}

export function stepInfo(id: ScanStepId | ''): ScanStep {
  return SCAN_STEPS.find((s) => s.id === id) ?? SCAN_STEPS[0];
}
