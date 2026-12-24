// The kit's find bar (@parasolui/ui/find-bar): typing searches after 80 ms, Enter steps (or runs a
// pending search first), the count reads "2 of 5" / "No results", Escape closes, Replace shows
// only when offered, and ⌘Enter in the replace field replaces all.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/svelte'
import { tick } from 'svelte'
import FindBar from './find-bar.svelte'

afterEach(cleanup)

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const $ = (id: string) => document.querySelector<HTMLElement>(`[data-testid=${id}]`)

describe('FindBar', () => {
	it('searches 80 ms after typing, then steps with Enter and ⇧Enter', async () => {
		const onsearch = vi.fn()
		const onstep = vi.fn()
		render(FindBar, { props: { onsearch, onstep, total: 5, current: 2 } })
		const field = $('find-input') as HTMLInputElement
		await fireEvent.input(field, { target: { value: 'cat' } })
		expect(onsearch).not.toHaveBeenCalled()
		// Enter before the search ran: runs it, doesn't step.
		await fireEvent.keyDown(field, { key: 'Enter' })
		expect(onsearch).toHaveBeenCalledWith('cat', false)
		expect(onstep).not.toHaveBeenCalled()
		await fireEvent.keyDown(field, { key: 'Enter' })
		await fireEvent.keyDown(field, { key: 'Enter', shiftKey: true })
		expect(onstep.mock.calls).toEqual([[1], [-1]])
		await fireEvent.input(field, { target: { value: 'dog' } })
		await wait(100)
		expect(onsearch).toHaveBeenLastCalledWith('dog', false)
		expect($('find-count')!.textContent!.trim()).toBe('2 of 5')
	})

	it('says No results, and steps with ⌘G from anywhere', async () => {
		const onstep = vi.fn()
		const { rerender } = render(FindBar, { props: { query: 'zebra', total: 0, onstep } })
		expect($('find-count')!.textContent!.trim()).toBe('No results')
		await rerender({ query: 'zebra', total: 3, current: 1, onstep })
		await fireEvent.keyDown(window, { key: 'g', metaKey: true })
		await fireEvent.keyDown(window, { key: 'g', metaKey: true, shiftKey: true })
		expect(onstep.mock.calls).toEqual([[1], [-1]])
	})

	it('closes on Escape', async () => {
		const onclose = vi.fn()
		render(FindBar, { props: { onclose } })
		await fireEvent.keyDown($('find-input')!, { key: 'Escape' })
		expect(onclose).toHaveBeenCalledOnce()
	})

	it('offers Replace only with `replace`; Enter replaces one, ⌘Enter all', async () => {
		render(FindBar, { props: {} })
		expect($('find-toggle-replace')).toBeNull()
		cleanup()
		const onreplace = vi.fn()
		const onreplaceall = vi.fn()
		render(FindBar, { props: { replace: true, total: 2, current: 1, query: 'a', onreplace, onreplaceall } })
		await fireEvent.click($('find-toggle-replace')!)
		await tick()
		const field = $('replace-input') as HTMLInputElement
		await fireEvent.input(field, { target: { value: 'b' } })
		await fireEvent.keyDown(field, { key: 'Enter' })
		await fireEvent.keyDown(field, { key: 'Enter', metaKey: true })
		expect(onreplace).toHaveBeenCalledWith('b')
		expect(onreplaceall).toHaveBeenCalledWith('b')
	})
})
