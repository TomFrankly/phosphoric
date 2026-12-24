// The kit Combobox against listbox-combobox.ts: sections are named groups, PageUp/PageDown
// page the active row, the search field has a name.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/svelte'
import { tick } from 'svelte'
import Fixture from './Fixture.test.svelte'
import { setKitHost } from '../../host'

setKitHost({ os: () => 'mac', animationDuration: () => 0 })

afterEach(cleanup)
const settle = async () => {
	for (let i = 0; i < 4; i++) {
		await tick()
		await new Promise((r) => setTimeout(r, 20))
	}
}
const input = () => document.querySelector<HTMLInputElement>('input[role=combobox]')!
const activeText = () => document.getElementById(input().getAttribute('aria-activedescendant')!)?.textContent?.trim()

describe('kit Combobox', () => {
	it('puts each section in a group named by its header, and names the search field', async () => {
		render(Fixture)
		await settle()
		const groups = [...document.querySelectorAll('[role=listbox] > [role=group]')]
		expect(groups).toHaveLength(2)
		const names = groups.map((g) => document.getElementById(g.getAttribute('aria-labelledby')!)?.textContent)
		expect(names).toEqual(['Recent', 'All'])
		expect(groups[0].querySelectorAll('[role=option]')).toHaveLength(12)
		expect(document.querySelectorAll('[role=listbox] > [role=option]')).toHaveLength(0)
		expect(input().getAttribute('aria-label')).toBe('Things')
	})
	it('opens with the caret in its search; under a finger on its options, so the keyboard stays down', async () => {
		const { unmount } = render(Fixture)
		await settle()
		expect(document.activeElement).toBe(input())
		unmount()
		vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)', media: query, addEventListener() {}, removeEventListener() {} }))
		try {
			render(Fixture)
			await settle()
			expect(document.activeElement).toBe(document.querySelector('[role=listbox]'))
		} finally {
			vi.unstubAllGlobals()
		}
	})
	it('arrows skip headers; PageDown / PageUp page and skip disabled rows', async () => {
		render(Fixture)
		await settle()
		expect(activeText()).toBe('Row 0')
		await fireEvent.keyDown(input(), { key: 'PageDown' })
		expect(activeText()).toBe('Row 8')
		await fireEvent.keyDown(input(), { key: 'PageDown' })
		expect(activeText()).toBe('Zebra')
		await fireEvent.keyDown(input(), { key: 'PageUp' })
		expect(activeText()).toBe('Row 5')
		await fireEvent.keyDown(input(), { key: 'ArrowUp' })
		expect(activeText()).toBe('Row 4')
	})
	it('arrows step over the disabled row and the header', async () => {
		render(Fixture)
		await settle()
		await fireEvent.keyDown(input(), { key: 'ArrowUp' }) // wraps to the last row
		expect(activeText()).toBe('Zebra')
		await fireEvent.keyDown(input(), { key: 'ArrowUp' })
		expect(activeText()).toBe('Row 10') // not the disabled Row 11, not the header
	})
	it('keeps the highlighted row when the same rows arrive again while open', async () => {
		const { rerender } = render(Fixture, { churn: 0 })
		await settle()
		await fireEvent.keyDown(input(), { key: 'PageDown' })
		expect(activeText()).toBe('Row 8')
		await rerender({ churn: 1 })
		await settle()
		expect(activeText()).toBe('Row 8')
	})
	it('Escape with search text clears it and stays open (rule 76)', async () => {
		render(Fixture)
		await settle()
		await fireEvent.input(input(), { target: { value: 'Row' } })
		await fireEvent.keyDown(input(), { key: 'Escape' })
		await settle()
		expect(input().value).toBe('')
		expect(document.querySelector('[role=listbox]')).not.toBeNull()
		expect(input().getAttribute('type')).toBe('search')
	})

	it('reports the highlighted row and how it moved, and asks for more rows near the end', async () => {
		const seen: string[] = []
		let ends = 0
		render(Fixture, { onHighlight: (id: string | null, how: string) => seen.push(`${id}:${how}`), onListEnd: () => ends++ })
		await settle()
		expect(seen).toEqual(['r0:list'])
		await fireEvent.keyDown(input(), { key: 'ArrowDown' })
		expect(seen.at(-1)).toBe('r1:keys')
		// jsdom has no PointerEvent; a bubbling MouseEvent of that type stands in.
		// Two moves, so the second is a real one (pointer-intent ignores a still pointer's move).
		const row4 = document.getElementById(input().getAttribute('aria-activedescendant')!.replace(/\d+$/, '4'))!
		for (const y of [40, 44]) row4.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: y }))
		await tick()
		expect(seen.at(-1)).toBe('r3:pointer')
		expect(ends).toBe(0)
		await fireEvent.keyDown(input(), { key: 'PageDown' })
		await fireEvent.keyDown(input(), { key: 'PageDown' })
		expect(seen.at(-1)).toBe('z:keys')
		expect(ends).toBeGreaterThan(0)
	})
})
