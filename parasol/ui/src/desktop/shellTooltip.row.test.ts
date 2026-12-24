import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('../fade-truncate', async (load) => ({ ...(await load<object>()), isTruncated: (el: Element) => el.hasAttribute('data-cut') }))

const { shellTooltip, shellTooltipState, hideShellTooltip } = await import('./shellTooltip.svelte')
const { resetTooltipWindow } = await import('../components/tooltip/tooltip-rules.svelte')

afterEach(() => {
	hideShellTooltip()
	resetTooltipWindow()
	document.body.innerHTML = ''
})

function row(role: string, cut = true) {
	const item = document.createElement('div')
	item.setAttribute('role', role)
	const name = document.createElement('span')
	if (cut) name.setAttribute('data-cut', '')
	item.append(name)
	document.body.append(item)
	const detach = shellTooltip({ text: 'A long name', truncated: true })(name) as () => void
	return { item, name, detach }
}
const settle = () => new Promise((done) => setTimeout(done))
const key = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }))

describe('a truncated tip in a highlighted row', () => {
	for (const role of ['menuitem', 'menuitemradio', 'option']) {
		it(`shows while the keys highlight its ${role} row, and goes when the highlight moves on`, async () => {
			const { item, name, detach } = row(role)
			key()
			item.setAttribute('data-highlighted', '')
			await settle()
			expect(shellTooltipState.current?.anchor).toBe(name)
			item.removeAttribute('data-highlighted')
			await settle()
			expect(shellTooltipState.current).toBeNull()
			detach()
		})
	}

	it('not for a row the pointer highlights (the tip waits for the pointer on the text)', async () => {
		const { item, detach } = row('menuitem')
		document.dispatchEvent(new MouseEvent('mousemove'))
		item.setAttribute('data-highlighted', '')
		await settle()
		expect(shellTooltipState.current).toBeNull()
		detach()
	})

	it('not when the name fits', async () => {
		const { item, detach } = row('option', false)
		key()
		item.setAttribute('data-highlighted', '')
		await settle()
		expect(shellTooltipState.current).toBeNull()
		detach()
	})
})
