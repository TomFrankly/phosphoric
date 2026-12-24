// Focus mode for the window gives back only what it hid.
import { afterEach, describe, expect, it } from 'vitest'
import { flushSync } from 'svelte'
import type { SidebarMode } from '../../desktop/sidebar'
import { focusWindow, sidebarAfterFocus } from './focus-window.svelte'
import { writingModes } from './setting.svelte'

describe('sidebarAfterFocus', () => {
	it('left alone in Focus, the sidebar comes back as it was', () => {
		expect(sidebarAfterFocus('open', 'hidden')).toBe('open')
		expect(sidebarAfterFocus('rail', 'hidden')).toBe('rail')
	})
	it('opened or folded while in Focus, that choice stands', () => {
		expect(sidebarAfterFocus('rail', 'open')).toBe('open')
		expect(sidebarAfterFocus('open', 'rail')).toBe('rail')
	})
})

describe('focusWindow', () => {
	let stop = () => {}
	afterEach(() => {
		writingModes.focus = false
		flushSync()
		stop()
	})
	function start() {
		const s = $state({ mode: 'open' as SidebarMode, changes: [] as boolean[] })
		stop = $effect.root(() => focusWindow({ sidebar: { get: () => s.mode, set: (m) => (s.mode = m) }, onchange: (on) => s.changes.push(on) }))
		flushSync()
		return s
	}

	it('hides the sidebar while Focus mode is on and gives it back after', () => {
		const s = start()
		writingModes.focus = true
		flushSync()
		expect(s.mode).toBe('hidden')
		writingModes.focus = false
		flushSync()
		expect(s.mode).toBe('open')
		expect(s.changes).toEqual([true, false])
	})

	it('a sidebar folded to the rail during Focus stays a rail', () => {
		const s = start()
		writingModes.focus = true
		flushSync()
		s.mode = 'rail'
		flushSync()
		writingModes.focus = false
		flushSync()
		expect(s.mode).toBe('rail')
	})
})
