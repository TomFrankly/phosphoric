/**
 * Page blocks against a real `@parasolui/tree`: the block draws its page live, `/page` makes a
 * child, delete trashes and undo restores, cut and paste moves, a copy links, the editor follows
 * changes made in the tree, and Markdown reads and writes the block.
 */
import { NodeSelection } from 'prosemirror-state';
import { describe, expect, it, vi } from 'vitest';
import { pagesService, Tree, type TreeNode } from '@parasolui/tree';
import { doc, editorWith, expectDoc, p, page, paste, press } from '../../testing';
import { BLOCKS_TYPE, fromMarkdown, loadDoc, schema, writeMarkdown } from '../../index';
import { insertPage } from './commands';

function setup() {
	const tree = new Tree<TreeNode>([
		{ id: 'home', parent: null, order: 'V', kind: 'page', title: 'Home' },
		{ id: 'starry', parent: 'home', order: 'V', kind: 'page', title: 'Starry Night', icon: 'lucide:zap' },
		{ id: 'irises', parent: 'home', order: 'W', kind: 'page', title: 'Irises' },
		{ id: 'away', parent: null, order: 'W', kind: 'page', title: 'Away' },
	])
	const open = vi.fn()
	const pages = pagesService(tree, { open })
	const kids = (id: string) => tree.children(id).map((n) => n.id)
	const editor = (body: Parameters<typeof editorWith>[0], self = 'home') => editorWith(body, { editor: { page: self, services: { pages } } })
	return { tree, pages, open, kids, editor }
}

const flush = () => new Promise((r) => setTimeout(r))
const selectBlock = (view: ReturnType<typeof editorWith>, index: number) => {
	let pos = 0
	for (let i = 0; i < index; i++) pos += view.state.doc.child(i).nodeSize
	view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)))
}

