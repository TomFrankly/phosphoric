/**
 * The rows ContextMenu.Actions draws, worked out without a component (and tested on their own):
 * which actions, in order, with separators, each with the name it shows now and whether it can run.
 *
 * `within` runs each check (and later the action) with what the menu is for in place: a menu opened
 * on one database's sidebar row says "this one" to the registry's actions, which take no arguments
 * and read their target from the app. Unset, the checks run as they are.
 */
import { labelOf, type Action, type ActionRegistry } from '../../actions'

/** Runs `fn` with the menu's subject in place (the app's target), and gives back what it returns. */
export type Within = <T>(fn: () => T) => T

export type ActionRow = { action: Action; label: string; enabled: boolean } | { separator: true }

const plain: Within = (fn) => fn()

export function actionRows(actions: ActionRegistry, ids?: readonly string[], within: Within = plain): ActionRow[] {
	const row = (action: Action): ActionRow => within(() => ({ action, label: labelOf(action), enabled: actions.isEnabled(action) }))
	const out: ActionRow[] = []
	if (ids) {
		for (const id of ids) {
			if (id === '-') out.push({ separator: true })
			else {
				const action = actions.get(id)
				if (action) out.push(row(action))
			}
		}
	} else {
		let group: string | undefined
		for (const action of actions.list().filter((a) => !a.hidden)) {
			if (out.length && action.group !== group) out.push({ separator: true })
			group = action.group
			out.push(row(action))
		}
	}
	// No separator at either end, and never two in a row (an id list's action that isn't registered).
	const tidy: ActionRow[] = []
	for (const r of out) if (!('separator' in r) || (tidy.length && !('separator' in tidy[tidy.length - 1]))) tidy.push(r)
	if (tidy.length && 'separator' in tidy[tidy.length - 1]) tidy.pop()
	return tidy
}

/** Runs one action of the menu, with its subject in place. True when it ran. */
export const runRow = (actions: ActionRegistry, id: string, within: Within = plain): boolean => within(() => actions.run(id))
