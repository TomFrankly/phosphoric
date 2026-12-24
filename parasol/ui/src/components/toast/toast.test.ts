import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync } from 'svelte'
import { render, fireEvent } from '@testing-library/svelte'
import { ToastTimer } from './toast-timer'
import { stackHeight, stackLayout, swipeDismisses } from './toast-stack'
import { ACTION_MIN_DURATION, createToaster, DEFAULT_DURATION, EXIT_MS } from './toast-store.svelte'
import Toaster from './toaster.svelte'
import { ANNOUNCE_DELAY_MS } from '../../announce'
import { installUndoRouter, registerUndo } from '../../undo-router'

/** What the shared live region (announce.ts) says, once its tick has passed. */
function live(kind: 'polite' | 'assertive') {
	vi.advanceTimersByTime(ANNOUNCE_DELAY_MS)
	return document.querySelector(`[data-parasol-announcer="${kind}"]`)?.textContent
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const clock = {
	now: () => Date.now(),
	setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
	clearTimeout: (h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>),
}

describe('ToastTimer', () => {
	it('expires after its duration', () => {
		const done = vi.fn()
		const t = new ToastTimer(1000, done, clock)
		t.resume()
		vi.advanceTimersByTime(999)
		expect(done).not.toHaveBeenCalled()
		vi.advanceTimersByTime(1)
		expect(done).toHaveBeenCalledOnce()
		expect(t.expired).toBe(true)
	})

	it('keeps the time left across a pause', () => {
		const done = vi.fn()
		const t = new ToastTimer(1000, done, clock)
		t.resume()
		vi.advanceTimersByTime(400)
		t.pause()
		expect(t.remaining).toBe(600)
		vi.advanceTimersByTime(5000)
		expect(done).not.toHaveBeenCalled()
		t.resume()
		vi.advanceTimersByTime(599)
		expect(done).not.toHaveBeenCalled()
		vi.advanceTimersByTime(1)
		expect(done).toHaveBeenCalledOnce()
	})

	it('reports elapsed time for the countdown bar', () => {
		const t = new ToastTimer(1000, () => {}, clock)
		t.resume()
		vi.advanceTimersByTime(250)
		expect(t.elapsed).toBe(250)
	})

	it('never runs an endless timer', () => {
		const done = vi.fn()
		const t = new ToastTimer(Infinity, done, clock)
		t.resume()
		expect(t.running).toBe(false)
		vi.advanceTimersByTime(1e9)
		expect(done).not.toHaveBeenCalled()
		expect(t.elapsed).toBe(0)
	})

	it('reset starts over with a new length', () => {
		const done = vi.fn()
		const t = new ToastTimer(Infinity, done, clock)
		t.reset(500)
		vi.advanceTimersByTime(500)
		expect(done).toHaveBeenCalledOnce()
	})

	it('resume twice does not double the timer', () => {
		const done = vi.fn()
		const t = new ToastTimer(100, done, clock)
		t.resume()
		t.resume()
		vi.advanceTimersByTime(100)
		expect(done).toHaveBeenCalledOnce()
	})
})

describe('stackLayout', () => {
	it('collapsed: a deck cut to the front toast', () => {
		const s = stackLayout([60, 44, 80, 50], { expanded: false })
		expect(s.map((x) => x.offset)).toEqual([0, 10, 20, 20])
		expect(s[1].scale).toBeCloseTo(0.95)
		expect(s[2].scale).toBeCloseTo(0.9)
		expect(s.map((x) => x.height)).toEqual([null, 60, 60, 60])
		expect(s.map((x) => x.behind)).toEqual([false, true, true, true])
		expect(s.map((x) => x.hidden)).toEqual([false, false, false, true])
		expect(s[0].z).toBeGreaterThan(s[1].z)
	})

	it('expanded: a column at full height with gaps', () => {
		const s = stackLayout([60, 44, 80], { expanded: true })
		expect(s.map((x) => x.offset)).toEqual([0, 68, 120])
		expect(s.every((x) => x.scale === 1 && !x.behind && x.height === null)).toBe(true)
	})

	it('stack height covers the gaps (the hover target)', () => {
		expect(stackHeight([60, 44, 80], { expanded: true })).toBe(60 + 44 + 80 + 16)
		expect(stackHeight([60, 44, 80], { expanded: false })).toBe(80)
		expect(stackHeight([60, 44, 80, 70], { expanded: true, visible: 3 })).toBe(200)
		expect(stackHeight([], { expanded: true })).toBe(0)
	})

	it('swipe dismisses past 45px or on a flick', () => {
		expect(swipeDismisses(44, 1000)).toBe(false)
		expect(swipeDismisses(-46, 1000)).toBe(true)
		expect(swipeDismisses(30, 100)).toBe(true)
		expect(swipeDismisses(5, 10)).toBe(false)
	})
})

describe('Toaster store', () => {
	it('newest first, closes itself after the status default', () => {
		const t = createToaster({ clock })
		t.success('One')
		t.info('Two')
		expect(t.toasts.map((x) => x.title)).toEqual(['Two', 'One'])
		vi.advanceTimersByTime(DEFAULT_DURATION.success)
		expect(t.active).toHaveLength(0)
		vi.advanceTimersByTime(EXIT_MS)
		expect(t.toasts).toHaveLength(0)
	})

	it('a toast with an action stays long enough to reach it', () => {
		const t = createToaster({ clock })
		const id = t.success('Flow archived', { action: { label: 'Undo', onClick: () => {} } })
		expect(t.toasts[0].duration).toBe(ACTION_MIN_DURATION)
		vi.advanceTimersByTime(DEFAULT_DURATION.success)
		expect(t.active.map((x) => x.id)).toEqual([id])
	})

	it('pausing holds every timer until the last reason lets go', () => {
		const t = createToaster({ clock })
		t.success('One')
		vi.advanceTimersByTime(3000)
		t.pause('hover')
		t.pause('focus')
		vi.advanceTimersByTime(10_000)
		t.resume('hover')
		vi.advanceTimersByTime(10_000)
		expect(t.active).toHaveLength(1)
		t.resume('focus')
		vi.advanceTimersByTime(999)
		expect(t.active).toHaveLength(1)
		vi.advanceTimersByTime(1)
		expect(t.active).toHaveLength(0)
	})

	it('a toast shown while paused waits', () => {
		const t = createToaster({ clock })
		t.pause('hover')
		t.info('Later')
		vi.advanceTimersByTime(60_000)
		expect(t.active).toHaveLength(1)
	})

	it('the same id updates in place and restarts the timer', () => {
		const t = createToaster({ clock })
		t.show({ id: 'save', title: 'Saved', status: 'success' })
		vi.advanceTimersByTime(3000)
		t.show({ id: 'save', title: 'Saved again', status: 'success' })
		expect(t.toasts).toHaveLength(1)
		expect(t.toasts[0].version).toBe(1)
		vi.advanceTimersByTime(3000)
		expect(t.active).toHaveLength(1)
	})

	it('errors stay longer than successes; loading stays until settled', () => {
		const t = createToaster({ clock })
		t.error('Couldn’t save')
		t.loading('Saving…')
		vi.advanceTimersByTime(DEFAULT_DURATION.success)
		expect(t.active.map((x) => x.status)).toEqual(['loading', 'error'])
		vi.advanceTimersByTime(DEFAULT_DURATION.error)
		expect(t.active.map((x) => x.status)).toEqual(['loading'])
	})

	it('promise: loading turns into its result in place', async () => {
		const t = createToaster({ clock })
		let done!: (v: number) => void
		t.promise(new Promise<number>((r) => (done = r)), {
			loading: 'Checking 48 videos…',
			success: (n) => ({ title: 'Scan done', description: `${n} broken links` }),
			error: 'Scan failed',
		})
		// Spinner timing: nothing for the first 300ms.
		expect(t.toasts).toHaveLength(0)
		vi.advanceTimersByTime(300)
		const id = t.toasts[0].id
		expect(t.toasts[0].status).toBe('loading')
		vi.advanceTimersByTime(60_000)
		done(3)
		await vi.runAllTicks()
		await Promise.resolve()
		expect(t.toasts).toHaveLength(1)
		expect(t.toasts[0]).toMatchObject({ id, status: 'success', title: 'Scan done', description: '3 broken links' })
		expect(t.toasts[0].duration).toBe(DEFAULT_DURATION.success)
		vi.advanceTimersByTime(DEFAULT_DURATION.success)
		expect(t.active).toHaveLength(0)
	})

	it('promise: a rejection turns into an error', async () => {
		const t = createToaster({ clock })
		t.promise(Promise.reject(new Error('x')), { loading: 'Saving…', success: 'Saved', error: 'Couldn’t save' }).catch(() => {})
		await Promise.resolve()
		await Promise.resolve()
		expect(t.toasts[0]).toMatchObject({ status: 'error', title: 'Couldn’t save' })
	})

	it('promise: a quick one shows only its result, never a loading toast', async () => {
		const t = createToaster({ clock })
		let done!: (v: string) => void
		t.promise(new Promise<string>((r) => (done = r)), { loading: 'Saving…', success: 'Saved', error: 'Couldn’t save' })
		vi.advanceTimersByTime(150)
		done('ok')
		await Promise.resolve()
		await Promise.resolve()
		expect(t.toasts).toHaveLength(1)
		expect(t.toasts[0]).toMatchObject({ status: 'success', title: 'Saved' })
		vi.advanceTimersByTime(1000)
		expect(t.toasts.filter((x) => x.status === 'loading')).toHaveLength(0)
	})

	it('promise: a loading toast, once shown, stays at least 500ms', async () => {
		const t = createToaster({ clock })
		let done!: (v: string) => void
		t.promise(new Promise<string>((r) => (done = r)), { loading: 'Saving…', success: 'Saved', error: 'Couldn’t save' })
		vi.advanceTimersByTime(350)
		expect(t.toasts[0].status).toBe('loading')
		done('ok')
		await Promise.resolve()
		await Promise.resolve()
		vi.advanceTimersByTime(400)
		expect(t.toasts[0].status).toBe('loading')
		vi.advanceTimersByTime(50)
		expect(t.toasts[0]).toMatchObject({ status: 'success', title: 'Saved' })
		expect(t.toasts).toHaveLength(1)
	})

	it('dismiss runs onDismiss once and drops the oldest beyond the limit', () => {
		const t = createToaster({ clock, limit: 2 })
		const gone = vi.fn()
		const id = t.info('A', { onDismiss: gone })
		t.dismiss(id)
		t.dismiss(id)
		expect(gone).toHaveBeenCalledOnce()
		t.info('B')
		t.info('C')
		t.info('D')
		expect(t.active.map((x) => x.title)).toEqual(['D', 'C'])
	})
})

describe('<Toaster>', () => {
	it('an id whose toast is still leaving shows a new toast that stays', () => {
		const t = createToaster({ clock })
		const { container } = render(Toaster, { toaster: t })
		t.show({ id: 'save', title: 'Saved', status: 'success' })
		flushSync()
		t.dismiss('save')
		t.show({ id: 'save', title: 'Saved again', status: 'success' })
		flushSync()
		expect(t.toasts.map((x) => [x.id, x.leaving])).toEqual([['save', false]])
		vi.advanceTimersByTime(EXIT_MS)
		flushSync()
		expect(t.active.map((x) => x.title)).toEqual(['Saved again'])
		expect(container.querySelectorAll('[data-toast-close]')).toHaveLength(1)
		vi.advanceTimersByTime(DEFAULT_DURATION.success)
		expect(t.active).toHaveLength(0)
	})

	it('announces politely, errors assertively, and pauses on hover and focus', async () => {
		const t = createToaster({ clock })
		const { container } = render(Toaster, { toaster: t })
		t.success('Saved to Notion')
		flushSync()
		expect(live('polite')).toBe('Saved to Notion')
		t.error('Couldn’t reach Notion', { description: 'Your capture is kept.' })
		flushSync()
		expect(live('assertive')).toBe('Couldn’t reach Notion. Your capture is kept.')

		const section = container.querySelector('[data-parasol-toaster]') as HTMLElement
		await fireEvent.pointerEnter(section)
		expect(t.paused).toBe(true)
		expect(section.hasAttribute('data-expanded')).toBe(true)
		vi.advanceTimersByTime(60_000)
		expect(t.active).toHaveLength(2)
		await fireEvent.pointerLeave(section)
		expect(t.paused).toBe(false)

		const close = container.querySelector('[data-toast-close]') as HTMLElement
		await fireEvent.focusIn(close)
		expect(t.paused).toBe(true)
		await fireEvent.focusOut(close, { relatedTarget: document.body })
		expect(t.paused).toBe(false)
	})

	it('the action runs and closes the toast; Undo shows a countdown', async () => {
		const t = createToaster({ clock })
		const undo = vi.fn()
		const { container } = render(Toaster, { toaster: t })
		t.success('Flow archived', { action: { label: 'Undo', onClick: undo } })
		flushSync()
		expect(container.querySelector('.parasol-toast-bar')).not.toBeNull()
		await fireEvent.click(container.querySelector('[data-toast-action]') as HTMLElement)
		expect(undo).toHaveBeenCalledOnce()
		expect(t.active).toHaveLength(0)
	})

	it('keeps the focus it’s given over an open dialog, whose trap never hears of it', () => {
		const t = createToaster({ clock })
		const { container } = render(Toaster, { toaster: t })
		expect(container.querySelector('[data-parasol-toast-room]')).not.toBeNull()
		t.error('Couldn’t save', { action: { label: 'Try again', onClick: () => {} } })
		flushSync()
		const trap = vi.fn()
		document.addEventListener('focusin', trap)
		const button = container.querySelector<HTMLElement>('[data-toast-action]')!
		button.focus()
		expect(trap).toHaveBeenCalledTimes(1)
		button.blur()
		const dialog = document.body.appendChild(document.createElement('div'))
		dialog.setAttribute('role', 'dialog')
		dialog.dataset.state = 'open'
		button.focus()
		expect(trap).toHaveBeenCalledTimes(1)
		expect(document.activeElement).toBe(button)
		document.removeEventListener('focusin', trap)
		dialog.remove()
	})

	it('⇧⌘Z runs the newest Redo, and its button shows the keys as Undo’s does', async () => {
		const t = createToaster({ clock })
		const redo = vi.fn()
		const { container } = render(Toaster, { toaster: t, undoKey: true, os: 'mac' })
		t.info('Undone', { action: { label: 'Redo', onClick: redo, redo: true } })
		flushSync()
		const hints = container.querySelectorAll('[data-toast-keys]')
		expect(hints).toHaveLength(1)
		expect(hints[0].textContent).toBe('⇧⌘Z')
		expect(container.querySelector('[data-toast-action]')?.getAttribute('aria-keyshortcuts')).toBe('Shift+Meta+Z')
		await fireEvent.keyDown(window, { code: 'KeyZ', key: 'z', metaKey: true })
		expect(redo).not.toHaveBeenCalled()
		await fireEvent.keyDown(window, { code: 'KeyZ', key: 'z', metaKey: true, shiftKey: true })
		expect(redo).toHaveBeenCalledOnce()
	})

	it('⌘Z runs the newest Undo and shows the keys on it; not while typing or without undoKey', async () => {
		const t = createToaster({ clock })
		const first = vi.fn()
		const second = vi.fn()
		const { container } = render(Toaster, { toaster: t, undoKey: true, os: 'mac' })
		t.success('Flow archived', { action: { label: 'Undo', onClick: first, undo: true } })
		t.success('Property removed', { action: { label: 'Undo', onClick: second, undo: true } })
		flushSync()
		const hints = container.querySelectorAll('[data-toast-keys]')
		expect(hints).toHaveLength(1)
		expect(hints[0].closest('.parasol-toast')?.textContent).toContain('Property removed')
		expect(hints[0].textContent).toBe('⌘Z')
		expect(live('polite')).toBe('Property removed. Undo available, Command Z')
		// A description that ends its own sentence isn't announced with two full stops.
		t.success('Imported 2 rows', { description: 'New property: Owner.', action: { label: 'Undo', onClick: first, undo: true } })
		flushSync()
		expect(live('polite')).toBe('Imported 2 rows. New property: Owner. Undo available, Command Z')
		t.dismiss(t.active[0].id)
		flushSync()

		const input = document.createElement('input')
		document.body.append(input)
		await fireEvent.keyDown(input, { code: 'KeyZ', key: 'z', metaKey: true })
		expect(second).not.toHaveBeenCalled()
		input.remove()

		await fireEvent.keyDown(window, { code: 'KeyZ', key: 'z', ctrlKey: true })
		expect(second).not.toHaveBeenCalled()
		await fireEvent.keyDown(window, { code: 'KeyZ', key: 'z', metaKey: true })
		expect(second).toHaveBeenCalledOnce()
		expect(first).not.toHaveBeenCalled()
		flushSync()
		expect(t.active.map((x) => x.title)).toEqual(['Flow archived'])

		const plain = createToaster({ clock })
		const off = vi.fn()
		const other = render(Toaster, { toaster: plain, os: 'mac', hotkeys: false })
		plain.success('Copied', { action: { label: 'Undo', onClick: off, undo: true } })
		flushSync()
		expect(other.container.querySelector('[data-toast-keys]')).toBeNull()
	})

	it('with the undo router installed, ⌘Z runs the toast through it once, newest used first', async () => {
		const page = { done: 1 }
		const reg = registerUndo({ label: 'page', canUndo: () => page.done > 0, canRedo: () => false, undo: () => page.done--, redo: () => {} })
		const uninstall = installUndoRouter(window, { mac: true })
		try {
			reg.used()
			const t = createToaster({ clock })
			const restore = vi.fn()
			render(Toaster, { toaster: t, undoKey: true, os: 'mac' })
			t.success('Row deleted', { action: { label: 'Undo', onClick: restore, undo: true } })
			flushSync()
			// The toast is newer than the page edit: ⌘Z is its Undo, run once.
			await fireEvent.keyDown(document.body, { code: 'KeyZ', key: 'z', metaKey: true })
			expect(restore).toHaveBeenCalledOnce()
			expect(page.done).toBe(1)
			flushSync()
			// The toast is gone: the next ⌘Z goes on to the page.
			await fireEvent.keyDown(document.body, { code: 'KeyZ', key: 'z', metaKey: true })
			expect(restore).toHaveBeenCalledOnce()
			expect(page.done).toBe(0)
		} finally {
			uninstall()
			reg.unregister()
		}
	})

	it('⌥T moves focus to the newest toast, which fans out and pauses the stack', async () => {
		const t = createToaster({ clock })
		const { container } = render(Toaster, { toaster: t, os: 'mac' })
		t.info('Copied link')
		t.success('Saved to Notion', { action: { label: 'View', onClick: () => {} } })
		flushSync()
		await fireEvent.keyDown(window, { code: 'KeyT', key: '†', altKey: true })
		const focused = document.activeElement as HTMLElement
		expect(focused.matches('[data-toast-action]')).toBe(true)
		expect(focused.closest('.parasol-toast')?.textContent).toContain('Saved to Notion')
		expect(t.paused).toBe(true)
		expect(container.querySelector('[data-parasol-toaster]')?.hasAttribute('data-expanded')).toBe(true)
	})

	it('F8 does the same (design rule 19); Esc closes the toast and puts focus back', async () => {
		const t = createToaster({ clock })
		render(Toaster, { toaster: t, os: 'mac' })
		const field = document.createElement('button')
		document.body.append(field)
		field.focus()
		t.info('Draft discarded', { action: { label: 'Undo', onClick: () => {}, undo: true } })
		flushSync()
		await fireEvent.keyDown(window, { key: 'F8', code: 'F8' })
		const action = document.activeElement as HTMLElement
		expect(action.matches('[data-toast-action]')).toBe(true)
		await fireEvent.keyDown(action, { key: 'Escape' })
		await Promise.resolve()
		expect(document.activeElement).toBe(field)
		expect(t.active).toHaveLength(0)
		field.remove()
	})

	it('with hotkeysWithin, ⌘Z, ⌥T and F8 work only from inside that element', async () => {
		const app = document.createElement('div')
		const inside = document.createElement('button')
		const outside = document.createElement('button')
		app.append(inside)
		document.body.append(app, outside)
		try {
			const t = createToaster({ clock })
			const undo = vi.fn()
			render(Toaster, { toaster: t, undoKey: true, os: 'mac', hotkeysWithin: app })
			t.success('Note deleted', { action: { label: 'Undo', onClick: undo, undo: true } })
			flushSync()
			for (const key of [{ code: 'KeyZ', key: 'z', metaKey: true }, { code: 'KeyT', key: '†', altKey: true }, { key: 'F8', code: 'F8' }]) {
				outside.focus()
				await fireEvent.keyDown(outside, key)
				expect(document.activeElement).toBe(outside)
			}
			expect(undo).not.toHaveBeenCalled()
			inside.focus()
			await fireEvent.keyDown(inside, { key: 'F8', code: 'F8' })
			expect((document.activeElement as HTMLElement).matches('[data-toast-action]')).toBe(true)
			inside.focus()
			await fireEvent.keyDown(inside, { code: 'KeyZ', key: 'z', metaKey: true })
			expect(undo).toHaveBeenCalledOnce()
		} finally {
			app.remove()
			outside.remove()
		}
	})

	it('a link in the description opens its page and closes the toast; update can clear it', async () => {
		const t = createToaster({ clock })
		const open = vi.fn()
		const { container } = render(Toaster, { toaster: t })
		t.error('Couldn’t reach Notion', {
			id: 'save',
			description: 'Your capture is saved in Drafts.',
			link: { text: 'Drafts', onClick: open },
			action: { label: 'Retry', onClick: () => {}, keepOpen: true },
		})
		flushSync()
		const link = container.querySelector('[data-toast-link]') as HTMLAnchorElement
		expect(link.textContent).toBe('Drafts')
		expect(link.closest('.parasol-toast-description')?.textContent?.trim()).toBe('Your capture is saved in Drafts.')

		t.update('save', { status: 'success', title: 'Saved to Notion', description: 'Reading List', action: undefined, link: undefined })
		flushSync()
		expect(container.querySelector('[data-toast-link]')).toBeNull()
		expect(container.querySelector('[data-toast-action]')).toBeNull()

		t.error('Couldn’t save', { description: 'Your capture is saved in Drafts.', link: { text: 'Drafts', onClick: open } })
		flushSync()
		await fireEvent.click(container.querySelector('[data-toast-link]') as HTMLElement)
		expect(open).toHaveBeenCalledOnce()
		expect(t.active.map((x) => x.title)).toEqual(['Saved to Notion'])
	})
	it('update fades the text in again only when the words change', () => {
		const t = createToaster({ clock })
		const { container } = render(Toaster, { toaster: t })
		t.loading('Uploading 2 files…', { id: 'up' })
		flushSync()
		const first = container.querySelector('.parasol-toast-text')
		expect(first?.hasAttribute('data-changed')).toBe(false)
		// Same words, a new duration and an action: the same text element, no fade.
		t.update('up', { title: 'Uploading 2 files…', duration: 9000, action: { label: 'Stop', onClick: () => {} } })
		flushSync()
		expect(container.querySelector('.parasol-toast-text')).toBe(first)
		// New words: drawn again, marked to fade in.
		t.update('up', { title: 'Uploaded 2 files', status: 'success' })
		flushSync()
		const next = container.querySelector('.parasol-toast-text')
		expect(next).not.toBe(first)
		expect(next?.hasAttribute('data-changed')).toBe(true)
	})
})
