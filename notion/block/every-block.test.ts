/**
 * Nothing in a page is lost or changed but what was edited. every-block.md is a page of every kind of block,
 * in and under each other, as Notion wrote it; the pairs put each kind of block inside each that can hold it.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { docJSON, readDoc } from '@parasolui/editor'
import { schema } from '../../src/screen/pages'
import { changeFor } from './change'
import { keyOf, readNotion, writeNotion, type Json, type Piece } from './notion-text'

const PAGE = readFileSync(new URL('./every-block.md', import.meta.url), 'utf8').trimEnd()
/** What the editor makes of it and saves. */
const through = (d: Json): Json => {
	const got = readDoc(schema, d)
	expect(got.readOnly).toBe(false)
	return docJSON(got.doc) as Json
}
/** Without the spaces a block's text ends with, which aren't sent. */
const trimmed = (n: Json): Json => ({ ...n, ...(n.content && { content: n.content.map((c, i) => (i === n.content!.length - 1 && c.type === 'text' && n.type !== 'code_block' ? { ...c, text: c.text!.trimEnd() } : trimmed(c))) }) })
/** Depths as Notion can have them: only a paragraph or a list item has blocks under it. An emptied box has its empty line. */
function settled(nodes: Json[]): Json[] {
	const open: { depth: number; at: number; holds: boolean }[] = []
	return nodes.map((n) => {
		const depth = Number(n.attrs?.depth ?? 0)
		while (open.length && open.at(-1)!.depth >= depth) open.pop()
		const up = open.at(-1)
		const at = up ? up.at + (up.holds ? 1 : 0) : 0
		open.push({ depth, at, holds: n.notion === undefined && ['paragraph', 'flat_list_item'].includes(n.type) })
		return { ...n, attrs: { ...n.attrs, depth: at }, ...(n.content && n.type !== 'paragraph' && { content: settled(n.content) }) }
	})
}
const keys = (d: Json) => settled(trimmed(d).content!).map(keyOf)
const at = (d: Json, path: number[]) => path.reduce((n, i) => n.content![i], d)
/** Where each block or run of text is that `wanted` says yes to. */
function places(d: Json, wanted: (n: Json) => boolean): number[][] {
	const out: number[][] = []
	const walk = (n: Json, path: number[]) => {
		if (n.notion !== undefined) return
		if (wanted(n)) out.push(path)
		n.content?.forEach((c, i) => walk(c, [...path, i]))
	}
	walk(d, [])
	return out
}

/** Saves a changed document and says what Notion has then, if that isn't the document. */
function problem(markdown: string, pieces: Piece[], doc: Json): string | null {
	const mine = through(doc)
	const change = changeFor(pieces.map((p) => p.text), writeNotion(mine, pieces).map((p) => p.text))
	let now = markdown
	if (change?.type === 'replace_content') now = change.replace_content.new_str
	else for (const { old_str, new_str } of change?.update_content.content_updates ?? []) {
		if (now.split(old_str).length !== 2) return 'the text to replace isn’t in one place'
		now = now.replace(old_str, () => new_str)
	}
	const want = keys(mine)
	const got = keys(readNotion(now).doc)
	const i = want.findIndex((k, n) => k !== got[n])
	return i >= 0 || want.length !== got.length ? `block ${i}: ${want[i]} came back as ${got[i]}` : null
}
/** Adds a word to each run of text in turn. */
function edits(markdown: string): string[] {
	const { doc, pieces } = readNotion(markdown)
	expect(writeNotion(through(doc), pieces).map((p) => p.text).join('\n\n')).toBe(markdown)
	return places(doc, (n) => n.type === 'text').flatMap((path) => {
		const d = structuredClone(doc)
		at(d, path).text += ' too'
		const wrong = problem(markdown, pieces, d)
		return wrong ? [`${at(doc, path).text}: ${wrong}`] : []
	})
}

