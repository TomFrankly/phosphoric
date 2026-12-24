import { describe, expect, it } from 'vitest'
import { cleanRich, richFromPlain, richHasMarks, richPlain } from './rich'

describe('rich text helpers', () => {
	it('reads untyped data, guards links and joins like runs', () => {
		expect(cleanRich([[{ text: 'a', bold: true }, { text: 'b', bold: true }, { text: '', italic: true }, { text: 'c', link: 'javascript:x' }, 7]])).toEqual([[{ text: 'ab', bold: true }, { text: 'c' }]])
		expect(cleanRich([[{ text: 'go', link: 'HTTPS://Example.com' }]])).toEqual([[{ text: 'go', link: 'https://example.com/' }]])
		expect(cleanRich('nope')).toEqual([])
		expect(cleanRich([[], []])).toEqual([])
	})
	it('gives plain text a line per paragraph, and back', () => {
		expect(richPlain([[{ text: 'one ' }, { text: 'two', italic: true }], [], [{ text: 'three' }]])).toBe('one two\n\nthree')
		expect(richFromPlain('a\n\nb')).toEqual([[{ text: 'a' }], [], [{ text: 'b' }]])
		expect(richHasMarks(richFromPlain('a'))).toBe(false)
		expect(richHasMarks([[{ text: 'a', strike: true }]])).toBe(true)
	})
})
