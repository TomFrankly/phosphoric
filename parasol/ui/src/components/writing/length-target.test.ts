// A page's length target for the writing status line.
import { describe, expect, it } from 'vitest'
import { TARGET_MAX, lengthTargets } from './length-target.svelte'

describe('lengthTargets', () => {
	it('a page has no target until one is set, and each keeps its own', () => {
		const t = lengthTargets('test:targets-1')
		expect(t.of('a')).toBe(null)
		t.set('a', 1200)
		t.set('b', 800)
		expect(t.of('a')).toEqual({ words: 1200 })
		expect(t.of('b')).toEqual({ words: 800 })
	})
	it('0 removes a target, and one too big is the most there can be', () => {
		const t = lengthTargets('test:targets-2')
		t.set('c', 500)
		t.set('c', 0)
		expect(t.of('c')).toBe(null)
		t.set('c', 10 ** 9)
		expect(t.of('c')).toEqual({ words: TARGET_MAX })
	})
})
