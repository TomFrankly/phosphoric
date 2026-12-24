/**
 * What to send Notion when a page's text goes from `before` to `after`: one search-and-replace over
 * the blocks that differ, so the blocks nobody touched stay the same blocks in Notion (their comments
 * and links to them with them). The replaced text has to be found exactly once in the page, so it
 * takes in the blocks around it until it is. When nothing smaller will do, the whole text is replaced.
 */
import type { BodyChange } from './types'

const count = (text: string, part: string) => {
	let n = 0
	for (let at = text.indexOf(part); at >= 0; at = text.indexOf(part, at + 1)) n++
	return n
}

export function changeFor(old: string[], now: string[]): BodyChange | null {
	const before = old.join('\n\n')
	const after = now.join('\n\n')
	if (before === after) return null
	const whole: BodyChange = { type: 'replace_content', replace_content: { new_str: after } }
	let start = 0
	while (start < old.length && start < now.length && old[start] === now[start]) start++
	let end = 0
	while (end < old.length - start && end < now.length - start && old[old.length - 1 - end] === now[now.length - 1 - end]) end++
	for (;;) {
		const from = old.slice(start, old.length - end).join('\n\n')
		const to = now.slice(start, now.length - end).join('\n\n')
		// A block taken away goes with a neighbor, or the blank line that was around it stays.
		if (from.trim() && (to || (start === 0 && end === 0)) && count(before, from) === 1) return { type: 'update_content', update_content: { content_updates: [{ old_str: from, new_str: to }] } }
		if (start === 0 && end === 0) return whole
		if (start > 0) start--
		if (end > 0) end--
	}
}
