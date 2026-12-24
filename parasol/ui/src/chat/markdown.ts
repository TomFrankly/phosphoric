/**
 * The Markdown a chat answer is written in, as blocks ChatMarkdown draws: paragraphs, headings,
 * bullet and numbered lists (nested by indent), quotes, tables, rules and fenced code. Inline:
 * `code`, **bold**, *italic*, ~~struck~~ and [links](https://…).
 *
 * Safe by construction: every run of text is HTML-escaped before any markup is added, and a link
 * goes through the kit's link guard (webHref, rule 75) (anything else is drawn as its text). A block's `html`
 * is the escaped text with the inline marks only, so it is fit for `{@html}`.
 */
import { webHref } from '../components/value/fit'

export type ChatListItem = { html: string; children: ChatList | null }
export type ChatList = { ordered: boolean; start: number; items: ChatListItem[] }
export type ChatAlign = 'left' | 'center' | 'right' | null

export type ChatBlock =
	| { type: 'p'; html: string }
	| { type: 'h'; level: 1 | 2 | 3 | 4; html: string }
	| { type: 'list'; list: ChatList }
	| { type: 'quote'; blocks: ChatBlock[] }
	/** `open`: no closing fence yet (the answer is still streaming it in). */
	| { type: 'code'; lang: string; text: string; open: boolean }
	| { type: 'table'; head: string[]; align: ChatAlign[]; rows: string[][] }
	| { type: 'hr' }

export const escapeHtml = (s: string) =>
	s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

/** An address a link may go to: the kit's link guard (rule 75), http(s) and mailto only. */
export const safeHref = (url: string): string | null => webHref(url)

/** One run of text with the inline marks, escaped. */
export function inlineHtml(text: string): string {
	// Code spans first, set aside so nothing inside them is read as a mark.
	const codes: string[] = []
	// The two characters that mark what is set aside are never the answer's own.
	let s = text.replace(/[\u0000\u0001]/g, '').replace(/`([^`\n]+)`/g, (_, code: string) => {
		codes.push(`<code>${escapeHtml(code)}</code>`)
		return `\u0000${codes.length - 1}\u0000`
	})
	// Links next, also set aside: their label gets the marks, their address none.
	const links: string[] = []
	s = s.replace(/\[([^[\]\n]+)\]\(([^)\s]+)\)/g, (whole, label: string, url: string) => {
		const href = safeHref(url)
		const inner = marks(escapeHtml(label))
		links.push(href ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${inner}</a>` : inner)
		return `\u0001${links.length - 1}\u0001`
	})
	s = marks(escapeHtml(s))
	return s
		.replace(/\u0001(\d+)\u0001/g, (_, i: string) => links[Number(i)])
		.replace(/\u0000(\d+)\u0000/g, (_, i: string) => codes[Number(i)])
}

function marks(s: string): string {
	return s
		.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
		.replace(/__([^_\n]+)__/g, '<strong>$1</strong>')
		.replace(/(^|[^*\w])\*([^*\s][^*\n]*?)\*(?!\w)/g, '$1<em>$2</em>')
		.replace(/(^|[^_\w])_([^_\s][^_\n]*?)_(?!\w)/g, '$1<em>$2</em>')
		.replace(/~~([^~\n]+)~~/g, '<s>$1</s>')
}

