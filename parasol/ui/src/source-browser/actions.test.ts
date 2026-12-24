import { describe, expect, it } from 'vitest'
import { actionRows, attribution, type ItemAction } from './actions'

const act = (id: string, section?: ItemAction<number>['section'], when?: (n: number) => boolean): ItemAction<number> => ({ id, label: id, section, when, run: () => {} })

describe('actionRows', () => {
	it('groups by section in order, a separator between, the order given kept within one', () => {
		const rows = actionRows(1, [act('b', 'copy'), act('a', 'look'), act('c', 'copy')], [act('d', 'open'), act('e', 'copy')])
		expect(rows.map((r) => ('separator' in r ? '|' : r.label))).toEqual(['a', '|', 'b', 'c', 'e', '|', 'd'])
	})
	it('leaves out what isn’t offered, and a later action replaces one with its id', () => {
		const rows = actionRows(2, [act('x', 'copy'), act('odd', 'copy', (n) => n % 2 === 1)], [{ ...act('x', 'copy'), label: 'X2' }])
		expect(rows.map((r) => ('separator' in r ? '|' : r.label))).toEqual(['X2'])
	})
	it('labels may depend on the item; an unknown section sits before remove', () => {
		const rows = actionRows<number>(3, [{ ...act('r', 'remove') }, { id: 'n', label: (n) => `n${n}`, section: 'weird' as never, run: () => {} }])
		expect(rows.map((r) => ('separator' in r ? '|' : r.label))).toEqual(['n3', '|', 'r'])
	})
})

describe('attribution', () => {
	it('writes title, author, source, license, with the links after', () => {
		const a = attribution({ title: 'House', author: 'Lucide Contributors', source: 'Lucide', license: 'ISC', url: 'https://lucide.dev/icons/house', licenseUrl: 'https://lucide.dev/license' })
		expect(a.text).toBe('“House” by Lucide Contributors, from Lucide, ISC (https://lucide.dev/icons/house, https://lucide.dev/license)')
		expect(a.html).toBe('“<a href="https://lucide.dev/icons/house">House</a>” by Lucide Contributors, from Lucide, <a href="https://lucide.dev/license">ISC</a>')
	})
	it('escapes HTML and copes with little', () => {
		expect(attribution({ author: '<b>' }).html).toBe('&lt;b&gt;')
		expect(attribution({}).text).toBe('')
	})
})

it('a credit links only to web addresses', () => {
	expect(attribution({ title: 'House', url: 'javascript:alert(1)', author: 'A', authorUrl: 'data:text/html,x' }).html).toBe('“House” by A')
})
