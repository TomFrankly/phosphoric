// The mention chip's icon: a set's icon by name as before, or the thing's own icon (a page's emoji,
// picture or coloured icon), drawn by the kit's Icon as the sidebar and the page draw it.
import { afterEach, describe, expect, it } from 'vitest'
import { Schema } from 'prosemirror-model'
import { flushSync } from 'svelte'
import { MentionView } from './mention-view'
import { mentionSpec } from '../extensions/mention/core'
import type { MentionSource } from '../core/services'

const schema = new Schema({ nodes: { doc: { content: 'text*' }, text: {}, mention: mentionSpec } })
const chip = (id: string) => schema.nodes.mention.create({ id, label: 'made' })

let shown: MentionView[] = []
afterEach(() => {
	shown.forEach((v) => v.destroy())
	shown = []
})

function draw(source: MentionSource, id = 'page:1') {
	const v = new MentionView(chip(id), source)
	shown.push(v)
	document.body.append(v.dom)
	flushSync()
	return v.dom
}

describe('mention chip icons', () => {
	it('draws an emoji the thing has as its own icon', () => {
		const dom = draw({ search: () => [], get: () => ({ label: 'Launch plan', icon: { type: 'emoji', emoji: '🚀' } }) })
		expect(dom.querySelector('.pm-mention-icon')?.textContent).toContain('🚀')
		expect(dom.querySelector('.pm-mention-text')?.textContent).toBe('Launch plan')
	})
	it('draws again when the icon changes, from a name to an emoji and back', () => {
		let icon: string | { type: 'emoji'; emoji: string } = 'lucide:table'
		const dom = draw({ search: () => [], get: () => ({ label: 'Tasks', icon }) })
		expect(dom.querySelector('.pm-mention-icon')?.textContent).not.toContain('🗂')
		icon = { type: 'emoji', emoji: '🗂️' }
		shown[0].render()
		flushSync()
		expect(dom.querySelector('.pm-mention-icon')?.textContent).toContain('🗂')
		icon = 'lucide:table'
		shown[0].render()
		flushSync()
		expect(dom.querySelector('.pm-mention-icon')?.textContent).not.toContain('🗂')
	})
})