describe('page blocks', () => {
	it('draw their page’s icon and title from the tree, and follow a rename', () => {
		const { editor, pages } = setup()
		const view = editor(doc(p('Intro'), page('starry', 'Old name')))
		const block = view.dom.querySelector('.pm-page')!
		expect(block.getAttribute('data-page')).toBe('starry')
		expect(block.querySelector('.pm-page-title')!.textContent).toBe('Starry Night')
		expect(block.querySelector('.pm-page-icon')!.childNodes.length).toBeGreaterThan(0)
		pages.rename('starry', 'Starry!')
		expect(block.querySelector('.pm-page-title')!.textContent).toBe('Starry!')
	})

	it('draw the page’s own icon value (a color, an emoji, a picture) and follow a change', () => {
		const { editor, tree } = setup()
		const view = editor(doc(page('starry', 'Starry Night')))
		const box = view.dom.querySelector<HTMLElement>('.pm-page-icon')!
		tree.update('starry', { icon: { type: 'icon', name: 'lucide:rocket', color: 'violet' } })
		expect(box.style.color).toContain('--parasol-hue-violet-text')
		tree.update('starry', { icon: { type: 'emoji', emoji: '🚀' } })
		expect(box.textContent).toBe('🚀')
		expect(box.style.color).toBe('')
		tree.update('starry', { icon: { type: 'picture', src: '/images/starry-night.png' } })
		expect(box.querySelector('img')!.getAttribute('src')).toBe('/images/starry-night.png')
		tree.update('starry', { icon: undefined })
		expect(box.querySelector('img')).toBeNull()
		expect(box.childNodes.length).toBeGreaterThan(0)
	})

	it('/page makes a page inside this one where the caret is, after the page above, and opens it', async () => {
		const { editor, tree, kids, open } = setup()
		const view = editor(doc(page('starry', 'Starry Night'), p('<>'), page('irises', 'Irises')))
		insertPage()(view.state, view.dispatch)
		const made = kids('home').find((id) => id !== 'starry' && id !== 'irises')!
		expect(kids('home')).toEqual(['starry', made, 'irises'])
		expect(tree.get(made)!.title).toBe('')
		// Another page block follows, so no empty line is added between them: the new block is selected.
		expect(view.state.doc.childCount).toBe(3)
		expect(view.state.doc.child(1).attrs.page).toBe(made)
		expect((view.state.selection as { node?: { attrs: { page: string } } }).node?.attrs.page).toBe(made)
		await flush()
		expect(open).toHaveBeenCalledWith(made)
	})

	it('deleting a block trashes its page; undo restores it', () => {
		const { editor, tree, kids } = setup()
		const view = editor(doc(p('Intro'), page('starry', 'Starry Night'), page('irises', 'Irises')))
		selectBlock(view, 1)
		press(view, 'Backspace')
		expect(tree.isTrashed('starry')).toBe(true)
		expect(kids('home')).toEqual(['irises'])
		press(view, 'Mod-z')
		expect(tree.isTrashed('starry')).toBe(false)
		expect(kids('home')).toEqual(['starry', 'irises'])
	})

	it('moving a block reorders the pages inside', () => {
		const { editor, kids } = setup()
		const view = editor(doc(page('starry', 'Starry Night'), page('irises', 'Irises')))
		const second = view.state.doc.child(1)
		view.dispatch(view.state.tr.delete(view.state.doc.child(0).nodeSize, view.state.doc.content.size).insert(0, second))
		expect(kids('home')).toEqual(['irises', 'starry'])
	})

	it('a cut page pasted into another page moves there', () => {
		const { editor, tree, kids } = setup()
		const here = editor(doc(p('Intro'), page('starry', 'Starry Night')))
		selectBlock(here, 1)
		const copied = here.state.doc.child(1)
		press(here, 'Backspace')
		expect(tree.isTrashed('starry')).toBe(true)
		const there = editor(doc(p('<>')), 'away')
		paste(there, { [BLOCKS_TYPE]: JSON.stringify({ v: 1, blocks: [copied.toJSON()] }) })
		expect(tree.isTrashed('starry')).toBe(false)
		expect(kids('away')).toEqual(['starry'])
		expect(kids('home')).toEqual(['irises'])
	})

	it('a copied page pasted again becomes a link to it, never a second owner', () => {
		const { editor, kids } = setup()
		const view = editor(doc(page('starry', 'Starry Night'), p('<>')))
		const copied = view.state.doc.child(0)
		paste(view, { [BLOCKS_TYPE]: JSON.stringify({ v: 1, blocks: [copied.toJSON()] }) })
		const blocks: string[] = []
		view.state.doc.forEach((n) => blocks.push(n.type.name))
		expect(blocks).toEqual(['page', 'paragraph'])
		let link = ''
		view.state.doc.descendants((n) => void (n.type.name === 'mention' && (link = n.attrs.id)))
		expect(link).toBe('page:starry')
		// And into another page: still a link; the page stays where it is.
		const there = editor(doc(p('<>')), 'away')
		paste(there, { [BLOCKS_TYPE]: JSON.stringify({ v: 1, blocks: [copied.toJSON()] }) })
		expect(there.state.doc.firstChild!.firstChild!.type.name).toBe('mention')
		expect(kids('home')).toEqual(['starry', 'irises'])
		expect(kids('away')).toEqual([])
	})

	it('Duplicate (a copy made without a paste) duplicates the page', () => {
		const { editor, tree, kids } = setup()
		const view = editor(doc(page('starry', 'Starry Night'), page('irises', 'Irises')))
		view.dispatch(view.state.tr.insert(view.state.doc.child(0).nodeSize, view.state.doc.child(0)))
		const copy = String(view.state.doc.child(1).attrs.page)
		expect(copy).not.toBe('starry')
		expect(tree.get(copy)!.title).toBe('Starry Night')
		expect(kids('home')).toEqual(['starry', copy, 'irises'])
	})

	it('follows the tree: a page made inside elsewhere gets a block, a trashed one loses it, a rename refreshes the title copy', async () => {
		const { editor, pages } = setup()
		const view = editor(doc(p('Intro'), page('starry', 'Starry Night')))
		await flush()
		// Irises had no block: it's added at the end when the page opens.
		expectDoc(view, doc(p('Intro'), page('starry', 'Starry Night'), page('irises', 'Irises')))
		const made = pages.create('home', { title: 'Sunflowers' })
		await flush()
		expectDoc(view, doc(p('Intro'), page('starry', 'Starry Night'), page('irises', 'Irises'), page(made, 'Sunflowers')))
		pages.trash('starry')
		pages.rename('irises', 'Irises!')
		await flush()
		expectDoc(view, doc(p('Intro'), page('irises', 'Irises!'), page(made, 'Sunflowers')))
		// None of it is an undo step.
		press(view, 'Mod-z')
		expectDoc(view, doc(p('Intro'), page('irises', 'Irises!'), page(made, 'Sunflowers')))
	})

	it('with blockEveryChild false, a page made elsewhere gets no block; one moved out still loses its block', async () => {
		const { editor, pages } = setup()
		const own = { ...pages, blockEveryChild: false }
		const view = editorWith(doc(p('Intro'), page('starry', 'Starry Night')), { editor: { page: 'home', services: { pages: own } } })
		await flush()
		// Irises had no block, and gets none.
		expectDoc(view, doc(p('Intro'), page('starry', 'Starry Night')))
		pages.create('home', { title: 'Sunflowers' })
		pages.move('starry', 'away')
		await flush()
		expectDoc(view, doc(p('Intro')))
	})

	it('every click opens its page: ⌘ or Ctrl, or a middle-click, in a new tab; ⌥ in a peek', async () => {
		const { editor, open } = setup()
		const view = editor(doc(p('Intro'), page('starry', 'Starry Night')))
		const block = view.dom.querySelector<HTMLElement>('.pm-page')!
		const click = async (init: MouseEventInit, type = 'click') => {
			open.mockClear()
			const e = new MouseEvent(type, { bubbles: true, cancelable: true, detail: 1, ...init })
			block.querySelector('.pm-page-title')!.dispatchEvent(e)
			await flush()
			return e.defaultPrevented
		}
		expect(await click({})).toBe(true)
		expect(open).toHaveBeenCalledWith('starry', {})
		await click({ metaKey: true })
		expect(open).toHaveBeenCalledWith('starry', { newTab: true })
		await click({ ctrlKey: true })
		expect(open).toHaveBeenCalledWith('starry', { newTab: true })
		await click({ altKey: true })
		expect(open).toHaveBeenCalledWith('starry', { peek: true })
		await click({ button: 1 }, 'auxclick')
		expect(open).toHaveBeenCalledWith('starry', { newTab: true })
		// Shift+click selects it, as any block; a double-click's second click doesn't open it again; a right-click opens nothing.
		await click({ shiftKey: true })
		await click({ detail: 2 })
		await click({ button: 2 }, 'auxclick')
		expect(open).not.toHaveBeenCalled()
	})

	it('ProseMirror’s own click on it is taken, so it isn’t selected first; without open, it selects as any block', () => {
		const { editor } = setup()
		const view = editor(doc(p('Intro'), page('starry', 'Starry Night')))
		const node = view.state.doc.child(1)
		const pos = view.state.doc.child(0).nodeSize
		const target = view.dom.querySelector('.pm-page-title')!
		const event = (init: MouseEventInit = {}) => {
			const e = new MouseEvent('mouseup', init)
			Object.defineProperty(e, 'target', { value: target })
			return e
		}
		expect(view.someProp('handleClickOn', (f) => f(view, pos, node, pos, event(), true))).toBe(true)
		expect(view.someProp('handleClickOn', (f) => f(view, pos, node, pos, event({ shiftKey: true }), true))).toBeFalsy()
		const plain = editorWith(doc(p('Intro'), page('starry', 'Starry Night')))
		const t = plain.dom.querySelector('.pm-page')!
		const e = new MouseEvent('mouseup')
		Object.defineProperty(e, 'target', { value: t })
		expect(plain.someProp('handleClickOn', (f) => f(plain, pos, node, pos, e, true))).toBeFalsy()
	})

	it('a loaded document trashes nothing it lacks', async () => {
		const { editor, tree } = setup()
		const view = editor(doc(page('starry', 'Starry Night'), page('irises', 'Irises')))
		loadDoc(view, doc(p('Other text')).node)
		expect(tree.isTrashed('starry')).toBe(false)
		await flush()
		expectDoc(view, doc(p('Other text'), page('starry', 'Starry Night'), page('irises', 'Irises')))
	})

	it('Enter on a selected block opens its page', async () => {
		const { editor, open } = setup()
		const view = editor(doc(p('Intro'), page('starry', 'Starry Night')))
		selectBlock(view, 1)
		expect(press(view, 'Enter')).toBe(true)
		await flush()
		expect(open).toHaveBeenCalledWith('starry')
	})

	it('without a page or a pages service, it is a plain block that reports nothing', () => {
		const view = editorWith(doc(page('starry', 'Starry Night'), p('<>')))
		expect(view.dom.querySelector('.pm-page')!.textContent).toBe('Starry Night')
		selectBlock(view, 0)
		press(view, 'Backspace')
		expect(view.state.doc.childCount).toBe(1)
	})
})

describe('page blocks in Markdown', () => {
	it('read and write `[Title](page:<id>)` alone on a line; in a line it stays a link', () => {
		const read = fromMarkdown('Intro\n\n[Starry \\[1\\]](page:starry)\n\nSee [Irises](page:irises) too.', schema)
		expect(read.child(1).type.name).toBe('page')
		expect(read.child(1).attrs).toMatchObject({ page: 'starry', title: 'Starry [1]' })
		expect(read.child(2).type.name).toBe('paragraph')
		expect(writeMarkdown(read)).toContain('[Starry \\[1\\]](page:starry)')
	})

	it('copy as HTML and plain text with its title', () => {
		const node = schema.nodes.page.create({ page: 'starry', title: 'Starry Night' })
		expect(node.textContent || node.type.spec.leafText!(node)).toBe('Starry Night')
		const dom = schema.nodes.page.spec.toDOM!(node) as unknown as [string, Record<string, string>, string]
		expect(dom[1]['data-page']).toBe('starry')
	})
})
