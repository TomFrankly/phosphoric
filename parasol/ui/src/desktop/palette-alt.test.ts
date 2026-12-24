// A palette row's other way to run (Item.alt): ⌘↵ or a ⌘-click runs it (a found
// document's Open in new tab), and the footer names it while that row is highlighted.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import CommandPalette from './CommandPalette.svelte'
import { ActionRegistry } from '../actions'
import { setKitHost } from '../host'

setKitHost({ os: () => 'mac', animationDuration: () => 0 })
afterEach(cleanup)

const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)))

function mount() {
	const ran: string[] = []
	const actions = new ActionRegistry()
	actions.provide('docs', () => [
		{ id: 'doc.a', label: 'Alpha post', group: 'Documents', run: () => ran.push('open a'), alt: { label: 'Open in new tab', run: () => ran.push('tab a') } },
		{ id: 'doc.b', label: 'Beta post', group: 'Documents', run: () => ran.push('open b') },
	])
	render(CommandPalette, { open: true, actions })
	return ran
}

async function type(text: string) {
	await fireEvent.input(screen.getByRole('combobox'), { target: { value: text } })
	await tick()
}

describe('CommandPalette Item.alt', () => {
	it('⌘↵ runs the row’s other way, and the footer says so', async () => {
		const ran = mount()
		await tick()
		await type('alpha')
		expect(document.querySelector('[data-part="alt"]')?.textContent).toContain('Open in new tab')
		await fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter', metaKey: true })
		await frame()
		expect(ran).toEqual(['tab a'])
	})
	it('↵ runs it as usual', async () => {
		const ran = mount()
		await tick()
		await type('alpha')
		await fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' })
		await frame()
		expect(ran).toEqual(['open a'])
	})
	it('a row without one runs as usual with ⌘↵, and the footer leaves it out', async () => {
		const ran = mount()
		await tick()
		await type('beta')
		expect(document.querySelector('[data-part="alt"]')).toBeNull()
		await fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter', metaKey: true })
		await frame()
		expect(ran).toEqual(['open b'])
	})
})
