/**
 * Blocks the editor can only show. A store that keeps its pages in another app can say more of one than its
 * name (`PageStore.kept`): a still for a video, and where it opens.
 */
import type { Node } from 'prosemirror-model'
import type { Extension } from '@parasolui/editor'

export type Kept = {
	name: string
	text?: string
	/** A picture of a video, whose site has to let a canvas have it. */
	still?: string
	/** Its buttons. A still does what the first does. */
	buttons?: { label: string; /** `pos` is where the block is in `doc`. */ run(doc: Node, pos: number): void }[]
}

const element = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text = ''): HTMLElementTagNameMap[K] => Object.assign(document.createElement(tag), { className, textContent: text })

type Button = NonNullable<Kept['buttons']>[number]

function draw(kept: Kept, dom: HTMLElement, press: (button: Button) => void) {
	const { buttons = [] } = kept
	const button = (what: Button, className: string, text = '') => {
		const b = element('button', className, text)
		b.type = 'button'
		b.addEventListener('click', () => press(what))
		return b
	}
	const head = element('div', 'kept-head')
	head.append(element('span', 'pm-unsupported-name', kept.name), ...buttons.map((b) => button(b, 'kept-button', b.label)))
	dom.append(head)
	if (kept.still && buttons[0]) {
		const still = button(buttons[0], 'kept-still')
		still.setAttribute('aria-label', `${kept.text || kept.name}: ${buttons[0].label}`)
		const img = element('img', '')
		img.alt = ''
		img.referrerPolicy = 'no-referrer'
		// With no picture to show, the box is only as tall as its words.
		img.addEventListener('error', () => still.remove())
		img.crossOrigin = 'anonymous'
		img.src = kept.still
		const play = element('span', 'kept-play')
		play.innerHTML = '<svg viewBox="0 0 11 12" aria-hidden="true"><polygon points="0,0 11,6 0,12" /></svg>'
		still.append(img, play)
		dom.append(still)
	}
	if (kept.text) dom.append(element('span', 'pm-unsupported-text', kept.text))
}

export const keptBlocks = (look: (block: unknown) => Kept | null): Extension => ({
	name: 'kept-blocks',
	nodeViews: () => ({
		unsupported_block: (node, view, getPos) => {
			const dom = element('div', 'pm-unsupported')
			dom.contentEditable = 'false'
			const json = node.attrs.json as { type?: string; text?: string } | null
			const kept = look(json) ?? { name: `${json?.type ?? 'Block'}: can’t be edited here`, text: json?.text }
			draw(kept, dom, (button) => {
				const pos = getPos()
				if (pos !== undefined) button.run(view.state.doc, pos)
			})
			return {
				dom,
				stopEvent: (e) => e.type !== 'dragstart' && e.target instanceof Element && !!e.target.closest('button'),
				ignoreMutation: () => true,
			}
		},
	}),
})
