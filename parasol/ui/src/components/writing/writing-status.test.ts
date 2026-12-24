// WritingStatus: the word count, the reading time at a speed, the length target's dot and
// words, the Reading speed menu, and the target hidden below 520px and the reading time below 430px.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import WritingStatus from './writing-status.svelte'
import { formatDuration, READING_SPEEDS, readingSeconds, readingSpeed, targetStatus, wordsText } from './status'

afterEach(cleanup)

describe('what the status bar says', () => {
	it('counts words, with the selection as Google Docs says it', () => {
		expect(wordsText(0)).toBe('0 words')
		expect(wordsText(1)).toBe('1 word')
		expect(wordsText(1234, 0, 'en-US')).toBe('1,234 words')
		expect(wordsText(1234, 12, 'en-US')).toBe('12 of 1,234 words')
	})

	it('times the reading and writes durations as m:ss', () => {
		expect(readingSeconds(300, 150)).toBe(120)
		expect(formatDuration(0)).toBe('0:00')
		expect(formatDuration(80)).toBe('1:20')
		expect(formatDuration(3725)).toBe('1:02:05')
	})

	it('offers 80 to 400 wpm in steps of 20, and keeps any speed within them', () => {
		expect(READING_SPEEDS[0]).toBe(80)
		expect(READING_SPEEDS.at(-1)).toBe(400)
		expect(READING_SPEEDS).toHaveLength(17)
		expect(readingSpeed(150)).toBe(150)
		expect(readingSpeed(20)).toBe(80)
		expect(readingSpeed(999)).toBe(400)
		expect(readingSpeed(Number.NaN)).toBe(150)
	})

	it('colors the target green within 10%, yellow within 25%, red beyond', () => {
		const at = (words: number) => targetStatus(words, 150, { words: 1000 }, 'en-US')!
		expect(at(1000)).toMatchObject({ tone: 'green', text: 'Target 1,000 words · On target' })
		expect(at(1100)).toMatchObject({ tone: 'green', text: 'Target 1,000 words · 100 over' })
		expect(at(800)).toMatchObject({ tone: 'yellow', text: 'Target 1,000 words · 200 under' })
		expect(at(750).tone).toBe('yellow')
		expect(at(700).tone).toBe('red')
		expect(at(1300).tone).toBe('red')
	})

	it('measures a time target against the reading time', () => {
		// 900 words at 150 wpm is 6:00; the target is 5:00.
		expect(targetStatus(900, 150, { seconds: 300 })).toMatchObject({ tone: 'yellow', text: 'Target 5:00 · 1:00 over' })
		expect(targetStatus(900, 180, { seconds: 300 })).toMatchObject({ tone: 'green', text: 'Target 5:00 · On target' })
	})

	it('has no target without one', () => {
		expect(targetStatus(10, 150, null)).toBeNull()
		expect(targetStatus(10, 150, { words: 0 })).toBeNull()
	})
})

describe('WritingStatus', () => {
	it('shows the count, the reading time and the target with its dot', () => {
		render(WritingStatus, { props: { words: 900, selected: 0, target: { seconds: 300 } } })
		expect(screen.getByTestId('writing-status-words').textContent).toBe(wordsText(900))
		expect(screen.getByTestId('writing-status-reading').textContent!.trim()).toBe('~6:00 at 150 wpm')
		const target = screen.getByTestId('writing-status-target')
		expect(target.textContent).toContain('Target 5:00 · 1:00 over')
		expect(target.querySelector('[data-tone]')!.getAttribute('data-tone')).toBe('yellow')
	})

	it('sets the reading speed from its menu', async () => {
		const { component } = render(WritingStatus, { props: { words: 900 } })
		await fireEvent.keyDown(screen.getByTestId('writing-status-reading'), { key: 'ArrowDown' })
		const row = await screen.findByTestId('reading-speed-180')
		// The default, between the steps, is in the menu and ticked.
		expect(screen.getByTestId('reading-speed-150').getAttribute('aria-checked')).toBe('true')
		expect(document.body.textContent).toContain('Reading speed')
		await fireEvent.click(row)
		expect(screen.getByTestId('writing-status-reading').textContent!.trim()).toBe('~5:00 at 180 wpm')
		void component
	})

	it('leaves the target out without one, and offers Set target… with ontarget', async () => {
		const { unmount } = render(WritingStatus, { props: { words: 5 } })
		expect(screen.queryByTestId('writing-status-target')).toBeNull()
		unmount()
		const ontarget = vi.fn()
		render(WritingStatus, { props: { words: 5, ontarget } })
		const button = screen.getByTestId('writing-status-target')
		expect(button.textContent).toContain('Set target…')
		await fireEvent.click(button)
		expect(ontarget).toHaveBeenCalled()
	})

	it('hides the reading time when asked', () => {
		render(WritingStatus, { props: { words: 5, readingTime: false } })
		expect(screen.queryByTestId('writing-status-reading')).toBeNull()
	})

	it('hides the target below 520px and the reading time below 430px, by the bar’s own width', () => {
		// jsdom lays nothing out: the rule itself is what keeps the bar on one line.
		const css = readFileSync(join(__dirname, 'writing-status.svelte'), 'utf8')
		expect(css).toMatch(/container: parasol-writing-status \/ inline-size/)
		expect(css).toMatch(/\(max-width: 519\.98px\) \{\s*:global\(\.parasol-writing-status-target\) \{\s*display: none;/)
		expect(css).toMatch(/\(max-width: 429\.98px\) \{\s*:global\(\.parasol-writing-status-reading\) \{\s*display: none;/)
		expect(css).toMatch(/white-space: nowrap/)
	})

	it('has a line along its top and the table summary row’s height (one token)', () => {
		const css = readFileSync(join(__dirname, 'writing-status.svelte'), 'utf8')
		const table = readFileSync(join(__dirname, '../../../../views/src/table/Table.svelte'), 'utf8')
		const bar = /\.parasol-writing-status \{([^}]*)\}/.exec(css)![1]
		expect(bar).toMatch(/border-top: 1px solid var\(--border-subtle\)/)
		expect(bar).toMatch(/height: var\(--parasol-footer-h\)/)
		expect(bar).toMatch(/box-sizing: border-box/)
		const foot = /\.dv-foot \{([^}]*)\}/.exec(table)![1]
		expect(foot).toMatch(/height: var\(--parasol-footer-h\)/)
		expect(foot).toMatch(/border-top: 1px solid var\(--border-subtle\)/)
		const tokens = readFileSync(join(__dirname, '../../../../tokens/generated/base.css'), 'utf8')
		expect(tokens).toMatch(/--parasol-footer-h: 2\.125rem;/)
	})
})
