// settingsActions: every Settings page as a palette action, after the things you can run.
import { describe, expect, it, vi } from 'vitest'
import { search } from '../palette-search'
import { settingsActions } from './settings-actions'

const pages = [
	{ id: 'appearance', label: 'Appearance', keywords: ['Theme', 'Text size'] },
	{ id: 'writing', label: 'Writing', group: 'Editor', keywords: ['Focus mode'] },
]

describe('settingsActions', () => {
	it('makes "<Page> settings" for each page, opening it', () => {
		const open = vi.fn()
		const actions = settingsActions(pages, open)
		expect(actions.map((a) => [a.id, a.label, a.group])).toEqual([
			['settings.appearance', 'Appearance settings', 'Settings'],
			['settings.writing', 'Writing settings', 'Settings'],
		])
		actions[1].run()
		expect(open).toHaveBeenCalledWith('writing')
	})

	it("finds a page by its settings' names, after a command that matches as well", () => {
		const rows = [...settingsActions(pages, () => {}), { id: 'focus', label: 'Focus mode' }].map((a) => ({ ...a, after: 'searchLast' in a && a.searchLast }))
		const found = search(rows, 'focus', { after: (r) => !!r.after }).map((f) => f.item.label)
		expect(found).toEqual(['Focus mode', 'Writing settings'])
	})

	it('takes its own group, ids and names', () => {
		const [a] = settingsActions(pages, () => {}, { group: 'Preferences', id: (p) => `prefs.${p.id}`, label: (p) => `Open ${p.label}` })
		expect([a.id, a.label, a.group]).toEqual(['prefs.appearance', 'Open Appearance', 'Preferences'])
	})
})
