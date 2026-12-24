// ChatComposer files: pasted, dropped and picked files go to `onfiles`; the plus button opens the
// picker; `hasAttachments` lets Send go with no text.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, createEvent, fireEvent, render } from '@testing-library/svelte'
import { tick } from 'svelte'
import ChatComposer from './ChatComposer.svelte'

afterEach(cleanup)

const png = () => new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], 'shot.png', { type: 'image/png' })
const transfer = (files: File[]) => ({ files, types: ['Files'], getData: () => '', dropEffect: 'none' })

describe('ChatComposer files', () => {
	it('takes no files and has no plus button without onfiles', () => {
		const { container } = render(ChatComposer, { onsubmit: () => {} })
		expect(container.querySelector('[data-chat-attach]')).toBeNull()
	})

	it('hands pasted files to onfiles instead of the text', async () => {
		const onfiles = vi.fn()
		const { container } = render(ChatComposer, { onsubmit: () => {}, onfiles })
		const field = container.querySelector('textarea')!
		const file = png()
		await fireEvent.paste(field, { clipboardData: transfer([file]) })
		await vi.waitFor(() => expect(onfiles).toHaveBeenCalledWith([file]))
	})

	it('hands dropped files to onfiles and lights the field while they are dragged over', async () => {
		const onfiles = vi.fn()
		const { container } = render(ChatComposer, { onsubmit: () => {}, onfiles })
		const root = container.querySelector<HTMLElement>('[data-chat-composer]')!
		const field = container.querySelector<HTMLElement>('.chat-field')!
		const file = png()
		await fireEvent.dragEnter(root, { dataTransfer: transfer([file]) })
		expect(field.dataset.dropping).toBe('true')
		await fireEvent.drop(root, { dataTransfer: transfer([file]) })
		expect(field.dataset.dropping).toBeUndefined()
		await vi.waitFor(() => expect(onfiles).toHaveBeenCalledWith([file]))
	})

	it('puts the plus button first in the tools line, opening a picker with the accept list', () => {
		const { container } = render(ChatComposer, { onsubmit: () => {}, onfiles: () => {}, accept: 'image/*' })
		const tools = container.querySelector('[data-chat-tools]')!
		expect(tools.firstElementChild?.hasAttribute('data-chat-attach')).toBe(true)
		const input = container.querySelector<HTMLInputElement>('[data-chat-file-input]')!
		expect(input.accept).toBe('image/*')
		const click = vi.spyOn(input, 'click').mockImplementation(() => {})
		;(tools.firstElementChild as HTMLButtonElement).click()
		expect(click).toHaveBeenCalled()
	})

	const SVG = '<svg xmlns="http://www.w3.org/2000/svg" onload="x()"><rect width="1" height="1"/></svg>'
	const drawing = () => new File([SVG], 'a.svg', { type: 'image/svg+xml' })
	const page = () => new File(['<html><script>x()</script></html>'], 'cat.png', { type: 'image/png' })
	const textOf = (f: File) =>
		new Promise<string>((done) => {
			const r = new FileReader()
			r.onload = () => done(String(r.result))
			r.readAsText(f)
		})
	const drop = (container: Element, files: File[]) => fireEvent.drop(container.querySelector('[data-chat-composer]')!, { dataTransfer: transfer(files) })

	it('cleans each file first, says which it left out, and hands over the rest', async () => {
		const onfiles = vi.fn()
		const { container } = render(ChatComposer, { onsubmit: () => {}, onfiles })
		await drop(container, [drawing(), page(), png()])
		await vi.waitFor(() => expect(onfiles).toHaveBeenCalledOnce())
		const files = onfiles.mock.calls[0][0] as File[]
		expect(files.map((f) => f.name)).toEqual(['a.svg', 'shot.png'])
		expect(await textOf(files[0])).not.toContain('onload')
		expect(container.querySelector('[data-chat-refused]')?.textContent).toBe('“cat.png” isn’t really a PNG file')
		// The next files take the line away.
		await drop(container, [png()])
		expect(container.querySelector('[data-chat-refused]')).toBeNull()
	})

	it('hands them over at once and as they came with raw', async () => {
		const onfiles = vi.fn()
		const { container } = render(ChatComposer, { onsubmit: () => {}, onfiles, raw: true })
		const files = [drawing(), page()]
		await drop(container, files)
		expect(onfiles).toHaveBeenCalledWith(files)
	})

	it('Send waits for files still being cleaned, and stays when one was left out', async () => {
		const onsubmit = vi.fn()
		const got: string[] = []
		const { container } = render(ChatComposer, { value: 'Look', onsubmit: (t: string) => (got.push(`sent ${t}`), onsubmit(t)), onfiles: (f: File[]) => void got.push(f[0].name) })
		const send = () => container.querySelector<HTMLElement>('[data-chat-send]')!
		await drop(container, [drawing()])
		await fireEvent.click(send())
		expect(onsubmit).not.toHaveBeenCalled()
		await vi.waitFor(() => expect(got).toEqual(['a.svg', 'sent Look']))
		await fireEvent.input(container.querySelector('[data-chat-input]')!, { target: { value: 'Again' } })
		await drop(container, [page()])
		await fireEvent.click(send())
		await vi.waitFor(() => expect(container.querySelector('[data-chat-refused]')).not.toBeNull())
		await vi.waitFor(() => expect(container.querySelector<HTMLTextAreaElement>('[data-chat-input]')!.readOnly).toBe(false))
		expect(onsubmit).toHaveBeenCalledOnce()
		expect(container.querySelector<HTMLTextAreaElement>('[data-chat-input]')!.value).toBe('Again')
	})

	it('sends with no text when files are attached', async () => {
		const onsubmit = vi.fn()
		const { container, rerender } = render(ChatComposer, { onsubmit, onfiles: () => {} })
		const send = container.querySelector<HTMLButtonElement>('[data-chat-send]')!
		expect(send.disabled).toBe(true)
		await rerender({ onsubmit, onfiles: () => {}, hasAttachments: true })
		expect(send.disabled).toBe(false)
		send.click()
		expect(onsubmit).toHaveBeenCalledWith('')
	})
})

