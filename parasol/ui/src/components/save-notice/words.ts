import type { KeptCopy } from '../../copies.svelte'

const textOf = (doc: unknown): string => {
	const lines: string[] = []
	let line = ''
	const end = () => {
		if (line) lines.push(line)
		line = ''
	}
	const walk = (node: unknown) => {
		if (Array.isArray(node)) return node.forEach(walk)
		if (!node || typeof node !== 'object') return
		const { text, type, attrs, content } = node as { text?: unknown; type?: string; attrs?: Record<string, unknown>; content?: unknown }
		if (typeof text === 'string') return void (line += text)
		if (type === 'hardBreak') return end()
		if (!Array.isArray(content)) {
			// A picture, a link's card or another block with no words: what it points at.
			const what = [attrs?.label, attrs?.alt, attrs?.src, attrs?.url, attrs?.href].filter((v) => typeof v === 'string' && v)
			if (what.length) line += what.join(' ')
			return
		}
		const holdsText = content.some((n) => typeof (n as { text?: unknown })?.text === 'string')
		if (holdsText) end()
		content.forEach(walk)
		if (holdsText) end()
	}
	walk(doc)
	end()
	return lines.join('\n')
}
const plainText = (v: unknown): string => (v === null || v === undefined ? '' : typeof v === 'string' ? v : Array.isArray(v) && v.every((x) => typeof x !== 'object') ? v.join(', ') : typeof v === 'object' ? JSON.stringify(v, null, 2) : String(v))

/** A kept copy as text a person can paste: a page's words, a value, or what was saved as it is. */
export function copyText(copy: Pick<KeptCopy, 'value'>): string {
	const value = copy.value
	if (!value || typeof value !== 'object') return plainText(value)
	const { body, values, type } = value as { body?: unknown; values?: Record<string, unknown>; type?: unknown }
	if (type === 'doc') return textOf(value) || plainText(value)
	if (body === undefined && !values) return plainText(value)
	const own = Object.entries(values ?? {})
	const parts = own.length === 1 ? [plainText(own[0][1])] : own.map(([name, v]) => `${name}: ${plainText(v)}`)
	if (body !== undefined) parts.push(typeof body === 'string' ? body : textOf(body) || plainText(body))
	return parts.filter(Boolean).join('\n')
}

/** What a kept copy is, in a sentence or two. */
export function copyWords(copy: KeptCopy): string {
	const it = copy.label ? `“${copy.label}”` : ''
	const kept = (what: string) => (copy.unkept ? `This browser has no room to keep ${what}, so copy it before you close the tab.` : `${what[0].toUpperCase()}${what.slice(1)} is kept here.`)
	if (copy.why === 'changed') return `${it || 'Something'} was changed in two places at once. ${kept('the version that isn’t showing')}`
	if (copy.why === 'gone') return `${it || 'Something'} was deleted while you were changing it. ${kept('what you wrote')}`
	if (copy.why === 'older') return `${it || 'Something'} has changed since you closed the app. ${kept('what you wrote before then')}`
	if (copy.why === 'refused') return `A change${it && ` to ${it}`} couldn’t be saved. ${kept('what you wrote')}`
	return copy.unkept ? 'The app couldn’t open some saved data. This browser has no room to keep it, so download it before you close the tab.' : 'Saved data the app couldn’t open is kept here.'
}
