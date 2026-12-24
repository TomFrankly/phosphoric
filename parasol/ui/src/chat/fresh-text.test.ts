import { describe, expect, it } from 'vitest'
import { FRESH_MS, FreshClock, freshHtml, htmlText } from './fresh-text'

function clockAt() {
	let t = 0
	const clock = new FreshClock(() => t)
	return { clock, go: (ms: number) => (t += ms) }
}

describe('FreshClock', () => {
	it('ages new text from when it arrived, sweeping one arrival from its start', () => {
		const { clock, go } = clockAt()
		clock.update('Hello')
		go(100)
		clock.update('Hello world')
		expect(clock.ageAt(0)).toBe(100)
		expect(clock.ageAt(5)).toBe(0) // " world" arrived now; its first character starts now
		expect(clock.ageAt(10)!).toBeLessThan(0) // later in the sweep: not started yet
		go(FRESH_MS + 100)
		clock.update('Hello world')
		expect(clock.ageAt(0)).toBeNull()
		expect(clock.ageAt(6)).toBeNull()
	})

	it('treats changed text after the shared start as new, and settled text as already in', () => {
		const { clock, go } = clockAt()
		clock.settle('Done text')
		clock.update('Done text')
		expect(clock.ageAt(0)).toBeNull()
		go(50)
		clock.update('Done tax')
		expect(clock.ageAt(6)).toBe(0)
		expect(clock.ageAt(0)).toBeNull()
	})
})

describe('freshHtml', () => {
	it('wraps young words, never splitting tags or entities, with a delay from their age', () => {
		const { clock, go } = clockAt()
		clock.settle('Old ')
		go(10)
		const html = 'Old <strong>new</strong> &amp; more'
		clock.update(htmlText(html))
		go(30)
		clock.update(htmlText(html))
		const out = freshHtml(html, 0, clock)
		expect(out.length).toBe(htmlText(html).length)
		expect(out.html.startsWith('Old <strong><span class="chat-fresh" style="animation-delay:-30ms">new</span></strong> ')).toBe(true)
		expect(out.html).toContain('>&amp;</span>')
		expect(out.html).not.toContain('Old</span>')
	})

	it('leaves html alone when nothing is young', () => {
		const clock = new FreshClock(() => 0)
		clock.settle('a b')
		expect(freshHtml('a <em>b</em>', 0, clock).html).toBe('a <em>b</em>')
	})
})
