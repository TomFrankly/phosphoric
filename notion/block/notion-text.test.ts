import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { docJSON, readDoc } from '@parasolui/editor'
import { answered, holds, keyOf, piecesOf, readNotion, writeNotion, type Json } from './notion-text'
import { schema } from '../../src/screen/pages'

const p = (...content: Json[]): Json => ({ type: 'paragraph', content })
const t = (text: string, ...marks: [string, Record<string, unknown>?][]): Json => ({ type: 'text', text, ...(marks.length && { marks: marks.map(([type, attrs]) => ({ type, ...(attrs && { attrs }) })) }) })
const doc = (...content: Json[]): Json => ({ type: 'doc', content })
const read = (md: string) => readNotion(md).doc.content!
const write = (...content: Json[]) => writeNotion(doc(...content)).map((x) => x.text).join('\n\n')
/** What the editor makes of it and saves. */
const through = (d: Json): Json => {
	const got = readDoc(schema, d)
	expect(got.readOnly).toBe(false)
	return docJSON(got.doc) as Json
}

/** Everything Notion writes, one of each. */
const ALL = `# Title

<h2 color="blue">
Colored
</h2>

#### Four

Plain <b>bold</b>, <i>italic</i>, <s>gone</s>, <u>under</u>, <code>a < b</code> and <b><i>both</i></b> with a [link](https://example.com/a_b).<br />Second line, 2 \\* 3 and \\<b>.

<span color="red">red</span> <span color="blue_bg">on blue</span> and <span color="orange"><u>word</u></span>

<p color="gray_bg">
Gray

A child of it
</p>

<p />

- One
  - Two
    - Three
- Four

3. Three
4. Four

- [ ] Open
- [x] Done

<ul>
<li color="blue">
Blue row

A paragraph in it
</li>
<li>
Next
</li>
</ul>

<todo checked="true" color="green">
Green
</todo>

> A quote<br />of two lines

<quote color="purple_bg">
Quote

- child bullet

<callout icon="💡" color="yellow_bg">
Callout body child
</callout>
</quote>

<callout icon="ℹ️" color="blue_bg">
A note
</callout>

<toggle>
Toggle

Inside

- a list
</toggle>

<toggle heading="h2" color="red">
Toggle heading
</toggle>

\`\`\`ts
const a = '<b>'

const b = 2
\`\`\`

\`\`\`\`txt
\`\`\`
\`\`\`\`

$$
x^2
$$

---

| Name | Count |
| --- | --- |
| <b>Apples</b> | a \\| b |

<table header-row="true" header-column="true">
<colgroup>
<col width="180" />
<col color="red" />
</colgroup>
<tr>
<td>

A

</td>
<td color="blue_bg">B</td>
</tr>
<tr>
<td>C</td>
<td>D</td>
</tr>
</table>

![A caption](https://example.com/a.png)

<image source="https://example.com/b.png" color="gray">Other</image>

<video source="https://example.com/b.mp4" />

<audio source="https://example.com/b.mp3">Sound</audio>

<bookmark source="https://example.com" />

<columns>
<column ratio="25">
Left
</column>
<column ratio="75">
Right

- row
</column>
</columns>

<page url="https://www.notion.so/abc">
A subpage
</page>

<synced-block url="https://www.notion.so/def">
Synced <b>text</b>
</synced-block>

<table-of-contents />

See <mention url="user://1">Ann</mention> on <date start="2026-12-22" />, $e=mc^2$ [^https://example.com/x]`

describe('reading', () => {
	it('cuts a text into pieces that join to the same text', () => expect(piecesOf(ALL).join('\n\n')).toBe(ALL))

	it('leaves no tag as text', () => {
		const words: string[] = []
		const walk = (n: Json) => {
			if (n.type === 'text' && !n.marks?.some((m) => m.type === 'code')) words.push(n.text!)
			if (n.type !== 'code_block') n.content?.forEach(walk)
		}
		read(ALL).forEach(walk)
		expect(words.filter((w) => /<\/?[a-z]/.test(w))).toEqual(['Second line, 2 * 3 and <b>.'])
	})

	it('reads formatting and colors', () => {
		expect(read('A <b>b <i>c</i></b> <span color="red">d</span><span color="pink_bg">e</span>')).toEqual([
			p(t('A '), t('b ', ['strong']), t('c', ['strong'], ['em']), t(' '), t('d', ['textColor', { color: 'red' }]), t('e', ['highlight', { color: 'pink' }])),
		])
	})

	it('keeps what the editor has no block for as Notion wrote it', () => {
		const page = read('<page url="https://www.notion.so/abc">\nA subpage\n</page>')[0]
		expect(page).toEqual({ type: 'notion_page', text: 'A subpage', notion: '<page url="https://www.notion.so/abc">\nA subpage\n</page>' })
	})

	it('is a page the editor can open, and saves as it was read', () => {
		const d = readNotion(ALL).doc
		expect(through(d).content!.map(keyOf)).toEqual(d.content!.map(keyOf))
	})
})

