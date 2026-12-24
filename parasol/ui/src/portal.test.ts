// parasolPortalTo and floatingLayer (portal.ts): where floating kit content goes (popups own
// nothing the layer already does, so every portal resolves through this one place).
import { afterEach, describe, expect, it, vi } from 'vitest'

let context: unknown
vi.mock('svelte', async (real) => ({
	...(await real<typeof import('svelte')>()),
	getContext: () => context,
	setContext: (_key: unknown, value: unknown) => (context = value),
}))
const { parasolPortalTo, floatingLayer, setShadcnPortalTarget } = await import('./portal')

afterEach(() => {
	document.body.innerHTML = ''
	context = undefined
})

describe('floatingLayer', () => {
	it('finds the layer, or null without one', () => {
		expect(floatingLayer()).toBeNull()
		document.body.innerHTML = '<div data-parasol-floating-layer id="layer"></div>'
		expect(floatingLayer()?.id).toBe('layer')
	})
})

describe('parasolPortalTo', () => {
	it('prefers the prop, then the scoped target, then the floating layer, then Bits UI’s default', () => {
		let prop: string | undefined = '#mine'
		context = () => '#scoped'
		const to = parasolPortalTo(() => prop)
		expect(to()).toBe('#mine')
		prop = undefined
		expect(to()).toBe('#scoped')
		context = undefined
		const unscoped = parasolPortalTo(() => undefined)
		expect(unscoped()).toBeUndefined()
		document.body.innerHTML = '<div data-parasol-floating-layer id="layer"></div>'
		expect((unscoped() as HTMLElement).id).toBe('layer')
	})

	it('reads the layer when the portal renders, not when it was set up', () => {
		const to = parasolPortalTo(() => undefined)
		document.body.innerHTML = '<div data-parasol-floating-layer id="late"></div>'
		expect((to() as HTMLElement).id).toBe('late')
	})
})

describe('setShadcnPortalTarget', () => {
	it('sends the portals below it to its target, read when they render', () => {
		let host: HTMLElement | null = null
		setShadcnPortalTarget(() => host)
		const to = parasolPortalTo(() => undefined)
		host = document.createElement('div')
		host.id = 'host'
		expect((to() as HTMLElement).id).toBe('host')
	})
})
