import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/svelte'
import { setKitHost } from './host'

const host = { os: 'mac' }
setKitHost({ os: () => host.os })

import ShortcutKeys from './ShortcutKeys.svelte'
import { chordKeys, keyCap, shortcutKeys } from './shortcut-keys'

afterEach(() => {
	cleanup()
	host.os = 'mac'
})

describe('shortcutKeys', () => {
	it('splits leading modifier symbols off the key', () => {
		expect(shortcutKeys('⌥R')).toEqual(['⌥', 'R'])
		expect(shortcutKeys('⌃⌥D')).toEqual(['⌃', '⌥', 'D'])
		expect(shortcutKeys('⌘⇧↵')).toEqual(['⌘', '⇧', '↵'])
		expect(shortcutKeys('⌥↑')).toEqual(['⌥', '↑'])
	})
	it("splits written-out combos on '+'", () => {
		expect(shortcutKeys('Alt+R')).toEqual(['Alt', 'R'])
		expect(shortcutKeys('Ctrl+Alt+D')).toEqual(['Ctrl', 'Alt', 'D'])
		expect(shortcutKeys('Ctrl+↵')).toEqual(['Ctrl', '↵'])
		expect(shortcutKeys('Alt+↓')).toEqual(['Alt', '↓'])
	})
	it('keeps single and named keys whole', () => {
		expect(shortcutKeys('esc')).toEqual(['esc'])
		expect(shortcutKeys('↵')).toEqual(['↵'])
		expect(shortcutKeys('m')).toEqual(['M'])
		expect(shortcutKeys('+')).toEqual(['+'])
		expect(shortcutKeys('⌘')).toEqual(['⌘'])
	})
	it('takes keys already split, and nothing for nothing', () => {
		expect(shortcutKeys(['⌘', 'k'])).toEqual(['⌘', 'K'])
		expect(shortcutKeys('')).toEqual([])
		expect(shortcutKeys(null)).toEqual([])
	})
})

describe('chordKeys / keyCap', () => {
	it("is ⌃⇧ on a Mac and Alt Shift elsewhere, the key last", () => {
		expect(chordKeys('m', true)).toEqual(['⌃', '⇧', 'M'])
		expect(chordKeys('p', false)).toEqual(['Alt', 'Shift', 'P'])
		expect(chordKeys('space', true)).toEqual(['⌃', '⇧', 'Space'])
	})
	it('spells named keys out', () => {
		expect(keyCap('enter')).toBe('↵')
		expect(keyCap('Escape')).toBe('esc')
		expect(keyCap('x')).toBe('X')
	})
})

describe('ShortcutKeys', () => {
	const caps = (container: HTMLElement) =>
		[...container.querySelectorAll('kbd')].map((k) => k.textContent)

	it('draws one chip per key', () => {
		const { container } = render(ShortcutKeys, { keys: '⌃⌥D' })
		expect(caps(container)).toEqual(['⌃', '⌥', 'D'])
		const group = container.querySelector('[data-shortcut-keys]')
		expect(group?.getAttribute('aria-label')).toBe('⌃ ⌥ D')
	})
	it('draws Enter as the return-arrow icon, so ⌘↵ does not read as ⌘J', async () => {
		const { container } = render(ShortcutKeys, { keys: '⌘↵' })
		await waitFor(() => expect(container.querySelector('svg')).not.toBeNull())
		expect(caps(container)).toEqual(['⌘', '↵'])
		const [mod, enter] = container.querySelectorAll('kbd')
		expect(enter.getAttribute('data-key')).toBe('enter')
		expect(enter.querySelector('svg')).not.toBeNull()
		expect(mod.querySelector('svg')).toBeNull()
		cleanup()
		const jump = render(ShortcutKeys, { keys: '⌘J' })
		expect(jump.container.querySelector('svg')).toBeNull()
	})
	it('draws a chord for its key, by platform', () => {
		const mac = render(ShortcutKeys, { chord: 'm' })
		expect(caps(mac.container)).toEqual(['⌃', '⇧', 'M'])
		cleanup()
		host.os = 'windows'
		const other = render(ShortcutKeys, { chord: 'm' })
		expect(caps(other.container)).toEqual(['Alt', 'Shift', 'M'])
	})
	it('passes attributes through and renders nothing without keys', () => {
		const { container } = render(ShortcutKeys, {
			keys: 'Alt+R',
			class: 'ml-auto',
			'data-menu-key-cap': '',
		} as never)
		const group = container.querySelector('[data-shortcut-keys]')
		expect(group?.classList.contains('ml-auto')).toBe(true)
		expect(group?.hasAttribute('data-menu-key-cap')).toBe(true)
		cleanup()
		const empty = render(ShortcutKeys, { keys: '' })
		expect(empty.container.querySelector('[data-shortcut-keys]')).toBeNull()
	})
})
