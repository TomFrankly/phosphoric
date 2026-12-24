// The kit's Tabs, RadioGroup and ToggleGroup (Bits UI) keep to the roving-focus contract: one tab stop, arrows loop and skip disabled items, Home/End.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/svelte'
import Fixture from './roving-kit.fixture.test.svelte'
import { setKitHost } from '../host'

setKitHost({ os: () => 'mac', animationDuration: () => 0 })
vi.mock('../flourish/flag.svelte', () => ({ flourishOn: () => false }))

afterEach(cleanup)

const groups = [
	{ name: 'tabs', items: '[role=tab]', first: 0, last: 2, skipped: 1 },
	{ name: 'radios', items: '[data-slot=radio-group-item]', first: 0, last: 2, skipped: 1 },
	{ name: 'toggles', items: '[data-slot=toggle-group-item]', first: 0, last: 2, skipped: 1 },
]

describe.each(groups)('kit $name roving', ({ items, last, skipped }) => {
	const els = () => [...document.querySelectorAll<HTMLElement>(items)]
	it('has one tab stop', () => {
		render(Fixture)
		expect(els().filter((e) => e.tabIndex === 0)).toHaveLength(1)
	})
	it('arrows move and loop, skipping the disabled item', async () => {
		render(Fixture)
		const all = els()
		all[0].focus()
		await fireEvent.keyDown(all[0], { key: 'ArrowRight' })
		expect(document.activeElement).toBe(all[last])
		expect(document.activeElement).not.toBe(all[skipped])
		await fireEvent.keyDown(all[last], { key: 'ArrowRight' })
		expect(document.activeElement).toBe(all[0])
		await fireEvent.keyDown(all[0], { key: 'ArrowLeft' })
		expect(document.activeElement).toBe(all[last])
	})
	it('Home and End jump to the ends', async () => {
		render(Fixture)
		const all = els()
		all[0].focus()
		await fireEvent.keyDown(all[0], { key: 'End' })
		expect(document.activeElement).toBe(all[last])
		await fireEvent.keyDown(all[last], { key: 'Home' })
		expect(document.activeElement).toBe(all[0])
	})
})
