// One-time tips: declared once, shown once (per item), listed with a switch to show again,
// and the palette's tip: a command run from the palette that has a shortcut shows its keys once.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { flushSync, tick } from 'svelte'
import { PALETTE_KEY_TIP, Tips } from './tips.svelte'
import CommandPalette from './desktop/CommandPalette.svelte'
import TipList from './desktop/TipList.svelte'
import { ActionRegistry } from './actions'
import { setKitHost } from './host'
import type { ToastInput } from './components/toast/toast-store.svelte'

setKitHost({ os: () => 'mac', animationDuration: () => 0 })

afterEach(() => {
	cleanup()
	localStorage.clear()
})

const make = () => {
	const shown: ToastInput[] = []
	const tips = new Tips('test:tips', { toaster: { show: (t) => shown.push(t) } }).register(PALETTE_KEY_TIP, { id: 'welcome', name: 'Welcome', where: 'The first open.' })
	return { tips, shown }
}

describe('Tips', () => {
	it('shows a tip once per item, and keeps that across a reload', () => {
		const { tips, shown } = make()
		expect(tips.show('palette-keys', { title: 'Bold has a shortcut' }, 'bold')).toBe(true)
		expect(tips.show('palette-keys', { title: 'Bold has a shortcut' }, 'bold')).toBe(false)
		expect(tips.show('palette-keys', { title: 'Italic has a shortcut' }, 'italic')).toBe(true)
		expect(shown.map((t) => t.title)).toEqual(['Bold has a shortcut', 'Italic has a shortcut'])
		flushSync()
		const again = new Tips('test:tips')
		expect(again.seen('palette-keys', 'bold')).toBe(true)
		expect(again.seen('welcome')).toBe(false)
		expect(again.count('palette-keys')).toBe(2)
	})
	it('reset shows it again; declaring twice lists it once', () => {
		const { tips } = make()
		tips.register(PALETTE_KEY_TIP)
		expect(tips.list().map((t) => t.id)).toEqual(['palette-keys', 'welcome'])
		tips.see('welcome')
		expect(tips.seen('welcome')).toBe(true)
		tips.reset('welcome')
		expect(tips.seen('welcome')).toBe(false)
		tips.see('welcome')
		tips.see('palette-keys', 'x')
		tips.resetAll()
		expect(tips.seen('welcome') || tips.seen('palette-keys')).toBe(false)
	})
})

describe('TipList', () => {
	it('lists every tip with a switch that is on while it will show', async () => {
		const { tips } = make()
		tips.see('welcome')
		render(TipList, { tips })
		await tick()
		const welcome = screen.getByRole('switch', { name: 'Show Welcome' })
		expect(welcome.getAttribute('aria-checked')).toBe('false')
		expect(document.body.textContent).toContain('The first open. Shown.')
		await fireEvent.click(welcome)
		await tick()
		expect(tips.seen('welcome')).toBe(false)
		expect(document.body.textContent).toContain('Not shown yet')
	})
})

describe('the palette’s key tip', () => {
	it('after a command with a shortcut runs from the palette, its keys show once', async () => {
		vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => (fn(0), 0))
		try {
			const { tips, shown } = make()
			const actions = new ActionRegistry().register(
				{ id: 'bold', label: 'Bold', group: 'Text', keys: ['Mod+B', 'Mod+Shift+B'], run: () => {} },
				{ id: 'share', label: 'Share', group: 'Text', run: () => {} },
			)
			const { rerender } = render(CommandPalette, { open: true, actions, tips })
			await tick()
			// The row shows both shortcuts, the second after "or".
			const bold = screen.getAllByRole('option').find((o) => o.textContent?.includes('Bold'))!
			expect(bold.querySelector('.parasol-palette-or')?.textContent).toBe('or')
			await fireEvent.click(bold)
			expect(shown).toEqual([expect.objectContaining({ title: 'Bold has a shortcut', keys: ['⌘', 'B'] })])
			await rerender({ open: true, actions, tips })
			await tick()
			await fireEvent.click(screen.getAllByRole('option').find((o) => o.textContent?.includes('Bold'))!)
			await rerender({ open: true, actions, tips })
			await tick()
			await fireEvent.click(screen.getAllByRole('option').find((o) => o.textContent?.includes('Share'))!)
			// Once only, and none for a command without a shortcut.
			expect(shown).toHaveLength(1)
		} finally {
			vi.unstubAllGlobals()
		}
	})
})

describe('a tip’s switch (off once still showed the palette’s tip)', () => {
	it('a tip about many things stays on after showing for one, and off means no more toasts', async () => {
		const { tips, shown } = make()
		tips.show('palette-keys', { title: 'Bold has a shortcut' }, 'bold')
		render(TipList, { tips })
		await tick()
		const sw = screen.getByRole('switch', { name: `Show ${PALETTE_KEY_TIP.name}` })
		// It will still show for other commands, so the switch reads on.
		expect(sw.getAttribute('aria-checked')).toBe('true')
		expect(document.body.textContent).toContain('Shown.')
		await fireEvent.click(sw)
		await tick()
		expect(sw.getAttribute('aria-checked')).toBe('false')
		expect(tips.show('palette-keys', { title: 'Italic has a shortcut' }, 'italic')).toBe(false)
		expect(shown.map((t) => t.title)).toEqual(['Bold has a shortcut'])
		// On again: every command's tip shows again.
		await fireEvent.click(sw)
		await tick()
		expect(sw.getAttribute('aria-checked')).toBe('true')
		expect(tips.show('palette-keys', { title: 'Bold has a shortcut' }, 'bold')).toBe(true)
	})
	it('a tip about one thing is off once it has shown', () => {
		const { tips } = make()
		expect(tips.on('welcome')).toBe(true)
		tips.show('welcome', { title: 'Welcome' })
		expect(tips.on('welcome')).toBe(false)
	})
	it('off from the list, running a command with a shortcut from the palette shows no toast', async () => {
		vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => (fn(0), 0))
		try {
			const { tips, shown } = make()
			render(TipList, { tips })
			await tick()
			await fireEvent.click(screen.getByRole('switch', { name: `Show ${PALETTE_KEY_TIP.name}` }))
			cleanup()
			const actions = new ActionRegistry().register({ id: 'bold', label: 'Bold', group: 'Text', keys: ['Mod+B'], run: () => {} })
			render(CommandPalette, { open: true, actions, tips })
			await tick()
			await fireEvent.click(screen.getAllByRole('option').find((o) => o.textContent?.includes('Bold'))!)
			expect(shown).toEqual([])
		} finally {
			vi.unstubAllGlobals()
		}
	})
})

describe('a tip’s switch across a reload', () => {
	it('off and on again are kept in this browser', () => {
		const { tips } = make()
		tips.see('palette-keys')
		flushSync()
		expect(new Tips('test:tips').on('palette-keys')).toBe(false)
		tips.reset('palette-keys')
		flushSync()
		expect(new Tips('test:tips').on('palette-keys')).toBe(true)
	})
})
