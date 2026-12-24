/**
 * A stored page (the editor's JSON) read for a preview without the editor: its first picture, whether
 * it has anything in it, and its opening text. No ProseMirror, schema or Svelte, so a list or a card
 * that only reads a page this way (`@parasolui/editor/preview-json`) carries none of the editor's
 * code; drawing the page itself is `@parasolui/editor/preview` and PagePreview.
 */
import { defaults } from '../core/services'

type Json = { type?: string; attrs?: Record<string, unknown>; content?: Json[]; text?: string }

/** The first picture in a stored page (the editor's JSON), as an address to load, or null. */
export function firstImage(json: unknown): string | null {
	const walk = (n: Json | undefined): string | null => {
		if (!n || typeof n !== 'object') return null
		if (n.type === 'image' && typeof n.attrs?.src === 'string' && n.attrs.src) return defaults.mediaPaths.url(n.attrs.src)
		for (const c of n.content ?? []) {
			const hit = walk(c)
			if (hit) return hit
		}
		return null
	}
	return walk(json as Json)
}

/** Whether a stored page has anything in it (more than one empty paragraph). */
export function hasContent(json: unknown): boolean {
	const top = (json as Json | null)?.content
	if (!Array.isArray(top) || !top.length) return false
	return !(top.length === 1 && top[0].type === 'paragraph' && !top[0].content?.length)
}

/** A stored page's opening text, for a one-line preview (a mail list's snippet): its words in order, blocks joined by a space, up to `max` characters. */
export function previewText(json: unknown, max = 240): string {
	let out = ''
	const walk = (n: Json) => {
		if (out.length >= max || !n || typeof n !== 'object') return
		if (typeof n.text === 'string') out += n.text
		else if (n.type === 'hard_break') out += ' '
		const kids = n.content ?? []
		for (const c of kids) walk(c)
		if (kids.length && n.type !== 'doc' && !out.endsWith(' ')) out += ' '
	}
	walk(json as Json)
	return out.replace(/\s+/g, ' ').trim().slice(0, max)
}
