import { describe, expect, it } from 'vitest'
import { changeFor as changeOf } from './change'

const changeFor = (before: string, after: string) => changeOf(before ? before.split('\n\n') : [], after ? after.split('\n\n') : [])

/** The change applied as Notion does it: the old text has to be there exactly once. */
function apply(text: string, after: string): string {
	const c = changeFor(text, after)
	if (!c) return text
	if (c.type === 'replace_content') return c.replace_content.new_str
	const [{ old_str, new_str }] = c.update_content.content_updates
	expect(text.split(old_str)).toHaveLength(2)
	return text.replace(old_str, () => new_str)
}

describe('changeFor', () => {
	it('sends nothing for the same text', () => expect(changeFor('a\n\nb', 'a\n\nb')).toBeNull())

	it('sends only the block that changed', () =>
		expect(changeFor('one\n\ntwo\n\nthree', 'one\n\n2\n\nthree')).toEqual({ type: 'update_content', update_content: { content_updates: [{ old_str: 'two', new_str: '2' }] } }))

	it('replaces an empty page whole', () => expect(changeFor('', 'new')).toEqual({ type: 'replace_content', replace_content: { new_str: 'new' } }))

	it.each([
		['a block added at the end', 'one\n\ntwo', 'one\n\ntwo\n\nthree'],
		['a block added at the start', 'one\n\ntwo', 'zero\n\none\n\ntwo'],
		['a block added between', 'one\n\ntwo', 'one\n\nhalf\n\ntwo'],
		['a block taken away', 'one\n\ntwo\n\nthree', 'one\n\nthree'],
		['one of two blocks alike', 'x\n\nsame\n\ny\n\nsame\n\nz', 'x\n\nsame\n\ny\n\nother\n\nz'],
		['every block alike', 'same\n\nsame\n\nsame', 'same\n\nother\n\nsame'],
		['a word that is also inside another block', 'cat\n\ncatalog', 'dog\n\ncatalog'],
		['text with $ in it', 'price\n\nend', 'costs $& and $1\n\nend'],
		['everything deleted', 'one\n\ntwo', ''],
	])('%s', (_, before, after) => expect(apply(before, after)).toBe(after))
})
