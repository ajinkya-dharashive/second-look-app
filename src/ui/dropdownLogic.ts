export interface DropdownOption {
  id: string;
  label: string;
}

/** What the trigger says: the "all" label, the one chosen option, or a count. */
export function dropdownSummary(options: DropdownOption[], value: string[], allLabel: string): string {
  const chosen = options.filter((o) => value.includes(o.id));
  if (chosen.length === 0) return allLabel;
  if (chosen.length === 1) return chosen[0].label;
  return `${chosen.length} selected`;
}

/** Toggles one id in a list, keeping the order of `options`. Single mode swaps instead of adding. */
export function nextValue(options: DropdownOption[], value: string[], id: string, single: boolean): string[] {
  if (single) return value.includes(id) ? [] : [id];
  const has = value.includes(id);
  return options.filter((o) => (o.id === id ? !has : value.includes(o.id))).map((o) => o.id);
}