describe('a page of every block', () => {
	it('has only the edit when any of its text is edited', () => expect(edits(PAGE)).toEqual([]))

	it('has only the change when any block is deleted, added after, moved, indented or outdented', () => {
		const { doc, pieces } = readNotion(PAGE)
		const before = through(doc)
		const wrong: string[] = []
		for (const holder of places(before, (n) => ['doc', 'toggle', 'callout', 'blockquote', 'column'].includes(n.type))) {
			const kids = at(before, holder).content!
			const depth = (i: number) => Number(kids[i]?.attrs?.depth ?? 0)
			kids.forEach((kid, i) => {
				if (kid.type === 'toggle_summary') return
				const first = i === 0 || kids[i - 1].type === 'toggle_summary'
				const tries: [string, boolean, (c: Json[]) => void][] = [
					// A box is never left without a block in it.
					['delete', kids.length > 1, (c) => c.splice(i, 1)],
					['add after', true, (c) => c.splice(i + 1, 0, { type: 'paragraph', content: [{ type: 'text', text: 'New' }] })],
					['move down', i + 1 < kids.length, (c) => c.splice(i, 2, c[i + 1], c[i])],
					['indent', !first && depth(i) <= depth(i - 1), (c) => void (c[i].attrs = { ...c[i].attrs, depth: depth(i) + 1 })],
					['outdent', depth(i) > 0, (c) => void (c[i].attrs = { ...c[i].attrs, depth: depth(i) - 1 })],
				]
				for (const [name, can, change] of tries) {
					if (!can) continue
					const d = structuredClone(before)
					change(at(d, holder).content!)
					const said = problem(PAGE, pieces, d)
					if (said) wrong.push(`${name} ${kid.type} ${i} of ${holder.join('.') || 'the page'}: ${said}`)
				}
			})
		}
		expect(wrong).toEqual([])
		// About a thousand saves of the whole page.
	}, 30_000)
})

