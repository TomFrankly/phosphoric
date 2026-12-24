/**
 * Row actions for ListPane (a star, an archive): the small buttons at a row's end.
 *
 * A ListPane row is an option in a listbox, and an option can't hold a button: a screen reader reads
 * an option as one line of text, so a button inside it can't be reached as a button, and each one
 * would be a Tab stop in a list that is one Tab stop (axe nested-interactive). So the list
 * keeps its listbox and the actions live outside the row's content:
 *  - the pointer clicks them at the row's end (drawn hidden from assistive tech, not focusable);
 *  - the keyboard runs them on the selected row with each action's key (`keys`, as in the action
 *    registry: 'S', 'Mod+Backspace'), from the list or from its search field (a key with no ⌘ /
 *    Ctrl / Alt only from the list, so typing in the field still types);
 *  - the row says which keys it has (aria-keyshortcuts, and the actions' names with their keys
 *    as its description), and each action's tooltip shows its key.
 */
import { inField, matchesKey } from '../actions'

export type RowAction = {
	/** Stable within the row, such as `star`. */
	id: string
	/** What it does now: "Star", or "Remove the star" while starred (rule 94). */
	label: string
	/** An icon name. */
	icon: string
	/** On, for an action that is a state (a star): drawn pressed. */
	pressed?: boolean
	/** Its key on the selected row, such as 'S' or 'Mod+Backspace'. Without one, the pointer only. */
	keys?: string
	run: () => void
}

/** The action a key press runs on the selected row, if any. */
export function rowActionForKey(actions: readonly RowAction[], event: KeyboardEvent): RowAction | undefined {
	const bare = !(event.metaKey || event.ctrlKey || event.altKey)
	if (bare && inField(event.target)) return undefined
	return actions.find((a) => a.keys && matchesKey(a.keys, event))
}

/** The row's description for assistive tech: "Star (S), Archive (E)"; undefined when it has no keyed actions. */
export function rowActionsDescription(actions: readonly RowAction[], format: (binding: string) => string): string | undefined {
	const keyed = actions.filter((a) => a.keys)
	return keyed.length ? keyed.map((a) => `${a.label} (${format(a.keys!)})`).join(', ') : undefined
}