describe('ChatComposer Send and Stop', () => {
	const pill = /rounded-full|rounded-4xl/
	it('draws Send as a primary button with the rounded rectangle, not a gray circle', () => {
		const { container } = render(ChatComposer, { onsubmit: () => {} })
		const send = container.querySelector<HTMLButtonElement>('[data-chat-send]')!
		expect(send.getAttribute('aria-label')).toBe('Send')
		expect(send.dataset.variant).toBe('default')
		expect(send.className).toContain('bg-primary')
		expect(send.className).not.toMatch(pill)
		expect(send.className).toContain('rounded-[min(var(--radius-md),12px)]')
	})

	it('draws Stop with the same fill and shape as Send', () => {
		const { container } = render(ChatComposer, { onsubmit: () => {}, running: true, onstop: () => {} })
		const stop = container.querySelector<HTMLButtonElement>('[data-chat-stop]')!
		expect(stop.getAttribute('aria-label')).toBe('Stop')
		expect(stop.dataset.variant).toBe('default')
		expect(stop.dataset.size).toBe('icon-sm')
		expect(stop.className).not.toMatch(pill)
		expect(stop.className).toContain('rounded-[min(var(--radius-md),12px)]')
	})
})

// Expand and resize: the geometry is faked. The pane is 600px tall and the composer sits 12px
// above its foot, so a full composer is 576px; the composer is its text area plus 46px, and the
// text's own height is 30px. So the text area's full height is 576 - 46 = 530px.
describe('ChatComposer expand and resize', () => {
	const NATURAL = 30
	const CHROME = 46
	const FULL = 600 - 2 * 12 - CHROME
	const rect = (top: number, height: number) => ({ top, bottom: top + height, height, left: 0, right: 0, width: 0, x: 0, y: top, toJSON: () => ({}) }) as DOMRect

	let pane: HTMLDivElement
	beforeEach(() => {
		vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
			const textHeight = (el: HTMLElement | null) => parseFloat(el?.style.height ?? '') || NATURAL
			if (this.matches('[data-chat-pane]')) return rect(0, 600)
			if (this.matches('[data-chat-expand]')) return rect(0, 28)
			if (this instanceof HTMLTextAreaElement) return rect(0, textHeight(this))
			if (this.matches('[data-chat-composer]')) {
				const height = textHeight(this.querySelector('textarea')) + CHROME
				return rect(588 - height, height)
			}
			return rect(0, 0)
		})
		Object.defineProperty(HTMLTextAreaElement.prototype, 'scrollHeight', { configurable: true, get: () => NATURAL })
		pane = document.body.appendChild(document.createElement('div'))
		pane.setAttribute('data-chat-pane', '')
	})
	afterEach(() => {
		vi.restoreAllMocks()
		delete (HTMLTextAreaElement.prototype as { scrollHeight?: number }).scrollHeight
		pane.remove()
	})

	const mount = (props: Record<string, unknown> = {}) => {
		const view = render(ChatComposer, { target: pane, props: { onsubmit: () => {}, maxLines: 20, expandable: true, resizable: true, ...props } })
		const q = <T extends Element>(s: string) => view.container.querySelector<T>(s)!
		return {
			...view,
			root: () => q<HTMLElement>('[data-chat-composer]'),
			field: () => q<HTMLTextAreaElement>('textarea'),
			expand: () => q<HTMLButtonElement>('[data-chat-expand]'),
			grip: () => q<HTMLElement>('[data-chat-resize]'),
		}
	}

	it('has neither control by default', () => {
		const { container } = render(ChatComposer, { target: pane, props: { onsubmit: () => {} } })
		expect(container.querySelector('[data-chat-expand]')).toBeNull()
		expect(container.querySelector('[role="separator"]')).toBeNull()
	})

	it('expands to fill its pane and collapses back', async () => {
		const c = mount()
		expect(c.field().style.height).toBe(`${NATURAL}px`)
		expect(c.expand().getAttribute('aria-label')).toBe('Expand')
		await fireEvent.click(c.expand())
		expect(c.root().dataset.expanded).toBe('true')
		expect(c.field().style.height).toBe(`${FULL}px`)
		expect(c.expand().getAttribute('aria-label')).toBe('Collapse')
		await fireEvent.click(c.expand())
		expect(c.root().dataset.expanded).toBeUndefined()
		expect(c.field().style.height).toBe(`${NATURAL}px`)
	})

	// Tall enough for both (28px buttons, a 4px gap), Expand stands over Send at the field's right
	// edge rather than beside it; it goes back beside Send only at one line.
	it('stands Expand over Send once the field is tall enough for both', async () => {
		const row = () => c.expand().parentElement!
		const c = mount()
		expect(row().dataset.tall).toBeUndefined()
		await fireEvent.click(c.expand())
		expect(row().dataset.tall).toBe('true')
		expect(row().style.minHeight).toBe('60px')
		await fireEvent.click(c.expand())
		expect(c.field().style.height).toBe(`${NATURAL}px`)
		expect(row().dataset.tall).toBeUndefined()
		// Resized to two lines' height, short of room for both: still beside Send.
		await fireEvent.keyDown(c.grip(), { key: 'ArrowUp' })
		expect(c.field().style.height).toBe(`${NATURAL + 16}px`)
		expect(row().dataset.tall).toBeUndefined()
		await fireEvent.keyDown(c.grip(), { key: 'ArrowUp' })
		expect(row().dataset.tall).toBe('true')
	})

	it('collapses on Escape before leaving the field', async () => {
		const c = mount()
		await fireEvent.click(c.expand())
		c.field().focus()
		await fireEvent.keyDown(c.field(), { key: 'Escape' })
		expect(c.root().dataset.expanded).toBeUndefined()
		expect(document.activeElement).toBe(c.field())
		await fireEvent.keyDown(c.field(), { key: 'Escape' })
		expect(document.activeElement).not.toBe(c.field())
	})

	it('collapses on Escape from its other controls', async () => {
		const c = mount()
		await fireEvent.click(c.expand())
		await fireEvent.keyDown(c.expand(), { key: 'Escape' })
		expect(c.root().dataset.expanded).toBeUndefined()
	})

	it('drags the top edge to any height between the default and full', async () => {
		const c = mount()
		// jsdom has no PointerEvent: a MouseEvent named for it carries clientY and buttons.
		const pointer = (target: Element | Window, type: string, init: MouseEventInit) => fireEvent(target, new MouseEvent(type, { bubbles: true, cancelable: true, ...init }))
		const fe = {
			pointerDown: (t: Element | Window, i: MouseEventInit) => pointer(t, 'pointerdown', i),
			pointerMove: (t: Element | Window, i: MouseEventInit) => pointer(t, 'pointermove', i),
			pointerUp: (t: Element | Window, i: MouseEventInit) => pointer(t, 'pointerup', i),
		}
		await fe.pointerDown(c.grip(), { button: 0, clientY: 500 })
		await fe.pointerMove(c.grip(), { clientY: 400, buttons: 1 })
		expect(c.field().style.height).toBe(`${NATURAL + 100}px`)
		expect(c.grip().getAttribute('aria-valuenow')).toBe(String(NATURAL + 100 + CHROME))
		await fe.pointerMove(c.grip(), { clientY: -2000, buttons: 1 })
		expect(c.field().style.height).toBe(`${FULL}px`)
		await fe.pointerMove(c.grip(), { clientY: 900, buttons: 1 })
		expect(c.field().style.height).toBe(`${NATURAL}px`)
		await fe.pointerUp(window, {})
		await fe.pointerMove(c.grip(), { clientY: 300, buttons: 1 })
		expect(c.field().style.height).toBe(`${NATURAL}px`)
	})

	it('is a separator from the keyboard: arrows step, Home and End go to the default and full', async () => {
		const c = mount()
		const grip = c.grip()
		expect(grip.getAttribute('aria-orientation')).toBe('horizontal')
		expect(grip.getAttribute('aria-valuemin')).toBe(String(NATURAL + CHROME))
		expect(grip.getAttribute('aria-valuemax')).toBe(String(FULL + CHROME))
		await fireEvent.keyDown(grip, { key: 'ArrowUp' })
		expect(c.field().style.height).toBe(`${NATURAL + 16}px`)
		await fireEvent.keyDown(grip, { key: 'ArrowUp', shiftKey: true })
		expect(c.field().style.height).toBe(`${NATURAL + 64}px`)
		await fireEvent.keyDown(grip, { key: 'ArrowDown' })
		expect(c.field().style.height).toBe(`${NATURAL + 48}px`)
		await fireEvent.keyDown(grip, { key: 'End' })
		expect(c.field().style.height).toBe(`${FULL}px`)
		expect(grip.getAttribute('aria-valuenow')).toBe(String(FULL + CHROME))
		await fireEvent.keyDown(grip, { key: 'Home' })
		expect(c.field().style.height).toBe(`${NATURAL}px`)
		expect(c.root().dataset.resized).toBeUndefined()
	})

	it('returns to its default height after a message is sent, from either state', async () => {
		const onsubmit = vi.fn()
		const c = mount({ onsubmit })
		await fireEvent.click(c.expand())
		await fireEvent.input(c.field(), { target: { value: 'A long message' } })
		await fireEvent.keyDown(c.field(), { key: 'Enter' })
		expect(onsubmit).toHaveBeenCalledWith('A long message')
		expect(c.root().dataset.expanded).toBeUndefined()
		expect(c.field().style.height).toBe(`${NATURAL}px`)

		await fireEvent.keyDown(c.grip(), { key: 'End' })
		expect(c.root().dataset.resized).toBe('true')
		await fireEvent.input(c.field(), { target: { value: 'Another' } })
		await fireEvent.keyDown(c.field(), { key: 'Enter' })
		expect(c.root().dataset.resized).toBeUndefined()
		expect(c.field().style.height).toBe(`${NATURAL}px`)
	})
})

