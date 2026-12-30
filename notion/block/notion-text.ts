/**
 * Notion's Markdown (version 2) to and from what the editor holds.
 *
 * Notion writes formatting as tags (`<b>`, `<span color="blue_bg">`, `<callout icon="💡">`), which no
 * other Markdown has, so a plain reader shows them as text. This reads and writes Notion's.
 *
 * A text is read as pieces: a piece is what stands between two blank lines, with a tag's whole inside
 * (or a list, a table, a fence) as one. Each keeps the words Notion wrote it in, and is written back in
 * those words for as long as its blocks are as they were read. So what the editor has no way to say (the
 * width of a column, a cell's color) only goes when that very block is changed.
 *
 * What the editor has no block for (a subpage, a synced block, an equation) stays in the page as a box that
 * can be moved but not edited, and holds Notion's own words for it (`notion`).
 */

/** `more` is what Notion says of a block that the editor has no place for. It's dropped there, and `keepMore` puts it back. */
export type Json = { type: string; attrs?: Record<string, unknown>; content?: Json[]; marks?: Mark[]; text?: string; notion?: string; more?: Record<string, string> }
type Mark = { type: string; attrs?: Record<string, unknown> }
/** A piece of a page's text: Notion's words, and the blocks they are (`keys`, to compare by). */
export type Piece = { text: string; keys: string[] }

const COLORS = ['gray', 'brown', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'red']
/** `blue_bg` in Notion's Markdown is `blue_background` on a block here. */
const colorIn = (c: string | undefined) => (c && COLORS.includes(c.replace(/_bg$/, '')) ? c.replace(/_bg$/, '_background') : null)
const colorOut = (c: unknown) => (typeof c === 'string' ? c.replace(/_background$/, '_bg') : '')

/** The editor's kinds of callout, as the icon and color each has in Notion. */
const KINDS: Record<string, [icon: string, color: string]> = { note: ['ℹ️', 'blue_bg'], tip: ['💡', 'green_bg'], important: ['❗', 'purple_bg'], warning: ['⚠️', 'yellow_bg'], caution: ['🛑', 'red_bg'] }

const text = (t: string, marks: Mark[] = []): Json => ({ type: 'text', text: t, ...(marks.length && { marks }) })
const block = (type: string, attrs: Record<string, unknown>, content?: Json[]): Json => {
	const set = Object.fromEntries(Object.entries(attrs).filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== 0 && v !== false))
	return { type, ...(Object.keys(set).length && { attrs: set }), ...(content?.length && { content }) }
}

// ── Comparing ────────────────────────────────────────────────────────────────

/** A block as text that is the same however its unset attributes were saved, and without its id. */
export function keyOf(node: Json): string {
	const plain = (n: Json): unknown => {
		if (typeof n.notion === 'string') return { notion: n.notion, ...(n.attrs?.depth ? { depth: n.attrs.depth } : {}) }
		const attrs = Object.entries(n.attrs ?? {})
			.filter(([k, v]) => k !== 'id' && k !== 'unread' && v !== null && v !== undefined && v !== '' && v !== 0 && v !== false && !(v === 1 && k !== 'depth') && !(k === 'kind' && v === 'bullet'))
			.sort(([a], [b]) => (a < b ? -1 : 1))
		const kids: Json[] = []
		for (const c of n.content ?? []) {
			const last = kids.at(-1)
			if (c.type === 'text' && last?.type === 'text' && marksKey(last) === marksKey(c)) kids[kids.length - 1] = { ...last, text: last.text! + c.text! }
			else kids.push(c)
		}
		return { t: n.type, ...(n.text !== undefined && { text: n.text, m: marksKey(n) }), ...(attrs.length && { a: attrs }), ...(kids.length && { c: kids.map(plain) }) }
	}
	return JSON.stringify(plain(node))
}
const marksKey = (n: Json) =>
	(n.marks ?? [])
		.map((m) => `${m.type}:${m.attrs?.color ?? m.attrs?.href ?? ''}`)
		.sort()
		.join(' ')

// ── Reading ──────────────────────────────────────────────────────────────────

