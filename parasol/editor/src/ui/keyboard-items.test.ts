// An extension's own tools on the keyboard toolbar (`keyboardItems`), and an app's
// (`setHostKeyboardItems`): drawn after the page's tools on the web bar, and handed to a host
// that draws the bar itself, where they run the same way.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import type { EditorState } from 'prosemirror-state'
import PageEditor from './PageEditor.svelte'
import type { PageEditorHandle } from './editor-handle'
import type { Extension } from '../core/extension'
import { setHostKeyboardItems } from '../core/runtime'
import { keyboardTools, runKeyboardTool } from './keyboard-toolbar'

const page = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hello' }] }] }
let recorded = 0
const record: Extension = {
	name: 'record-tool',
	keyboardItems: () => [{ id: 'record', label: 'Record', icon: 'lucide:mic', run: () => (recorded++, true) }],
}

/** The page with focus, and the keyboard toolbar, which loads apart, in. */
async function open(extensions: Extension[] = [record]) {
	let handle: PageEditorHandle | undefined
	render(PageEditor, { props: { doc: page, extensions, onchange: () => {}, onready: (h: PageEditorHandle) => (handle = h) } })
	flushSync()
	const view = handle!.view
	view.dom.dispatchEvent(new FocusEvent('focus'))
	flushSync()
	await import('./touch-tools')
	await new Promise((done) => setTimeout(done))
	flushSync()
	return view
}

beforeEach(() => {
	recorded = 0
	vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('coarse'), media: query, addEventListener() {}, removeEventListener() {} }))
})
afterEach(() => {
	setHostKeyboardItems([])
	cleanup()
	vi.unstubAllGlobals()
})

describe('keyboardItems', () => {
	it('puts an extension’s tool on the keyboard toolbar, before Undo, and runs it', async () => {
		await open()
		const button = document.querySelector<HTMLButtonElement>('[data-testid="kb-item-record"]')!
		expect(button.getAttribute('aria-label')).toBe('Record')
		const order = [...document.querySelectorAll('[data-keyboard-toolbar] button')].map((b) => b.getAttribute('data-testid'))
		expect(order.indexOf('kb-item-record')).toBeLessThan(order.indexOf('kb-undo'))
		button.click()
		expect(recorded).toBe(1)
	})

	it('hands it to a host as `item:<id>`, which runs it', async () => {
		const view = await open()
		const tools = keyboardTools(view, { canLink: () => false })
		const ids = tools.map((t) => t.id)
		expect(ids).toContain('item:record')
		expect(ids.indexOf('item:record')).toBeLessThan(ids.indexOf('undo'))
		expect(tools.find((t) => t.id === 'item:record')?.icon).toBe('lucide:mic')
		expect(runKeyboardTool(view, 'item:record', { onlink: () => {}, onpick: () => {} })).toBe(true)
		expect(recorded).toBe(1)
	})

	it('takes an app’s tools too, and leaves out one that doesn’t fit where the caret is', async () => {
		let pressed = true
		setHostKeyboardItems([
			{ id: 'stamp', label: 'Insert time', icon: 'lucide:clock', run: () => true, isActive: () => pressed },
			{ id: 'nowhere', label: 'Never here', icon: 'lucide:ban', run: () => true, fits: (_s: EditorState) => false },
		])
		const view = await open([])
		const tools = keyboardTools(view, { canLink: () => false })
		expect(tools.find((t) => t.id === 'item:stamp')?.pressed).toBe(true)
		expect(tools.some((t) => t.id === 'item:nowhere')).toBe(false)
		expect(document.querySelector('[data-testid="kb-item-stamp"]')?.getAttribute('aria-pressed')).toBe('true')
		pressed = false
		expect(keyboardTools(view, { canLink: () => false }).find((t) => t.id === 'item:stamp')?.pressed).toBe(false)
	})
})
