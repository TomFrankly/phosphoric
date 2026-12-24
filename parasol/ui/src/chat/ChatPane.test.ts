// ChatPane: `scrollbarGutter` keeps the scrollbar's room at the log's end (default) or on both sides.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { tick } from 'svelte'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import ChatPane from './ChatPane.svelte'

afterEach(cleanup)

const source = readFileSync(resolve(__dirname, 'ChatPane.svelte'), 'utf8')
const pane = (c: HTMLElement) => c.querySelector<HTMLElement>('[data-chat-pane]')!

describe('ChatPane scrollbarGutter', () => {
	it('keeps the room at the end unless asked', () => {
		const { container } = render(ChatPane, {})
		expect(pane(container).dataset.gutter).toBe('end')
	})

	it('takes both: room on both sides, and the composer spans the pane', () => {
		const { container } = render(ChatPane, { scrollbarGutter: 'both' })
		expect(pane(container).dataset.gutter).toBe('both')
		expect(source).toMatch(/\[data-gutter='both'\] \.chat-log \{\s*scrollbar-gutter: stable both-edges/)
		expect(source).toMatch(/\[data-gutter='both'\] \.chat-composer-row \{\s*inset-inline-end: 0/)
	})
})

describe('ChatPane log foot', () => {
	it('clears the composer and the fade above it, so the last turn scrolls fully into view', () => {
		expect(source).toMatch(/\.chat-log \{[^}]*padding: [^;]*calc\(var\(--chat-covered\) \+ var\(--chat-fade\)\);/)
		expect(source).toMatch(/inset: calc\(-1 \* var\(--chat-fade\)\) 0 0;/)
	})
})

describe('ChatPane follow="end"', () => {
	/** jsdom has no layout: give the log a fixed size and content height. */
	function sized(log: HTMLElement, height: number, content: number) {
		Object.defineProperty(log, 'clientHeight', { configurable: true, get: () => height })
		Object.defineProperty(log, 'scrollHeight', { configurable: true, get: () => content })
		let top = 0
		Object.defineProperty(log, 'scrollTop', { configurable: true, get: () => top, set: (v: number) => (top = Math.max(0, Math.min(v, content - height))) })
	}

	it('lets a reader at the end scroll up a little without pulling them back down', async () => {
		const { container } = render(ChatPane, { follow: 'end' })
		await tick()
		const log = container.querySelector<HTMLElement>('[data-chat-log]')!
		sized(log, 600, 1400)
		log.scrollTop = 800
		log.dispatchEvent(new Event('scroll'))
		log.scrollTop = 794 // a trackpad's first small step up, still within the end's 24px
		log.dispatchEvent(new Event('scroll'))
		expect(log.scrollTop).toBe(794)
		log.scrollTop = 788
		log.dispatchEvent(new Event('scroll'))
		expect(log.scrollTop).toBe(788)
	})
})