const FENCE = /^\s*(```|~~~)\s*([\w+#.-]*)\s*$/
const HEADING = /^(#{1,6})\s+(.*)$/
const ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/
const QUOTE = /^\s*>\s?(.*)$/
const isTableRow = (line: string) => /^\s*\|.*\|\s*$/.test(line)
/** A heading's text without the `#`s that close it. */
const headingText = (s: string) => {
	const t = s.trim()
	let end = t.length
	while (end && t[end - 1] === '#') end--
	return t.slice(0, end).trimEnd()
}
/** A table's `| --- | :-: |` line, read cell by cell: one pattern for the whole line takes seconds on a long run of spaces. */
function isDivider(line: string): boolean {
	const parts = line.trim().replace(/^\|/, '').split('|')
	if (parts.length > 2 && !parts.at(-1)) parts.pop()
	const last = parts.pop()!.trim()
	return parts.length > 0 && parts.every((c) => /^:?-{2,}:?$/.test(c.trim())) && /^:?-*:?$/.test(last)
}
/** How deep quotes nest; one deeper is drawn as text, so no answer can overflow the reader. */
const MAX_QUOTES = 50

function cells(line: string): string[] {
	return line
		.trim()
		.replace(/^\|/, '')
		.replace(/\|$/, '')
		.split(/(?<!\\)\|/)
		.map((c) => c.trim().replace(/\\\|/g, '|'))
}

/** Blocks for a whole answer. */
export function parseMarkdown(text: string): ChatBlock[] {
	return parseBlocks(text, 0)
}

function parseBlocks(text: string, quotes: number): ChatBlock[] {
	const lines = text.replace(/\r\n?/g, '\n').split('\n')
	const out: ChatBlock[] = []
	let para: string[] = []
	const flush = () => {
		if (para.length) out.push({ type: 'p', html: para.map(inlineHtml).join('<br>') })
		para = []
	}

	let i = 0
	while (i < lines.length) {
		const line = lines[i]

		const fence = FENCE.exec(line)
		if (fence) {
			flush()
			const body: string[] = []
			i++
			while (i < lines.length && !new RegExp(`^\\s*${fence[1]}\\s*$`).test(lines[i])) body.push(lines[i++])
			const open = i >= lines.length
			i++ // the closing fence (or the end, while it streams)
			out.push({ type: 'code', lang: fence[2], text: body.join('\n'), open })
			continue
		}

		if (!line.trim()) {
			flush()
			i++
			continue
		}

		const heading = HEADING.exec(line)
		if (heading) {
			flush()
			const level = Math.min(4, heading[1].length) as 1 | 2 | 3 | 4
			out.push({ type: 'h', level, html: inlineHtml(headingText(heading[2])) })
			i++
			continue
		}

		if (RULE.test(line) && !para.length) {
			flush()
			out.push({ type: 'hr' })
			i++
			continue
		}

		if (isTableRow(line) && i + 1 < lines.length && isDivider(lines[i + 1])) {
			flush()
			const head = cells(line)
			const align = cells(lines[i + 1]).map((c): ChatAlign =>
				c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : c.startsWith(':') ? 'left' : null,
			)
			i += 2
			const rows: string[][] = []
			while (i < lines.length && isTableRow(lines[i])) {
				const row = cells(lines[i++])
				rows.push(head.map((_, c) => inlineHtml(row[c] ?? '')))
			}
			out.push({ type: 'table', head: head.map(inlineHtml), align: head.map((_, c) => align[c] ?? null), rows })
			continue
		}

		if (quotes < MAX_QUOTES && QUOTE.test(line)) {
			flush()
			const body: string[] = []
			while (i < lines.length && QUOTE.test(lines[i])) body.push(QUOTE.exec(lines[i++])![1])
			out.push({ type: 'quote', blocks: parseBlocks(body.join('\n'), quotes + 1) })
			continue
		}

		if (ITEM.test(line)) {
			flush()
			const raw: { indent: number; ordered: boolean; num: number; text: string }[] = []
			while (i < lines.length) {
				const m = ITEM.exec(lines[i])
				if (m) {
					raw.push({ indent: m[1].replace(/\t/g, '    ').length, ordered: /\d/.test(m[2]), num: parseInt(m[2], 10) || 1, text: m[3] })
					i++
					continue
				}
				// A wrapped line of the item above (indented, not blank) joins it.
				if (raw.length && /^\s+\S/.test(lines[i]) && !FENCE.test(lines[i])) {
					raw[raw.length - 1].text += `\n${lines[i].trim()}`
					i++
					continue
				}
				break
			}
			out.push({ type: 'list', list: buildList(raw, 0, raw.length) })
			continue
		}

		para.push(line)
		i++
	}
	flush()
	return out
}

function buildList(raw: { indent: number; ordered: boolean; num: number; text: string }[], from: number, to: number): ChatList {
	const base = raw[from].indent
	const list: ChatList = { ordered: raw[from].ordered, start: raw[from].num, items: [] }
	let i = from
	while (i < to) {
		const item = raw[i]
		let end = i + 1
		while (end < to && raw[end].indent > base) end++
		list.items.push({
			html: item.text.split('\n').map(inlineHtml).join('<br>'),
			children: end > i + 1 ? buildList(raw, i + 1, end) : null,
		})
		i = end
	}
	return list
}