describe('ChatComposer: a message leaves the field once it is accepted', () => {
	const later = <T,>() => {
		let done!: (value: T) => void
		return { promise: new Promise<T>((resolve) => (done = resolve)), done: (value: T) => done(value) }
	}
	const write = async (container: HTMLElement, text: string) => {
		const field = container.querySelector('textarea')!
		await fireEvent.input(field, { target: { value: text } })
		field.focus()
		return field
	}
	const enter = (field: HTMLElement) => fireEvent.keyDown(field, { key: 'Enter' })
	const settled = async () => {
		await Promise.resolve()
		await tick()
	}

	it('clears at once for a handler that returns nothing', async () => {
		const { container } = render(ChatComposer, { onsubmit: () => {} })
		const field = await write(container, 'Hello')
		await enter(field)
		expect(field.value).toBe('')
	})

	it('keeps the text, read-only, until a promise resolves, and sends it once', async () => {
		const send = later<void>()
		const onsubmit = vi.fn(() => send.promise)
		const { container } = render(ChatComposer, { onsubmit })
		const field = await write(container, 'Hello')
		await enter(field)
		await enter(field)
		expect(onsubmit).toHaveBeenCalledTimes(1)
		expect([field.value, field.readOnly, field.getAttribute('aria-busy')]).toEqual(['Hello', true, 'true'])
		expect(container.querySelector('[data-chat-send]')!.getAttribute('aria-busy')).toBe('true')
		send.done()
		await settled()
		expect([field.value, field.readOnly]).toEqual(['', false])
	})

	it('keeps the text, with the caret, when it wasn’t sent', async () => {
		for (const answer of [false, Promise.resolve(false)]) {
			const { container, unmount } = render(ChatComposer, { onsubmit: () => answer })
			const field = await write(container, 'Hello')
			await enter(field)
			await settled()
			expect([field.value, field.readOnly, document.activeElement === field]).toEqual(['Hello', false, true])
			unmount()
		}
	})

	it('leaves text the app put there during the send', async () => {
		const { container, component } = render(ChatComposer, { onsubmit: () => void component.setText('Try this instead') })
		const field = await write(container, 'Hello')
		await enter(field)
		expect(field.value).toBe('Try this instead')
	})

	it('an answer that begins clears the field; one that fails puts the message back over what was typed since', async () => {
		const send = later<boolean>()
		const props = { onsubmit: () => send.promise }
		const { container, rerender } = render(ChatComposer, props)
		const field = await write(container, 'Hello')
		await enter(field)
		await rerender({ ...props, running: true })
		expect([field.value, field.readOnly]).toEqual(['', false])
		await write(container, 'And')
		send.done(false)
		await settled()
		expect(field.value).toBe('Hello\n\nAnd')
	})

	it('refuses files while a message is on its way, so its own aren’t mixed up, and the browser doesn’t open a dropped one', async () => {
		const onfiles = vi.fn()
		const { container } = render(ChatComposer, { onsubmit: () => new Promise(() => {}), onfiles })
		await enter(await write(container, 'Hello'))
		const root = container.querySelector<HTMLElement>('[data-chat-composer]')!
		const over = createEvent.dragOver(root, { dataTransfer: transfer([png()]) })
		await fireEvent(root, over)
		await fireEvent.drop(root, { dataTransfer: transfer([png()]) })
		expect([over.defaultPrevented, onfiles.mock.calls.length]).toEqual([true, 0])
	})
})