describe('a page of every block, as Notion wrote it', () => {
	const PAGE = readFileSync(new URL('./every-block.md', import.meta.url), 'utf8').trimEnd()

	it('is given back word for word when nothing changed', () => {
		const { doc: d, pieces } = readNotion(PAGE)
		expect(writeNotion(through(d), pieces).map((x) => x.text).join('\n\n')).toBe(PAGE)
	})

	it('loses nothing when every block is written anew', () => {
		const d = readNotion(PAGE).doc
		// Notion drops spaces at the end of a block's text, so they aren't sent.
		const ends = (n: Json): Json => ({ ...n, ...(n.content && { content: n.content.map((c, i) => (i === n.content!.length - 1 && c.type === 'text' && n.type !== 'code_block' ? { ...c, text: c.text!.trimEnd() } : ends(c))) }) })
		const again = readNotion(writeNotion(through(d)).map((x) => x.text).join('\n\n')).doc
		expect(again.content!.map(keyOf)).toEqual(d.content!.map(ends).map(keyOf))
	})
})

describe('blocks inside list items', () => {
	const src = 'https://files.example/a.png?X-Amz-Date=1&X-Amz-Expires=3600'
	const row = (words: string, depth = 0, more: Record<string, unknown> = {}): Json => ({ type: 'flat_list_item', attrs: { kind: 'bullet', ...(depth && { depth }), ...more }, content: [t(words)] })
	const image = (depth: number, caption = ''): Json => ({ type: 'image', attrs: { src, ...(caption && { caption }), depth } })
	const LIST = `- One:\n  <image source="${src}" />\n- Two\n  - Three\n    <image source="${src}">Cap</image>\n    - Four\n- Five`
	const ROWS = [row('One:'), image(1), row('Two'), row('Three', 1), image(2, 'Cap'), row('Four', 2), row('Five')]

	it('reads a picture under an item as a picture', () => expect(read(LIST).map(keyOf)).toEqual(ROWS.map(keyOf)))

	it.each([`- One:\n  ![](${src})\n- Five`, `- One:\n\n  ![](${src})\n- Five`, `- One:\n\n  <image source="${src}" />\n\n- Five`])('reads it however it stands: %s', (md) => expect(read(md).map(keyOf)).toEqual([row('One:'), image(1), row('Five')].map(keyOf)))

	it('writes the pictures as Notion does when a row beside them changes', () => {
		const { doc: d, pieces } = readNotion(LIST)
		d.content![6].content = [t('Six')]
		const now = writeNotion(through(d), pieces).map((x) => x.text).join('\n\n')
		expect(now).toBe(LIST.replace('Five', 'Six'))
	})

	it('reads lists in tags, code and paragraphs under an item', () => {
		const md = '- One\n  <ul>\n  <li>\n  Two\n  </li>\n  <li>\n  Three\n\n  Under three\n  </li>\n  </ul>\n- Four\n\n  A paragraph\n\n  ```ts\n  - a\n\n  b\n  ```\n- Five'
		const want = [row('One'), row('Two', 1), row('Three', 1), { ...p(t('Under three')), attrs: { depth: 2 } }, row('Four'), { ...p(t('A paragraph')), attrs: { depth: 1 } }, { type: 'code_block', attrs: { language: 'ts', depth: 1 }, content: [t('- a\n\nb')] }, row('Five')]
		expect(read(md).map(keyOf)).toEqual(want.map(keyOf))
		const d = doc(...read(md))
		expect(read(writeNotion(d).map((x) => x.text).join('\n\n')).map(keyOf)).toEqual(want.map(keyOf))
	})

	it('still joins a wrapped line to its item', () => expect(read('- One\ngoes on\n- Two').map(keyOf)).toEqual([row('One goes on'), row('Two')].map(keyOf)))
})

