// announce (announce.ts): two live regions per root, text set after a tick, repeats announce.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ANNOUNCE_CLEAR_MS, ANNOUNCE_DELAY_MS, announce, clearAnnouncements, RESULTS_DELAY_MS, resultsAnnouncer } from './announce'

const region = (kind: string, root: ParentNode = document) =>
	root.querySelector<HTMLElement>(`[data-parasol-announcer="${kind}"]`)

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
	clearAnnouncements()
	document.body.innerHTML = ''
	vi.useRealTimers()
})

describe('announce', () => {
	it('mounts one polite and one assertive region, once', () => {
		announce('a')
		announce('b')
		announce('c', { assertive: true })
		expect(document.querySelectorAll('[data-parasol-announcer]')).toHaveLength(2)
		expect(region('polite')!.getAttribute('aria-live')).toBe('polite')
		expect(region('assertive')!.getAttribute('aria-live')).toBe('assertive')
		expect(region('polite')!.style.position).toBe('absolute')
	})

	it('sets the text after a tick, not at once', () => {
		announce('3 results')
		expect(region('polite')!.textContent).toBe('')
		vi.advanceTimersByTime(ANNOUNCE_DELAY_MS)
		expect(region('polite')!.textContent).toBe('3 results')
	})

	it('announces the same message again', () => {
		announce('Saved')
		vi.advanceTimersByTime(ANNOUNCE_DELAY_MS)
		announce('Saved')
		expect(region('polite')!.textContent).toBe('')
		vi.advanceTimersByTime(ANNOUNCE_DELAY_MS)
		expect(region('polite')!.textContent).toBe('Saved')
	})

	it('keeps only the latest of a burst', () => {
		announce('one')
		announce('two')
		vi.advanceTimersByTime(ANNOUNCE_DELAY_MS)
		expect(region('polite')!.textContent).toBe('two')
	})

	it('sends errors to the assertive region only', () => {
		announce('Failed', { assertive: true })
		vi.advanceTimersByTime(ANNOUNCE_DELAY_MS)
		expect(region('assertive')!.textContent).toBe('Failed')
		expect(region('polite')?.textContent ?? '').toBe('')
	})

	it('clears stale text', () => {
		announce('Saved')
		vi.advanceTimersByTime(ANNOUNCE_DELAY_MS + ANNOUNCE_CLEAR_MS)
		expect(region('polite')!.textContent).toBe('')
	})

	it('re-creates a region that was removed from the document', () => {
		announce('a')
		document.body.innerHTML = ''
		announce('b')
		vi.advanceTimersByTime(ANNOUNCE_DELAY_MS)
		expect(region('polite')!.textContent).toBe('b')
	})

	it('mounts into a shadow root when asked', () => {
		const host = document.body.appendChild(document.createElement('div'))
		const root = host.attachShadow({ mode: 'open' })
		announce('inside', { root })
		vi.advanceTimersByTime(ANNOUNCE_DELAY_MS)
		expect(region('polite', root)!.textContent).toBe('inside')
		expect(region('polite')).toBeNull()
	})

	it('ignores empty text', () => {
		announce('')
		expect(document.querySelector('[data-parasol-announcer]')).toBeNull()
	})
})

describe('resultsAnnouncer', () => {
	const settle = () => vi.advanceTimersByTime(RESULTS_DELAY_MS + ANNOUNCE_DELAY_MS)
	const said = () => region('polite')?.textContent ?? ''

	it('says the count once the typing settles, none included', () => {
		const say = resultsAnnouncer()
		say('', 12)
		// An effect's cleanup runs before its next run: a key within the wait says nothing.
		say('p', 7)?.()
		say('pl', 1200)
		vi.advanceTimersByTime(RESULTS_DELAY_MS - 1)
		expect(said()).toBe('')
		settle()
		expect(said()).toBe('1,200 results')
		say('plz', 0, { words: ['note', 'notes'] })
		settle()
		expect(said()).toBe('No notes')
	})

	it('says nothing for what the page opens with, a cleared search or a row that goes', () => {
		const say = resultsAnnouncer()
		say('plan', 3)
		settle()
		say('plan', 2)
		settle()
		say('', 9)
		settle()
		expect(said()).toBe('')
	})

	it('waits for results still on their way', () => {
		const say = resultsAnnouncer()
		say('', 0)
		say('plan', 0, { waiting: true })
		settle()
		expect(said()).toBe('')
		say('plan', 1)
		settle()
		expect(said()).toBe('1 result')
	})
})
