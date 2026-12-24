/**
 * Puts `text` typed in a BrowserWait into the arrived picker's own search (the first search field
 * in `within`), with the caret or selection it had there (`caret`, BrowserWait's; at the end
 * without one), so no key pressed while the picker loaded is lost and the next lands where it
 * would have.
 */
import { tick } from 'svelte'

/** Where the wait's search had its caret: the selection's start and end, and its direction. */
export type WaitCaret = readonly [start: number, end: number, direction: 'forward' | 'backward' | 'none']

export async function handOver(within: HTMLElement | null, text: string, caret?: WaitCaret | null): Promise<void> {
	if (!text) return
	await tick()
	const search = within?.querySelector<HTMLInputElement>('input[type="search"]')
	if (!search) return
	search.value = text
	search.dispatchEvent(new Event('input', { bubbles: true }))
	search.focus()
	const [start, end, direction] = caret && caret[1] <= text.length ? caret : ([text.length, text.length, 'none'] as const)
	search.setSelectionRange(start, end, direction)
}