describe('writing', () => {
	it('gives back an untouched page word for word', () => {
		const { doc: d, pieces } = readNotion(ALL)
		expect(writeNotion(through(d), pieces).map((x) => x.text).join('\n\n')).toBe(ALL)
	})

	it('reads back everything it writes anew', () => {
		const d = readNotion(ALL).doc
		const again = readNotion(writeNotion(d).map((x) => x.text).join('\n\n')).doc
		expect(again.content!.map(keyOf)).toEqual(d.content!.map(keyOf))
	})

	it.each(['gray', 'brown', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'red'])('writes %s text, highlights and blocks', (color) => {
		expect(write(p(t('a', ['textColor', { color }]), t('b', ['highlight', { color }])))).toBe(`<span color="${color}">a</span><span color="${color}_bg">b</span>`)
		expect(write({ ...p(t('a')), attrs: { color: `${color}_background` } })).toBe(`<p color="${color}_bg">\na\n</p>`)
	})

	it('changes only the block that changed', () => {
		const { doc: d, pieces } = readNotion(ALL)
		const at = d.content!.findIndex((n) => n.type === 'horizontal_rule')
		d.content!.splice(at, 0, p(t('New')))
		const now = writeNotion(d, pieces)
		expect(now.filter((x) => !pieces.includes(x))).toEqual([{ text: 'New', keys: [keyOf(p(t('New')))] }])
	})

	it.each(['# not a heading', '- not a list', '1. not a list', '> not a quote', '---', '```', '| a | b |', '$5 and $6', '<b>x</b>', '==x==', '[a](b)', '![a](b)', '[^1] no', 'a_b_c *d* ~e~ `f`', '\\', '&lt;', '+ x', '$$'])('keeps %s as text', (words) => {
		expect(read(write(p(t(words)))).map(keyOf)).toEqual([keyOf(p(t(words)))])
	})

	it('keeps footnotes', () => {
		const d = doc(p(t('Text'), { type: 'footnote_ref', attrs: { label: '1' } }, t('.')), { type: 'footnote', attrs: { label: '1' }, content: [t('The note')] })
		const md = writeNotion(d).map((x) => x.text).join('\n\n')
		expect(md).toBe('Text\\[^1\\].\n\n\\[^1\\]: The note')
		expect(readNotion(md).doc.content!.map(keyOf)).toEqual(d.content!.map(keyOf))
	})

	it('writes a callout made here', () => {
		expect(write({ type: 'callout', attrs: { kind: 'warning', icon: { type: 'icon', name: 'lucide:triangle-alert' } }, content: [p(t('Mind it')), p(t('More'))] })).toBe('<callout icon="⚠️" color="yellow_bg">\nMind it\n\nMore\n</callout>')
	})

	it('keeps a comment on words in a block that was edited', () => {
		const { doc: d, pieces } = readNotion('Some <span discussion-urls="discussion://1">words</span> here')
		d.content![0].content!.push(t(' now'))
		expect(writeNotion(d, pieces)[0].text).toBe('Some <span discussion-urls="discussion://1">words</span> here now')
	})

	it('takes Notion’s wording for what was sent', () => {
		const sent = writeNotion(doc(p(t('a', ['strong'])), p(t('b'))))
		expect(answered(sent, '<b>a</b>\n\nb!').map((x) => x.text)).toEqual(['<b>a</b>', 'b!'])
		expect(answered(sent, 'x\n\ny\n\nz')).toHaveLength(3)
	})

	it('writes an empty page as nothing', () => expect(writeNotion(doc({ type: 'paragraph' }))).toEqual([]))
})

it('finds what a save must not leave out', () => expect(holds('<page url="https://a">\nx\n</page>\n\n<columns>\n<column>\n<database url="https://b" inline="true">\ny\n</database>\n</column>\n</columns>')).toEqual([{ url: 'https://a', text: '<page url="https://a">\nx\n</page>' }, { url: 'https://b', text: '<database url="https://b" inline="true">\ny\n</database>' }]))
