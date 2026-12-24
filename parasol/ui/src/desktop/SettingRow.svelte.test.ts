// SettingRow: disabled with a reason, dependent sub-rows, badges.
import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import Fixture from './SettingRowFixture.test.svelte'

afterEach(() => cleanup())

const rowOf = (name: string) => screen.getByRole('group', { name })

describe('SettingRow', () => {
	it('a badge sits after the name', () => {
		render(Fixture)
		expect(rowOf('Sync').querySelector('.parasol-setting-badge')).toHaveTextContent('New')
	})

	it('an info button sits right after the name, outside the control, and stays usable while the row is disabled', () => {
		render(Fixture, { sync: false })
		const row = rowOf('Double opt-in')
		const tip = screen.getByRole('button', { name: 'About double opt-in' })
		expect(tip.closest('.parasol-setting-label')).toBe(row.querySelector('.parasol-setting-label'))
		expect(tip.closest('.parasol-setting-control')).toBeNull()
		expect(tip.closest('[inert]')).toBeNull()
		expect(row.querySelector('.parasol-setting-name')).toHaveTextContent('Double opt-in')
	})

	it('a description sits under the name, beside the control, so it wraps before the control is squeezed', () => {
		render(Fixture)
		const row = rowOf('Sync over cellular')
		const text = row.querySelector('.parasol-setting-text')!
		expect(text.parentElement).toBe(row)
		expect(text.querySelector('.parasol-setting-label')).toHaveTextContent('Sync over cellular')
		expect(text.querySelector('.parasol-setting-description')).toHaveTextContent('Uses your data plan.')
		// The control is the row's own child (setting-keys reads it so) and comes after the text.
		const control = row.querySelector(':scope > .parasol-setting-control')!
		expect(text.nextElementSibling).toBe(control)
	})

	it('a sub-row is indented and works while its parent is on', () => {
		render(Fixture)
		const row = rowOf('Sync over cellular')
		expect(row).toHaveAttribute('data-sub')
		expect(row).not.toHaveAttribute('data-disabled')
		expect(row).toHaveAccessibleDescription('Uses your data plan.')
	})

	it('grays out with its reason, read with the row, while its parent is off', () => {
		const props = $state({ sync: false, cellular: false })
		render(Fixture, props)
		const row = rowOf('Sync over cellular')
		expect(row).toHaveAttribute('aria-disabled', 'true')
		expect(row).toHaveAccessibleDescription('Turn on Sync first')
		const inert = () => (row.querySelector('.parasol-setting-control') as HTMLElement & { inert?: boolean }).inert || row.querySelector('.parasol-setting-control')!.hasAttribute('inert')
		expect(inert()).toBe(true)
		// ↵ on the row doesn't work its control.
		row.focus()
		row.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
		flushSync()
		expect(props.cellular).toBe(false)
		// Turning the parent on brings it back.
		props.sync = true
		flushSync()
		expect(row).not.toHaveAttribute('aria-disabled')
		expect(inert()).toBe(false)
	})
})

import ScrubFixture from './SettingRowScrubFixture.test.svelte'

describe('SettingRow scrub', () => {
	// jsdom has no PointerEvent: a MouseEvent carrying a pointerId stands in.
	const pointer = (type: string, x: number) => Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: 0 }), { pointerId: 1 })

	it('dragging the name changes the number, and a double-click resets it', () => {
		const props = $state({ size: 16 })
		render(ScrubFixture, props)
		const name = rowOf('Size').querySelector<HTMLElement>('.parasol-setting-name')!
		expect(name).toHaveAttribute('data-scrub')
		expect(rowOf('Size')).not.toHaveAttribute('data-changed')
		name.dispatchEvent(pointer('pointerdown', 100))
		name.dispatchEvent(pointer('pointermove', 110))
		flushSync()
		// The row re-renders with new options mid-drag; the drag goes on.
		name.dispatchEvent(pointer('pointermove', 124))
		name.dispatchEvent(pointer('pointerup', 124))
		flushSync()
		expect(props.size).toBe(40)
		expect(rowOf('Size')).toHaveAttribute('data-changed')
		name.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true }))
		flushSync()
		expect(props.size).toBe(16)
		expect(rowOf('Size')).not.toHaveAttribute('data-changed')
	})

	it('a row without scrub has a plain name', () => {
		render(Fixture)
		expect(rowOf('Sync').querySelector('.parasol-setting-name')).not.toHaveAttribute('data-scrub')
	})
})
