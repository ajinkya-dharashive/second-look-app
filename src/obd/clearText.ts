/** The words in the "Clear codes?" and "Delete?" questions. Pure, so they can be tested and shared by every screen. */

const codesList = (codes: readonly string[]) => codes.join(', ');

const WARNING =
  'This turns the check-engine light off and erases the snapshot the car saved. If the problem is still there, the light comes back. It also restarts the car’s own health tests, so a PUC test may not pass until you have driven for a while. Only clear codes once the problem is fixed.';

/**
 * The question before the car's codes are cleared. A car can only clear all of its codes at once, so when the owner
 * ticked only some, the text says plainly that the rest go too.
 */
export function clearConfirmText(selected: readonly string[], total: number): string {
  const lead = selected.length === 1 ? `You chose ${codesList(selected)}.` : `You chose ${selected.length} codes: ${codesList(selected)}.`;
  const rest = total - selected.length;
  const partial = rest > 0 ? ` The car can only clear all its codes at once, so the other ${rest} ${rest === 1 ? 'code' : 'codes'} will be cleared too.` : '';
  return `${lead}${partial} ${WARNING}`;
}

/** The question before saved items are removed from the phone. */
export function deleteConfirmText(count: number, what: string = 'entry'): string {
  const noun = count === 1 ? what : what === 'entry' ? 'entries' : `${what}s`;
  return `This removes ${count === 1 ? 'it' : `${count} ${noun}`} from this phone only. It cannot be undone.`;
}

export function deleteConfirmTitle(count: number, what: string = 'entry'): string {
  if (count === 1) return `Delete this ${what}?`;
  return `Delete ${count} ${what === 'entry' ? 'entries' : `${what}s`}?`;
}
