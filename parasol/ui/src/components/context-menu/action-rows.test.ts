import { describe, expect, it } from 'vitest'
import { ActionRegistry } from '../../actions'
import { actionRows, runRow, type Within } from './action-rows'

/** Actions that read their target from outside, as an app's do (they take no arguments). */
function setup() {
	let target: string | null = null
	const ran: string[] = []
	const actions = new ActionRegistry().register(
		{ id: 'db.rename', label: 'Rename…', group: 'Database', run: () => void ran.push(`rename ${target}`), enabled: () => target !== 'locked' },
		{ id: 'db.toggle', label: 'Show or hide', labelNow: () => `Hide ${target ?? 'all'}`, group: 'Database', run: () => {} },
		{ id: 'db.delete', label: 'Delete…', group: 'Danger', run: () => void ran.push(`delete ${target}`) },
	)
	const on =
		(t: string): Within =>
		(fn) => {
			const before = target
			target = t
			try {
				return fn()
			} finally {
				target = before
			}
		}
	return { actions, ran, on, target: () => target }
}

describe('actionRows', () => {
	it('lists the ids in order, a separator for each "-"', () => {
		const { actions } = setup()
		const rows = actionRows(actions, ['db.rename', '-', 'db.delete'])
		expect(rows.map((r) => ('separator' in r ? '-' : r.action.id))).toEqual(['db.rename', '-', 'db.delete'])
	})
	it('drops separators at the ends and doubled ones (an id that is not registered)', () => {
		const { actions } = setup()
		const rows = actionRows(actions, ['-', 'db.rename', '-', 'nope', '-', 'db.delete', '-'])
		expect(rows.map((r) => ('separator' in r ? '-' : r.action.id))).toEqual(['db.rename', '-', 'db.delete'])
	})
	it('without ids, every action that is not hidden, a separator between groups', () => {
		const { actions } = setup()
		const rows = actionRows(actions)
		expect(rows.map((r) => ('separator' in r ? '-' : r.action.id))).toEqual(['db.rename', 'db.toggle', '-', 'db.delete'])
	})
	it('checks and names each row with the menu’s subject in place, then puts it back', () => {
		const s = setup()
		const rows = actionRows(s.actions, ['db.rename', 'db.toggle'], s.on('locked'))
		expect(rows).toMatchObject([{ enabled: false }, { label: 'Hide locked' }])
		expect(s.target()).toBeNull()
		expect(actionRows(s.actions, ['db.rename'], s.on('tasks'))).toMatchObject([{ enabled: true }])
	})
	it('runs the action picked on the menu’s subject', () => {
		const s = setup()
		expect(runRow(s.actions, 'db.delete', s.on('tasks'))).toBe(true)
		expect(runRow(s.actions, 'db.rename', s.on('locked'))).toBe(false)
		expect(s.ran).toEqual(['delete tasks'])
		expect(s.target()).toBeNull()
	})
})
