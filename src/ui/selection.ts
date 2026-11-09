/** Small helpers for "tick items, then act on them" lists. Pure, so the select-all logic is written and tested once. */

export type Selection = ReadonlySet<string>;

export const emptySelection: Selection = new Set<string>();

/** The same selection with `id` ticked if it was not, unticked if it was. */
export function toggle(selection: Selection, id: string): Selection {
  const next = new Set(selection);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

/** Every id ticked. */
export function selectAll(ids: readonly string[]): Selection {
  return new Set(ids);
}

/** Nothing ticked. */
export function deselectAll(): Selection {
  return new Set<string>();
}

/** True when there is at least one id and all of them are ticked. */
export function allSelected(ids: readonly string[], selection: Selection): boolean {
  return ids.length > 0 && ids.every((id) => selection.has(id));
}

/** Only the ticked ids that are still in `ids`, so a list that shrank (a filter, a delete) never keeps ghosts. */
export function pruneSelection(ids: readonly string[], selection: Selection): Selection {
  const keep = new Set(ids);
  return new Set([...selection].filter((id) => keep.has(id)));
}

/** "Select all" when something is unticked, "Deselect all" when everything is ticked. */
export function toggleAll(ids: readonly string[], selection: Selection): Selection {
  return allSelected(ids, selection) ? deselectAll() : selectAll(ids);
}