const CHILDREN: Record<string, string> = {
	paragraph: '<p>\nText\n</p>',
	'colored paragraph': '<p color="red_bg">\nText\n</p>',
	heading: '### Heading',
	'colored heading': '<h2 color="blue">\nHeading\n</h2>',
	bullets: '- A\n  - B\n- C',
	numbers: '1. A\n2. B',
	boxes: '- [ ] A\n- [x] B',
	'colored bullets': '<ul>\n<li color="red">\nA\n</li>\n<li>\nB\n</li>\n</ul>',
	quote: '> Quote',
	'quote with a block': '<quote>\nQuote\n\nInside\n</quote>',
	callout: '<callout icon="💡" color="yellow_bg">\nCallout\n</callout>',
	'callout with blocks': '<callout icon="💡" color="yellow_bg">\nCallout\n\nInside\n\n- Item\n</callout>',
	toggle: '<toggle>\nToggle\n\nInside\n</toggle>',
	'toggle heading': '<toggle heading="h4">\nToggle\n\nInside\n</toggle>',
	code: '```js\nconst a = 1\n\n- b\n```',
	equation: '$$\nx^2\n$$',
	table: '| a | b |\n| --- | --- |\n| c | d |',
	'colored table': '<table header-row="true">\n<tr>\n<td>\na\n</td>\n<td color="red_bg">\nb\n</td>\n</tr>\n</table>',
	image: '<image source="https://files.example/a.png" />',
	'image with a caption': '<image source="https://files.example/a.png">\nCaption\n</image>',
	video: '<video source="https://files.example/a.mp4">\nVideo\n</video>',
	audio: '<audio source="https://files.example/a.mp3">\nAudio\n</audio>',
	file: '<file source="https://files.example/a.txt">\nFile\n</file>',
	pdf: '<pdf source="https://files.example/a.pdf">\nPDF\n</pdf>',
	bookmark: '<bookmark source="https://example.com" />',
	embed: '<embed source="https://example.com/e" />',
	divider: '---',
	columns: '<columns>\n<column>\nLeft\n</column>\n<column>\nRight\n</column>\n</columns>',
	'synced block': '<synced-block url="https://notion.example/3">\nSynced\n</synced-block>',
	subpage: '<page url="https://notion.example/5">\nSubpage\n</page>',
	database: '<database url="https://notion.example/6" inline="true">\nDatabase\n</database>',
	'table of contents': '<table-of-contents color="gray" />',
	tabs: '<tabs>\n<tab icon="🔥">\nOne\n\nInside\n</tab>\n<tab>\nTwo\n</tab>\n</tabs>',
	'an empty line': '<p />',
}
const under = (block: string, by: number) => block.replace(/^(?=.)/gm, ' '.repeat(by))
const PARENTS: Record<string, (child: string) => string> = {
	'the page': (c) => `Before\n\n${c}\n\nAfter`,
	'a bullet': (c) => `- One\n${under(c, 2)}\n- Two`,
	'a bullet in a bullet': (c) => `- Zero\n  - One\n${under(c, 4)}\n  - Two\n- Three`,
	'a number': (c) => `1. One\n${under(c, 3)}\n2. Two`,
	'a to-do': (c) => `- [ ] One\n${under(c, 2)}\n- [x] Two`,
	'a colored bullet': (c) => `<ul>\n<li color="red">\nOne\n\n${c}\n</li>\n<li>\nTwo\n</li>\n</ul>`,
	'a paragraph': (c) => `<p>\nOne\n\n${c}\n</p>\n\nAfter`,
	'a toggle': (c) => `<toggle>\nOne\n\n${c}\n</toggle>\n\nAfter`,
	'a toggle heading': (c) => `<toggle heading="h2">\nOne\n\n${c}\n</toggle>\n\nAfter`,
	'a quote': (c) => `<quote>\nOne\n\n${c}\n</quote>\n\nAfter`,
	'a callout': (c) => `<callout icon="💡" color="yellow_bg">\nOne\n\n${c}\n</callout>\n\nAfter`,
	'a column': (c) => `<columns>\n<column>\nOne\n\n${c}\n</column>\n<column>\nTwo\n</column>\n</columns>\n\nAfter`,
}
describe.each(Object.entries(PARENTS))('inside %s', (_, holding) => {
	it.each(Object.entries(CHILDREN))('%s is read as itself, and only the edit is saved', (_, child) => {
		const markdown = holding(child)
		const { doc } = readNotion(markdown)
		const shown = places(doc, (n) => n.type === 'text').filter((path) => at(doc, path.slice(0, -1)).type !== 'code_block').map((path) => at(doc, path).text!)
		expect(shown.filter((t) => /<\/?[a-z]|```|\$\$|\| -|!\[|^#+ |^> /.test(t))).toEqual([])
		expect(edits(markdown)).toEqual([])
	})
})

describe('what Notion says that the editor has no place for', () => {
	const cell = (words: string) => `<td>\n${words}\n</td>`
	it.each([
		['letters for numbers', '<ol type="a">\n<li>\nOne\n</li>\n<li>\nTwo\n</li>\n</ol>'],
		['roman numerals', '<ol type="i">\n<li>\nOne\n</li>\n<li>\nTwo\n</li>\n</ol>'],
		['a list’s first number', '<ol start="3">\n<li>\nOne\n\n> Quote\n</li>\n<li>\nTwo\n</li>\n</ol>'],
		['a table as wide as the page', `<table fit-page-width="true" header-row="true" header-column="false">\n<tr>\n${cell('One')}\n${cell('b')}\n</tr>\n</table>`],
		['a video’s color', '<toggle>\nOne\n\n<video source="https://files.example/a.mp4" color="red_bg">\nVideo\n</video>\n</toggle>'],
		['an audio file’s color', '<toggle>\nOne\n\n<audio source="https://files.example/a.mp3" color="red_bg">\nAudio\n</audio>\n</toggle>'],
		['a custom emoji', 'One :party: and \\:party: in words'],
		['a comment on colored words', 'One <span color="red"><span discussion-urls="discussion://a">two</span></span>'],
	])('stays when its block is edited: %s', (_, markdown) => {
		const { doc, pieces } = readNotion(markdown)
		const [path] = places(doc, (n) => n.type === 'text' && n.text!.startsWith('One'))
		const d = structuredClone(doc)
		at(d, path).text = at(d, path).text!.replace('One', 'Changed')
		expect(writeNotion(through(d), pieces).map((p) => p.text).join('\n\n')).toBe(markdown.replace('One', 'Changed'))
	})

	it('gives an item added to a lettered list its letter', () => {
		const { doc, pieces } = readNotion('<ol type="a">\n<li>\nOne\n</li>\n<li>\nTwo\n</li>\n</ol>')
		doc.content!.splice(1, 0, { type: 'flat_list_item', attrs: { kind: 'ordered' }, content: [{ type: 'text', text: 'New' }] })
		expect(writeNotion(through(doc), pieces)[0].text).toBe('<ol type="a">\n<li>\nOne\n</li>\n<li>\nNew\n</li>\n<li>\nTwo\n</li>\n</ol>')
	})
})