const unescapeHtml = (s: string) => s.replace(/&(lt|gt|amp|quot|#39);/g, (_, n: string) => ({ lt: '<', gt: '>', amp: '&', quot: '"', '#39': "'" })[n]!)
function attrsIn(tag: string): Record<string, string> {
	const out: Record<string, string> = {}
	for (const m of tag.matchAll(/([a-z][a-z0-9-]*)="([^"]*)"/g)) out[m[1]] = unescapeHtml(m[2])
	return out
}

const OPEN = /^<([a-z][a-z0-9_-]*)((?:\s+[a-z][a-z0-9-]*(?:="[^"]*")?)*)\s*(\/?)>/
/** Tags that stand in a line of text. Any other starts a block. */
const INLINE = new Set(['b', 'strong', 'i', 'em', 's', 'del', 'u', 'code', 'span', 'br', 'mention', 'date', 'link-preview', 'a'])
const MARKS: Record<string, string> = { b: 'strong', strong: 'strong', i: 'em', em: 'em', s: 'strikethrough', del: 'strikethrough', u: 'underline' }

/** Where the `</name>` for a tag opened before `from` starts; its own kind inside it is counted, and nothing in a code fence is. */
function closing(s: string, from: number, name: string): number {
	const re = new RegExp(`(^|\\n)(\`{3,}|~{3,})[^\\n]*\\n[\\s\\S]*?\\n\\2(?=\\n|$)|\\\\<|<(/?)${name}(?=[\\s/>])[^>]*?(/?)>`, 'g')
	re.lastIndex = from
	let depth = 1
	for (let m = re.exec(s); m; m = re.exec(s)) {
		if (m[2] !== undefined || m[0] === '\\<') continue
		if (m[3]) depth--
		else if (!m[4]) depth++
		if (!depth) return m.index
	}
	return -1
}

const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

const EMOJI = /^:[a-z][\w-]*:/i

/** A line of text, with its marks. */
export function readInline(s: string, marks: Mark[] = []): Json[] {
	const out: Json[] = []
	let run = ''
	const flush = () => {
		if (run) out.push(text(run, marks))
		run = ''
	}
	const add = (nodes: Json[]) => {
		flush()
		out.push(...nodes)
	}
	const kept = (type: string, label: string, notion: string) => add([{ type, text: label, notion, ...(marks.length && { marks }) }])
	for (let i = 0; i < s.length; ) {
		const c = s[i]
		if (c === '\\') {
			if (s[i + 1] === '\n') {
				add([{ type: 'hard_break' }])
				i += 2
			} else if (/[!-/:-@[-`{-~]/.test(s[i + 1] ?? '')) {
				run += s[i + 1]
				i += 2
			} else run += s[i++]
			continue
		}
		if (c === '\n') {
			// A line of its own is only wrapped text, but for the ones around a `<br />`.
			if (run && !run.endsWith(' ')) run += ' '
			i++
			continue
		}
		// Notion escapes these colons in plain words, so without that it's a custom emoji.
		const emoji = c === ':' ? EMOJI.exec(s.slice(i)) : null
		if (emoji) {
			kept('notion_emoji', emoji[0], emoji[0])
			i += emoji[0].length
			continue
		}
		const tag = c === '<' ? OPEN.exec(s.slice(i)) : null
		if (tag && INLINE.has(tag[1])) {
			const [whole, name, rest, self] = tag
			const at = attrsIn(rest)
			const from = i + whole.length
			if (name === 'br') {
				add([{ type: 'hard_break' }])
				i = from
				continue
			}
			const end = self ? from : closing(s, from, name)
			if (end >= 0) {
				const inside = self ? '' : s.slice(from, end)
				const after = self ? from : end + name.length + 3
				if (MARKS[name]) add(readInline(inside, [...marks, { type: MARKS[name] }]))
				else if (name === 'code') add(inside ? [text(inside, [...marks, { type: 'code' }])] : [])
				else if (name === 'span') {
					const color = colorIn(at.color)
					const mark = color && (color.endsWith('_background') ? { type: 'highlight', attrs: { color: color.replace('_background', '') } } : { type: 'textColor', attrs: { color } })
					add(readInline(inside, mark ? [...marks.filter((m) => m.type !== mark.type), mark] : marks))
				} else if (name === 'a') add(readInline(inside, at.href ? [...marks, { type: 'link', attrs: { href: at.href } }] : marks))
				else if (name === 'date') kept('notion_date', at.start ? `${day(at.start)}${at['start-time'] ? ` ${at['start-time']}` : ''}${at.end ? ` → ${day(at.end)}` : ''}` : 'Date', s.slice(i, after))
				else kept(name === 'mention' ? 'notion_mention' : 'notion_link_preview', plainOf(readInline(inside)) || at.url || 'Mention', s.slice(i, after))
				i = after
				continue
			}
		}
		if (c === '[') {
			const cite = /^\[\^(https?:[^\]]+)\]/.exec(s.slice(i))
			if (cite) {
				kept('notion_citation', '[source]', cite[0])
				i += cite[0].length
				continue
			}
			const link = linkAt(s, i)
			if (link) {
				add(readInline(link.label, [...marks, { type: 'link', attrs: { href: link.href } }]))
				i = link.end
				continue
			}
		}
		if (c === '$') {
			const math = /^\$(?!\s)((?:\\.|[^$\\\n])+?)(?<!\s)\$(?!\d)/.exec(s.slice(i))
			if (math) {
				kept('notion_equation', math[1], math[0])
				i += math[0].length
				continue
			}
		}
		const entity = c === '&' ? /^&(lt|gt|amp|quot|#39);/.exec(s.slice(i)) : null
		if (entity) {
			run += unescapeHtml(entity[0])
			i += entity[0].length
			continue
		}
		run += c
		i++
	}
	flush()
	return out
}
const plainOf = (nodes: Json[]): string => nodes.map((n) => n.text ?? (n.type === 'hard_break' ? '\n' : plainOf(n.content ?? []))).join('')

/** `[label](address)` at `i`, its label's own brackets counted. */
function linkAt(s: string, i: number): { label: string; href: string; end: number } | null {
	let depth = 0
	let j = i
	for (; j < s.length; j++) {
		if (s[j] === '\\') j++
		else if (s[j] === '[') depth++
		else if (s[j] === ']' && !--depth) break
	}
	if (s[j + 1] !== '(') return null
	let k = j + 2
	for (depth = 1; k < s.length; k++) {
		if (s[k] === '\\') k++
		else if (s[k] === '(') depth++
		else if (s[k] === ')' && !--depth) break
		else if (s[k] === '\n') return null
	}
	if (k >= s.length) return null
	return { label: s.slice(i + 1, j), href: s.slice(j + 2, k).replace(/^<|>$/g, '').replace(/\\([!-/:-@[-`{-~])/g, '$1'), end: k + 1 }
}

const LIST = /^([ \t]*)(?:([-*+])|(\d{1,9})[.)])(?:[ \t]+(?:\[([ xX])\](?=[ \t]|$)[ \t]?)?(.*)|[ \t]*)$/
const width = (indent: string) => [...indent].reduce((n, c) => n + (c === '\t' ? 4 : 1), 0)
const fenceOf = (line: string) => /^(`{3,}|~{3,})(.*)$/.exec(line)

/** The text cut into its pieces. Joined by a blank line they are the text again. */
export function piecesOf(markdown: string): string[] {
	const lines = markdown.replace(/\r\n?/g, '\n').split('\n')
	const out: string[] = []
	let at = 0
	while (at < lines.length) {
		if (!lines[at].trim()) {
			at++
			continue
		}
		let end = at + 1
		const fence = fenceOf(lines[at])
		const tag = OPEN.exec(lines[at])
		if (fence) {
			while (end < lines.length && !(lines[end].startsWith(fence[1]) && !lines[end].slice(fence[1].length).replaceAll(fence[1][0], '').trim())) end++
			end++
		} else if (lines[at].trim() === '$$') {
			while (end < lines.length && lines[end].trim() !== '$$') end++
			end++
		} else if (tag && !INLINE.has(tag[1])) {
			if (!tag[3]) {
				const rest = lines.slice(at).join('\n')
				const close = closing(rest, tag[0].length, tag[1])
				if (close >= 0) end = at + rest.slice(0, close).split('\n').length
			}
			// Anything on the last tag's own line goes with it.
		} else {
			const list = LIST.test(lines[at])
			for (; end < lines.length; end++) {
				if (lines[end].trim()) continue
				// A list goes on past a blank line when what follows is further in.
				if (!list || !/^(?: {2,}|\t)\S/.test(lines[end + 1] ?? '')) break
			}
		}
		out.push(lines.slice(at, Math.min(end, lines.length)).join('\n'))
		at = end
	}
	return out
}

const nested = (nodes: Json[], by: number): Json[] => (by ? nodes.map((n) => ({ ...n, attrs: { ...n.attrs, depth: Number(n.attrs?.depth ?? 0) + by } })) : nodes)
const read = (markdown: string): Json[] => piecesOf(markdown).flatMap(readPiece)
/** A tag's inside: its first piece is its own line of text, and the rest are the blocks in it. */
function inside(body: string): { title: Json[]; children: Json[] } {
	const [first, ...rest] = piecesOf(body)
	if (first === undefined || /^<p\s*\/>$/.test(first.trim())) return { title: [], children: rest.flatMap(readPiece) }
	// It starts with a block, so it has no line of its own.
	const tag = OPEN.exec(first)
	if ((tag && !INLINE.has(tag[1])) || LIST.test(first.split('\n')[0]) || /^(#{1,6} |> |`{3}|\||!\[|---$|\$\$$)/.test(first)) return { title: [], children: [first, ...rest].flatMap(readPiece) }
	return { title: readInline(first), children: rest.flatMap(readPiece) }
}

function readPiece(piece: string): Json[] {
	const lines = piece.split('\n')
	const first = lines[0]
	const fence = fenceOf(first)
	if (fence) {
		const code = lines.slice(1, lines.length > 1 && lines.at(-1)!.startsWith(fence[1]) ? -1 : undefined).join('\n')
		const language = fence[2].trim()
		return [block('code_block', { language: /^(txt|plain text|text)$/i.test(language) ? '' : language }, code ? [text(code)] : [])]
	}
	if (first.trim() === '$$') return [{ type: 'notion_equation', text: lines.slice(1, -1).join('\n'), notion: piece }]
	const heading = /^(#{1,6})[ \t]+(.*)$/.exec(first)
	if (heading && lines.length === 1) return [block('heading', { level: heading[1].length }, readInline(heading[2]))]
	if (/^(?:-{3,}|\*{3,}|_{3,})\s*$/.test(piece)) return [{ type: 'horizontal_rule' }]
	if (first.startsWith('![') && lines.length === 1) {
		const image = linkAt(piece, 1)
		if (image && image.end === piece.trimEnd().length) return [block('image', { src: image.href, caption: plainOf(readInline(image.label)) })]
	}
	if (first.startsWith('>')) {
		const body = lines.map((l) => l.replace(/^> ?/, '')).join('\n')
		return [{ type: 'blockquote', content: [block('paragraph', {}, readInline(body))] }]
	}
	if (first.startsWith('|') && /^\|?[\s:|-]+\|?$/.test(lines[1] ?? '')) return [pipeTable(lines)]
	if (LIST.test(first)) return listRows(lines)
	const tag = OPEN.exec(first)
	if (tag && !INLINE.has(tag[1])) return readTag(piece, tag)
	return [block('paragraph', {}, readInline(piece))]
}

function listRows(lines: string[]): Json[] {
	const rows: Json[] = []
	const indents: number[] = []
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i]
		const m = LIST.exec(line)
		if (!m) {
			if (!line.trim()) continue
			const by = /^[ \t]*/.exec(line)![0]
			if (width(by) > (indents[0] ?? 0)) {
				// A block inside an item (a picture, say), as far in as the item's own text: with it go the lines after it that are as far in, up to the next item.
				while (indents.length > 1 && indents.at(-1)! >= width(by)) indents.pop()
				const [size] = piecesOf(lines.slice(i).map((l) => (l.startsWith(by) ? l.slice(by.length) : l.trim() ? '\0' : '')).join('\n').split('\0')[0]).map((p) => p.split('\n').length)
				const own = lines.slice(i, i + size).map((l) => l.slice(by.length))
				// Only wrapped text ends where an item starts; a fence or a tag has its own end.
				const tag = OPEN.exec(own[0])
				const whole = fenceOf(own[0]) || own[0].trim() === '$$' || (tag && !INLINE.has(tag[1]))
				const next = whole ? -1 : own.findIndex((l) => LIST.test(l))
				const taken = next > 0 ? own.slice(0, next) : own
				rows.push(...nested(readPiece(taken.join('\n')), indents.length))
				i += taken.length - 1
				continue
			}
			// A line that goes on from the item above it.
			const row = rows.findLast((r) => r.type === 'flat_list_item')!
			row.content = [...(row.content ?? []), text(' '), ...readInline(line.trim())]
			continue
		}
		const indent = width(m[1])
		while (indents.length && indents.at(-1)! >= indent) indents.pop()
		const depth = indents.length
		indents.push(indent)
		const kind = m[4] !== undefined ? 'todo' : m[3] ? 'ordered' : 'bullet'
		const starts = m[3] && m[3] !== '1' && !rows.some((r) => r.attrs?.kind === 'ordered' && Number(r.attrs.depth ?? 0) === depth) ? Number(m[3]) : null
		rows.push(block('flat_list_item', { kind, depth, checked: /x/i.test(m[4] ?? ''), start: starts }, readInline(m[5] ?? '')))
	}
	return rows
}

function cellsOf(line: string): string[] {
	const out = ['']
	const row = line.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '')
	for (let i = 0; i < row.length; i++) {
		if (row[i] === '\\') out[out.length - 1] += row[i] + (row[++i] ?? '')
		else if (row[i] === '|') out.push('')
		else out[out.length - 1] += row[i]
	}
	return out.map((c) => c.trim())
}
const cell = (header: boolean, attrs: Record<string, unknown>, color: string | null, body: string): Json => ({ ...block(header ? 'table_header' : 'table_cell', attrs), content: [block('paragraph', { color }, readInline(body.trim()))] })
function pipeTable([head, , ...rows]: string[]): Json {
	const top = cellsOf(head)
	const row = (cells: string[], header: boolean): Json => ({ type: 'table_row', content: top.map((_, i) => cell(header, {}, null, cells[i] ?? '')) })
	return { type: 'table', content: [row(top, true), ...rows.filter((r) => r.trim()).map((r) => row(cellsOf(r), false))] }
}
/** The parts of `name` straight inside `body`, each with its attributes. */
function parts(body: string, name: string): { attrs: Record<string, string>; body: string }[] {
	const out: { attrs: Record<string, string>; body: string }[] = []
	const re = new RegExp(`<(${name})((?:\\s+[a-z][a-z0-9-]*="[^"]*")*)\\s*(/?)>`, 'g')
	for (let m = re.exec(body); m; m = re.exec(body)) {
		const from = m.index + m[0].length
		const end = m[3] ? from : closing(body, from, m[1])
		if (end < 0) break
		out.push({ attrs: { ...attrsIn(m[2]), tag: m[1] }, body: body.slice(from, end) })
		re.lastIndex = m[3] ? from : end + m[1].length + 3
	}
	return out
}
function tagTable(at: Record<string, string>, body: string): Json | null {
	const cols = parts(body, 'col').map((c) => c.attrs)
	const rows = parts(body.replace(/<colgroup>[\s\S]*?<\/colgroup>/, ''), 'tr')
	if (!rows.length) return null
	const table = rows.map((r, y) =>
		parts(r.body, 'td|th').map((c, x) =>
			cell(c.attrs.tag === 'th' || (at['header-row'] === 'true' && y === 0) || (at['header-column'] === 'true' && x === 0), { colwidth: Number(cols[x]?.width) ? [Number(cols[x].width)] : null }, colorIn(c.attrs.color ?? r.attrs.color ?? cols[x]?.color), c.body),
		),
	)
	const most = Math.max(...table.map((r) => r.length))
	if (!most) return null
	return { type: 'table', content: table.map((r) => ({ type: 'table_row', content: [...r, ...Array.from({ length: most - r.length }, () => cell(false, {}, null, ''))] })) }
}

function readTag(piece: string, [open, name, rest, self]: RegExpExecArray): Json[] {
	const at = attrsIn(rest)
	const end = self ? open.length : closing(piece, open.length, name)
	const kept = (label = ''): Json[] => [{ type: `notion_${name.replaceAll('-', '_')}`, text: label, notion: piece }]
	if (end < 0) return [block('paragraph', {}, readInline(piece))]
	const body = self ? '' : piece.slice(open.length, end)
	// Words after the closing tag: not a shape Notion writes, so it's left as it is.
	if (!self && piece.slice(end + name.length + 3).trim()) return kept(plainOf(readInline(body)))
	const color = colorIn(at.color)
	const line = () => plainOf(readInline(body.trim()))
	switch (name) {
		case 'p': {
			const { title, children } = inside(body)
			return [block('paragraph', { color }, title), ...nested(children, 1)]
		}
		case 'h1':
		case 'h2':
		case 'h3':
		case 'h4':
			return [block('heading', { level: Number(name[1]), color }, readInline(body.trim()))]
		case 'quote': {
			const { title, children } = inside(body)
			return [block('blockquote', { color }, [...(title.length || !children.length ? [block('paragraph', {}, title)] : []), ...children])]
		}
		case 'callout': {
			const { title, children } = inside(body)
			const kind = Object.keys(KINDS).find((k) => KINDS[k][0] === at.icon && KINDS[k][1] === at.color)
			const icon = !at.icon ? null : /^(https:|\/)/.test(at.icon) ? { type: 'picture', src: at.icon } : { type: 'emoji', emoji: at.icon }
			return [block('callout', { kind, icon, color: kind ? null : color }, [...(title.length || !children.length ? [block('paragraph', {}, title)] : []), ...children])]
		}
		case 'toggle': {
			const { title, children } = inside(body)
			return [block('toggle', { color }, [block('toggle_summary', { heading: Number(at.heading?.[1] ?? 0) }, title), ...children])]
		}
		case 'todo': {
			const { title, children } = inside(body)
			return [block('flat_list_item', { kind: 'todo', checked: at.checked === 'true', color }, title), ...nested(children, 1)]
		}
		case 'ul':
		case 'ol':
			return parts(body, 'li').flatMap((li, i) => {
				const { title, children } = inside(li.body)
				const row = block('flat_list_item', { kind: name === 'ol' ? 'ordered' : 'bullet', color: colorIn(li.attrs.color), start: name === 'ol' && !i && Number(at.start) > 1 ? Number(at.start) : null }, title)
				return [name === 'ol' && at.type ? { ...row, more: { type: at.type } } : row, ...nested(children, 1)]
			})
		case 'columns': {
			const columns = parts(body, 'column')
			// There are no columns inside columns here, and would take the inner ones apart.
			if (columns.length < 2 || columns.some((c) => /(^|\n)<columns>/.test(c.body))) return kept(line())
			return [{ type: 'column_list', content: columns.map((c) => {
				const blocks = read(c.body)
				return block('column', { width: c.attrs.ratio ? Math.round(Number(c.attrs.ratio) * columns.length) / 100 : null }, blocks.length ? blocks : [{ type: 'paragraph' }])
			}) }]
		}
		case 'table': {
			const table = tagTable(at, body)
			return table ? [at['fit-page-width'] ? { ...table, more: { 'fit-page-width': at['fit-page-width'] } } : table] : kept()
		}
		case 'image':
			return at.source ? [block('image', { src: at.source, caption: line(), color })] : kept(line())
		case 'video':
			return at.source && /\.(mp4|m4v|webm|mov)([?#]|$)/i.test(at.source) ? [{ ...block('video', { src: at.source, title: line() }), ...(at.color && { more: { color: at.color } }) }] : kept(line() || at.source)
		case 'audio':
			return at.source ? [{ ...block('audio', { src: at.source, name: line() }), ...(at.color && { more: { color: at.color } }) }] : kept(line())
		default:
			return kept(line() || at.alt || at.source || '')
	}
}

/** Footnotes, which Notion hasn't got: they're `[^1]` in its text, and `[^1]: …` for the footnote itself. */
function footnotes(blocks: Json[]): Json[] {
	const labels = new Set<string>()
	const notes = blocks.map((b): Json => {
		const first = b.type === 'paragraph' && b.content?.[0]?.type === 'text' ? b.content[0] : null
		const m = first && !first.marks ? /^\[\^([^\s\]]+)\]:[ ]?/.exec(first.text!) : null
		if (!m) return b
		labels.add(m[1])
		const left = first!.text!.slice(m[0].length)
		return { ...b, type: 'footnote', attrs: { ...b.attrs, label: m[1] }, content: [...(left ? [text(left)] : []), ...b.content!.slice(1)] }
	})
	if (!labels.size) return blocks
	const refs = (n: Json): Json[] => {
		if (n.content) return [{ ...n, content: n.type === 'code_block' ? n.content : n.content.flatMap(refs) }]
		if (n.type !== 'text' || n.marks?.some((m) => m.type === 'code')) return [n]
		return n.text!.split(/(\[\^[^\s\]]+\])/).flatMap((t): Json[] => {
			const label = /^\[\^(.+)\]$/.exec(t)?.[1]
			return label && labels.has(label) ? [{ type: 'footnote_ref', attrs: { label } }] : t ? [{ ...n, text: t }] : []
		})
	}
	return notes.flatMap(refs)
}

/** What to call a block that's kept as it is, and the address it holds. */
export function keptOf(type: string, notion: string): { name: string; source: string } {
	const [, tag = '', rest = ''] = /^<([\w-]+)([^>]*)>/.exec(notion) ?? []
	const at = attrsIn(rest)
	const name = ((tag === 'unknown' && at.alt) || type.replace(/^notion_/, '')).replace(/[_-]+/g, ' ')
	return { name: name === 'pdf' ? 'PDF' : name.charAt(0).toUpperCase() + name.slice(1), source: at.source ?? at.url ?? '' }
}

export type PageText = { doc: Json; pieces: Piece[] }
export function readNotion(markdown: string): PageText {
	const texts = piecesOf(markdown)
	const sizes: number[] = []
	const blocks = footnotes(
		texts.flatMap((t) => {
			const got = readPiece(t)
			sizes.push(got.length)
			return got
		}),
	)
	let at = 0
	const pieces = texts.map((t, i) => ({ text: t, keys: blocks.slice(at, (at += sizes[i])).map(keyOf) }))
	return { doc: { type: 'doc', content: blocks.length ? blocks : [{ type: 'paragraph' }] }, pieces }
}

// ── Writing ──────────────────────────────────────────────────────────────────

const quoteAttr = (v: string) => v.replaceAll('&', '&amp;').replaceAll('"', '&quot;')
const tagOf = (name: string, attrs: Record<string, string | number | null | undefined> = {}) =>
	`<${name}${Object.entries(attrs)
		.filter(([, v]) => v !== null && v !== undefined && v !== '')
		.map(([k, v]) => ` ${k}="${quoteAttr(String(v))}"`)
		.join('')}>`
const wrap = (open: string, inner: string) => `${open}\n${inner}\n</${/^<([a-z0-9-]+)/.exec(open)![1]}>`
/** Text with every character that means something to Notion escaped. */
const escape = (t: string) => t.replace(/[\\*_~`$[\]<|^]|&(?=#?\w+;)|=(?==)|:(?=[a-z][\w-]*:)/gi, '\\$&')
const address = (href: string) => href.replace(/[\s()<>\\]/g, (c) => ({ '(': '%28', ')': '%29', '<': '%3C', '>': '%3E', '\\': '%5C' })[c] ?? encodeURIComponent(c))

/** The order tags go round a word, outermost first. */
const ORDER = ['textColor', 'highlight', 'strong', 'em', 'strikethrough', 'underline', 'code']
const TAGS: Record<string, string> = { strong: 'b', em: 'i', strikethrough: 's', underline: 'u' }

export function writeInline(nodes: Json[] = []): string {
	const link = (n: Json) => String(n.marks?.find((m) => m.type === 'link')?.attrs?.href ?? '')
	let out = ''
	for (let i = 0; i < nodes.length; ) {
		const href = link(nodes[i])
		let run = ''
		do run += writeLeaf(nodes[i++])
		while (i < nodes.length && link(nodes[i]) === href)
		out += href && run ? `[${run}](${address(href)})` : run
	}
	return out
}
function writeLeaf(n: Json): string {
	const marks = [...(n.marks ?? [])].sort((a, b) => ORDER.indexOf(b.type) - ORDER.indexOf(a.type))
	const code = marks.some((m) => m.type === 'code')
	let s = ''
	if (typeof n.notion === 'string') s = n.notion
	else if (n.type === 'text') s = code ? n.text! : escape(n.text!).replaceAll('\n', '<br />')
	else if (n.type === 'hard_break') return '<br />'
	else if (n.type === 'footnote_ref') return `\\[^${String(n.attrs?.label)}\\]`
	else if (n.type === 'inline_image') s = `[${escape(String(n.attrs?.alt || 'Image'))}](${address(String(n.attrs?.src))})`
	else if (n.type === 'mention') s = escape(String(n.attrs?.label ?? ''))
	else s = escape(plainOf([n]))
	for (const m of marks) {
		if (m.type === 'code') s = `<code>${s}</code>`
		else if (TAGS[m.type]) s = `<${TAGS[m.type]}>${s}</${TAGS[m.type]}>`
		// Notion's words have one color each, a text color or a background.
		else if (m.type === 'highlight') s = `<span color="${String(m.attrs?.color ?? 'yellow')}_bg">${s}</span>`
		else if (m.type === 'textColor' && !marks.some((x) => x.type === 'highlight')) s = `<span color="${String(m.attrs?.color)}">${s}</span>`
	}
	return s
}
/** A block's own line of text: nothing at its edges, and not taken for a list or a heading. */
const line = (n: Json) =>
	writeInline(n.content)
		.replace(/^(?:\s|<br \/>)+|(?:\s|<br \/>)+$/g, '')
		.replace(/^(#{1,6}(?=\s|$)|>|[-+](?=\s|$|-)|:{3})/, '\\$1')
		.replace(/^(\d{1,9})([.)])(?=\s|$)/, '$1\\$2')

type Tree = { node: Json; children: Tree[] }
/** Blocks in a row, each with how far in it is, as blocks inside blocks. */
function treeOf(nodes: Json[]): Tree[] {
	const out: Tree[] = []
	const open: { depth: number; tree: Tree }[] = []
	for (const node of nodes) {
		const depth = Number(node.attrs?.depth ?? 0)
		while (open.length && open.at(-1)!.depth >= depth) open.pop()
		const tree: Tree = { node, children: [] }
		;(open.at(-1)?.tree.children ?? out).push(tree)
		open.push({ depth, tree })
	}
	return out
}
const isRow = (t: Tree) => t.node.type === 'flat_list_item'
const plainImage = (t: Tree): boolean => t.node.type === 'image' && !t.node.attrs?.color && !t.children.length
/** Whether a row can be written with a dash: no color, and nothing but such rows and pictures inside it. */
const plainRow = (t: Tree): boolean => isRow(t) && !t.node.attrs?.color && !t.node.more && t.children.every((c) => plainRow(c) || plainImage(c))
/** A picture in a list, as Notion writes it: its address as it is, but for quotes. */
function imageLine({ attrs: a = {} }: Json): string {
	const caption = escape(String(a.caption ?? a.alt ?? '')).replaceAll('\n', '<br />')
	const open = `<image source="${String(a.src ?? '').replaceAll('"', '%22')}"`
	return caption ? `${open}>${caption}</image>` : `${open} />`
}

function rowLines(rows: Tree[], indent = ''): string[] {
	let n = 0
	return rows.flatMap(({ node, children }) => {
		if (node.type === 'image') {
			n = 0
			return [`${indent}${imageLine(node)}`]
		}
		const kind = node.attrs?.kind ?? 'bullet'
		n = kind === 'ordered' ? (n ? n + 1 : Number(node.attrs?.start ?? 1)) : 0
		const mark = kind === 'ordered' ? `${n}.` : '-'
		const box = kind === 'todo' ? ` [${node.attrs?.checked ? 'x' : ' '}]` : ''
		return [`${indent}${mark}${box} ${line(node)}`.trimEnd(), ...rowLines(children, `${indent}${' '.repeat(mark.length + 1)}`)]
	})
}
const withInside = (title: string, children: Tree[]) => [title || '<p />', ...writeTrees(children)].join('\n\n')

function writeTrees(trees: Tree[]): string[] {
	const out: string[] = []
	for (let i = 0; i < trees.length; ) {
		const t = trees[i]
		if (!isRow(t)) {
			out.push(...writeBlock(t))
			i++
			continue
		}
		// Rows of one kind side by side are one list; one that needs a tag gives its list tags.
		const kind = t.node.attrs?.kind ?? 'bullet'
		let end = i
		while (end < trees.length && isRow(trees[end]) && (trees[end].node.attrs?.kind ?? 'bullet') === kind) end++
		const rows = trees.slice(i, end)
		if (rows.every(plainRow)) out.push(rowLines(rows).join('\n'))
		else if (kind === 'todo') for (const r of rows) out.push(wrap(tagOf('todo', { checked: String(!!r.node.attrs?.checked), color: colorOut(r.node.attrs?.color) }), withInside(line(r.node), r.children)))
		else out.push(wrap(kind === 'ordered' ? tagOf('ol', { type: rows.find((r) => r.node.more)?.node.more!.type, start: Number(rows[0].node.attrs?.start) > 1 ? Number(rows[0].node.attrs!.start) : null }) : '<ul>', rows.map((r) => wrap(tagOf('li', { color: colorOut(r.node.attrs?.color) }), withInside(line(r.node), r.children))).join('\n')))
		i = end
	}
	return out
}

function writeBlock({ node, children }: Tree): string[] {
	const a = node.attrs ?? {}
	const color = colorOut(a.color)
	const after = () => writeTrees(children)
	if (typeof node.notion === 'string') return [node.notion, ...after()]
	/** The first block's line, and what comes after it. */
	const split = (nodes: Json[]): string => {
		const [first, ...rest] = nodes
		const own = first?.type === 'paragraph' && !first.attrs?.color && !Number(rest[0]?.attrs?.depth ?? 0)
		return withInside(own ? line(first) : '', treeOf(own ? rest : nodes))
	}
	switch (node.type) {
		case 'paragraph': {
			const own = line(node)
			// Spaces it starts with only last inside a tag.
			const [spaces] = own ? /^[ \t]*/.exec(String(node.content?.[0]?.text ?? ''))! : ['']
			if (!color && !children.length && !spaces) return [own || '<p />']
			return [wrap(tagOf('p', { color }), withInside(spaces + own, children))]
		}
		case 'heading': {
			const level = Math.min(4, Number(a.level ?? 1))
			const own = line(node)
			if (!own) return ['<p />', ...after()]
			return [color ? wrap(tagOf(`h${level}`, { color }), own) : `${'#'.repeat(level)} ${own.replace(/^\\(?=[#>+-])/, '')}`, ...after()]
		}
		case 'footnote':
			return [`\\[^${String(a.label)}\\]: ${writeInline(node.content).trim()}`, ...after()]
		case 'blockquote': {
			const kids = node.content ?? []
			const own = kids.length === 1 && kids[0].type === 'paragraph' && !kids[0].attrs?.color ? line(kids[0]) : ''
			return [own && !color ? `> ${own}` : wrap(tagOf('quote', { color }), split(kids)), ...after()]
		}
		case 'callout': {
			const kind = KINDS[String(a.kind ?? '')]
			const icon = a.icon as { type?: string; emoji?: string; src?: string } | string | null | undefined
			const own = typeof icon === 'string' ? (icon.includes(':') ? '' : icon) : (icon?.emoji ?? (icon?.type === 'picture' ? icon.src : ''))
			return [wrap(tagOf('callout', { icon: own || kind?.[0] || (icon ? 'ℹ️' : ''), color: color || kind?.[1] }), split(node.content ?? [])), ...after()]
		}
		case 'toggle': {
			const [summary, ...kids] = node.content ?? []
			const level = Number(summary?.attrs?.heading ?? 0)
			return [wrap(tagOf('toggle', { heading: level ? `h${level}` : '', color }), withInside(summary ? line(summary) : '', treeOf(kids))), ...after()]
		}
		case 'code_block': {
			const code = plainOf(node.content ?? [])
			const longest = Math.max(2, ...[...code.matchAll(/`{3,}/g)].map((m) => m[0].length))
			const fence = '`'.repeat(longest + 1)
			return [`${fence}${String(a.language || 'txt')}\n${code}\n${fence}`, ...after()]
		}
		case 'horizontal_rule':
			return ['---', ...after()]
		case 'image':
			if (color) return [`${tagOf('image', { source: String(a.src ?? ''), color })}${escape(String(a.caption ?? a.alt ?? ''))}</image>`, ...after()]
			return [`![${escape(String(a.caption ?? a.alt ?? ''))}](${address(String(a.src ?? ''))})`, ...after()]
		case 'video':
		case 'audio':
		case 'embed': {
			const caption = String(a.title ?? a.name ?? '')
			const open = tagOf(node.type, { source: String(a.src ?? a.href ?? ''), ...node.more })
			return [caption ? wrap(open, escape(caption)) : open.replace(/>$/, ' />'), ...after()]
		}
		case 'column_list': {
			const columns = node.content ?? []
			const widths = columns.map((c) => Number(c.attrs?.width ?? 1))
			const all = widths.reduce((x, y) => x + y, 0)
			const even = widths.every((w) => Math.abs(w - widths[0]) < 0.001)
			return [wrap('<columns>', columns.map((c, i) => wrap(tagOf('column', { ratio: even ? null : Math.round((widths[i] / all) * 10_000) / 100 }), writeTrees(treeOf(c.content ?? [])).join('\n\n'))).join('\n')), ...after()]
		}
		case 'table':
			return [writeTable(node), ...after()]
		default:
			return [escape(plainOf([node])) || '<p />', ...after()]
	}
}

function writeTable(table: Json): string {
	const rows = (table.content ?? []).map((r) => r.content ?? [])
	const inner = (c: Json) => (c.content ?? []).map((p) => writeInline(p.content).trim()).filter(Boolean).join('<br />')
	const color = (c: Json) => colorOut(c.content?.find((p) => p.attrs?.color)?.attrs?.color)
	const header = (c: Json) => c.type === 'table_header'
	const topRow = rows[0]?.every(header) ?? false
	const firstColumn = rows.length > 1 && rows.every((r) => r[0] && header(r[0]))
	const widths = (rows[0] ?? []).map((c) => (c.attrs?.colwidth as number[] | null | undefined)?.[0])
	if (!table.more && topRow && !firstColumn && !widths.some(Boolean) && !rows.flat().some(color)) {
		const row = (cells: string[]) => `| ${cells.join(' | ')} |`
		return [row(rows[0].map(inner)), row(rows[0].map(() => '---')), ...rows.slice(1).map((r) => row(r.map(inner)))].join('\n')
	}
	const cols = widths.some(Boolean) ? `<colgroup>\n${widths.map((w) => tagOf('col', { width: w }).replace(/>$/, ' />')).join('\n')}\n</colgroup>\n` : ''
	return wrap(tagOf('table', { ...table.more, 'header-row': String(topRow), 'header-column': String(firstColumn) }), cols + rows.map((r) => wrap('<tr>', r.map((c) => wrap(tagOf('td', { color: color(c) }), inner(c))).join('\n'))).join('\n'))
}

/** The page as pieces of Notion's Markdown: those of `was` whose blocks are unchanged as they were written, the rest anew. */
export function writeNotion(doc: Json, was: Piece[] = []): Piece[] {
	const blocks = doc.content ?? []
	const keys = blocks.map(keyOf)
	const deep = (i: number) => Number(blocks[i]?.attrs?.depth ?? 0) > 0
	const used = new Set<number>()
	const starting = new Map<string, number[]>()
	was.forEach((p, i) => p.keys.length && starting.set(p.keys[0], [...(starting.get(p.keys[0]) ?? []), i]))
	const out: Piece[] = []
	let whole = blocks
	const write = (fresh: number[]) => {
		// One piece for each block at the top with what's in it, so a change stays as small as it can be.
		const nodes = fresh.map((i) => whole[i])
		const trees = treeOf(nodes)
		let at = 0
		const size = (t: Tree): number => 1 + t.children.reduce((n, c) => n + size(c), 0)
		for (let i = 0; i < trees.length; ) {
			let end = i + 1
			if (isRow(trees[i])) while (end < trees.length && isRow(trees[end]) && (trees[end].node.attrs?.kind ?? 'bullet') === (trees[i].node.attrs?.kind ?? 'bullet')) end++
			const group = trees.slice(i, end)
			const count = group.reduce((n, t) => n + size(t), 0)
			const mine = fresh.slice(at, at + count).map((k) => keys[k])
			// Some write as several pieces (a heading with blocks under it): the first stands for them all.
			const texts = writeTrees(group)
			texts.forEach((t, k) => out.push({ text: t, keys: k ? [] : mine }))
			at += count
			i = end
		}
	}
	// Which blocks are as they were, and the runs between them that aren't.
	const plan: (Piece | number[])[] = []
	let fresh: number[] = []
	const flush = () => {
		if (fresh.length) plan.push(fresh)
		fresh = []
	}
	let next = 0
	for (let i = 0; i < blocks.length; ) {
		const fits = (starting.get(keys[i]) ?? []).filter((p) => !used.has(p) && was[p].keys.every((k, n) => k === keys[i + n]) && !deep(i) && !deep(i + was[p].keys.length))
		const pick = fits.find((p) => p >= next) ?? fits[0]
		if (pick === undefined) {
			fresh.push(i++)
			continue
		}
		flush()
		used.add(pick)
		next = pick + 1
		plan.push(was[pick])
		i += was[pick].keys.length
	}
	flush()
	whole = keepMore(blocks, new Set(plan.filter(Array.isArray).flat()), was.filter((_, i) => !used.has(i)))
	for (const p of plan) if (Array.isArray(p)) write(p); else out.push(p)
	keepComments(out, was)
	// A page with one empty line is an empty page.
	return out.length === 1 && out[0].text === '<p />' && !was.length ? [] : out
}
/** Gives the blocks written anew what the editor has no place for (`more`), from the blocks they were: first those that are the same, then the rest in order. */
function keepMore(blocks: Json[], fresh: Set<number>, gone: Piece[]): Json[] {
	const old = gone.filter((p) => /<ol\b[^>]*\btype=|<table\b[^>]*\bfit-page-width=|<(?:video|audio)\b[^>]*\bcolor=/.test(p.text)).length ? gone.flatMap((p) => read(p.text)) : []
	if (!old.length) return blocks
	const kindOf = (n: Json) => (n.type === 'flat_list_item' ? (n.attrs?.kind === 'ordered' ? 'ordered' : '') : ['table', 'video', 'audio'].includes(n.type) ? n.type : '')
	const all = (nodes: Json[]): Json[] => nodes.flatMap((n) => [...(kindOf(n) ? [n] : []), ...all(n.content ?? [])])
	const were = all(old)
	const are = all(blocks.filter((_, i) => fresh.has(i)))
	const more = new Map<Json, Record<string, string>>()
	for (const kind of new Set(were.map(kindOf))) {
		const a = were.filter((n) => kindOf(n) === kind)
		const b = are.filter((n) => kindOf(n) === kind)
		const pair = (x: Json, y: Json): void => void (x.more && more.set(y, x.more))
		const same = (x?: Json, y?: Json) => !!x && !!y && keyOf(x) === keyOf(y)
		while (same(a[0], b[0])) pair(a.shift()!, b.shift()!)
		while (same(a.at(-1), b.at(-1))) pair(a.pop()!, b.pop()!)
		while (a.length && b.length) pair(a.shift()!, b.shift()!)
	}
	const put = (n: Json): Json => {
		const content = n.content?.map(put)
		return { ...n, ...(content && { content }), ...(more.has(n) && { more: more.get(n) }) }
	}
	return more.size ? blocks.map((n, i) => (fresh.has(i) ? put(n) : n)) : blocks
}
/** A comment is on words, which Notion marks with a tag round them: in a block written anew, the same words get their mark back. */
function keepComments(out: Piece[], was: Piece[]): void {
	const left = new Set(out)
	const gone = was.filter((p) => !left.has(p)).flatMap((p) => [...p.text.matchAll(/<span\b[^>]*?\bdiscussion-urls="([^"]*)"[^>]*>([^<]+)<\/span>/g)])
	const before = new Set(was)
	for (const [, urls, words] of gone) {
		const homes = out.flatMap((p, i) => (!before.has(p) && p.text.split(words).length === 2 && !p.text.startsWith('```') ? [i] : []))
		if (homes.length !== 1) continue
		const p = out[homes[0]]
		out[homes[0]] = { ...p, text: p.text.replace(words, () => `<span discussion-urls="${urls}">${words}</span>`) }
	}
}

/** What was sent, in the words Notion answered with: as many pieces came back as went, so each is the same blocks. */
export function answered(sent: Piece[], markdown: string): Piece[] {
	const texts = piecesOf(markdown)
	return texts.length === sent.length ? texts.map((t, i) => ({ text: t, keys: sent[i].keys })) : readNotion(markdown).pieces
}

/** The subpages, databases and other things in a text that would be deleted in Notion if a save left them out: each one's address and its words. */
export function holds(markdown: string): { url: string; text: string }[] {
	return [...markdown.matchAll(/<(page|database|folder|unknown)\b[^>]*?\burl="([^"]*)"[^>]*?(\/?)>/g)].map((m) => {
		const from = m.index + m[0].length
		const end = m[3] ? from : closing(markdown, from, m[1])
		return { url: m[2], text: markdown.slice(m.index, m[3] || end < 0 ? from : end + m[1].length + 3) }
	})
}
