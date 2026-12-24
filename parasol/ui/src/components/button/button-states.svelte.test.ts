// Button `status`, `disabledReason`, `holdToConfirm`, and the spinner timing (useDelayedBusy).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { flushSync, tick } from 'svelte'
import Fixture from './ButtonStatesFixture.test.svelte'
import { shellTipOf } from '../../desktop/shellTooltip.svelte'
import { HOLD_MS } from '../../hold-confirm'

class StubObserver {
	observe() {}
	unobserve() {}
	disconnect() {}
}

beforeEach(() => {
	vi.useFakeTimers()
	vi.stubGlobal('ResizeObserver', StubObserver)
	vi.stubGlobal('IntersectionObserver', StubObserver)
})
afterEach(() => {
	cleanup()
	vi.useRealTimers()
	vi.unstubAllGlobals()
	document.body.innerHTML = ''
})

const shownOf = (el: HTMLElement) => el.querySelector('[data-on]')?.getAttribute('data-state')
/** jsdom has no PointerEvent; a MouseEvent with the pointer's name carries what the hold reads. */
const pointer = (type: string, el: Element) => el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }))
/** A real click (a mouse's: detail 1). */
const mouseClick = (el: Element) => el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, detail: 1 }))

describe('Button status', () => {
	it('stacks every state in one cell, so its width never changes, and only the shown one is named', () => {
		render(Fixture)
		const save = screen.getByTestId('save')
		expect(save.querySelectorAll('[data-state]')).toHaveLength(4)
		expect(shownOf(save)).toBe('idle')
		expect(screen.getByRole('button', { name: 'Save changes' })).toBe(save)
	})

	it('pending: blocked and busy at once, but the spinner waits 300ms', async () => {
		const onclick = vi.fn()
		const props = $state({ status: 'idle' as const as 'idle' | 'pending' | 'done' | 'error', onclick })
		render(Fixture, props)
		const save = screen.getByTestId('save')
		props.status = 'pending'
		flushSync()
		expect(save).toHaveAttribute('aria-busy', 'true')
		expect(save).toHaveAttribute('aria-disabled', 'true')
		expect(shownOf(save)).toBe('idle')
		mouseClick(save)
		expect(onclick).not.toHaveBeenCalled()
		vi.advanceTimersByTime(300)
		flushSync()
		expect(shownOf(save)).toBe('pending')
	})

	it('a quick save never shows the spinner', () => {
		const props = $state({ status: 'idle' as 'idle' | 'pending' | 'done' | 'error' })
		render(Fixture, props)
		const save = screen.getByTestId('save')
		props.status = 'pending'
		flushSync()
		vi.advanceTimersByTime(200)
		props.status = 'done'
		flushSync()
		expect(shownOf(save)).toBe('done')
		vi.advanceTimersByTime(1000)
		flushSync()
		expect(shownOf(save)).toBe('done')
	})

	it('once shown, the spinner stays at least 500ms before done', () => {
		const props = $state({ status: 'idle' as 'idle' | 'pending' | 'done' | 'error' })
		render(Fixture, props)
		const save = screen.getByTestId('save')
		props.status = 'pending'
		flushSync()
		vi.advanceTimersByTime(350)
		flushSync()
		expect(shownOf(save)).toBe('pending')
		props.status = 'done'
		flushSync()
		vi.advanceTimersByTime(400)
		flushSync()
		expect(shownOf(save)).toBe('pending')
		vi.advanceTimersByTime(100)
		flushSync()
		expect(shownOf(save)).toBe('done')
		expect(screen.getByRole('button', { name: 'Saved' })).toBe(save)
	})

	it('error shows Retry, and a click runs onclick again', () => {
		const onclick = vi.fn()
		render(Fixture, { status: 'error', onclick })
		const save = screen.getByTestId('save')
		expect(save).toHaveAttribute('data-status-shown', 'error')
		expect(screen.getByRole('button', { name: 'Retry' })).toBe(save)
		mouseClick(save)
		expect(onclick).toHaveBeenCalledOnce()
	})
})

describe('Button disabledReason', () => {
	it('stays focusable with aria-disabled, says why, and its clicks do nothing', () => {
		const onclick = vi.fn()
		render(Fixture, { reason: 'Connect Notion to export', onclick })
		const exp = screen.getByTestId('export')
		expect(exp).not.toHaveAttribute('disabled')
		expect(exp).toHaveAttribute('aria-disabled', 'true')
		expect(exp).toHaveAttribute('aria-description', 'Connect Notion to export')
		expect(shellTipOf(exp)?.text).toBe('Connect Notion to export')
		exp.focus()
		expect(document.activeElement).toBe(exp)
		mouseClick(exp)
		expect(onclick).not.toHaveBeenCalled()
	})

	it("an icon button's tip keeps its name over the reason, and gets its own tip back when enabled", async () => {
		const props = $state({ reason: 'Nothing to share yet' as string | undefined })
		render(Fixture, props)
		const icon = screen.getByTestId('icon')
		expect(shellTipOf(icon)?.text).toBe('Share\nNothing to share yet')
		props.reason = undefined
		flushSync()
		await tick()
		expect(shellTipOf(icon)?.text).toBe('Share')
		expect(icon).not.toHaveAttribute('aria-disabled')
	})

	it('BarButton passes it on: icon-only, its tip names it and says why', () => {
		render(Fixture, { reason: 'Nothing to download' })
		const bar = screen.getByTestId('bar')
		expect(bar).toHaveAttribute('aria-disabled', 'true')
		expect(shellTipOf(bar)?.text).toBe('Download\nNothing to download')
	})
})

describe('holdToConfirm', () => {
	it('a click does nothing; holding for 1s runs it', () => {
		const onremove = vi.fn()
		render(Fixture, { onremove })
		const del = screen.getByTestId('delete')
		pointer('pointerdown', del)
		pointer('pointerup', del)
		mouseClick(del)
		expect(onremove).not.toHaveBeenCalled()
		pointer('pointerdown', del)
		expect(del).toHaveAttribute('data-parasol-hold', 'holding')
		vi.advanceTimersByTime(HOLD_MS)
		expect(onremove).toHaveBeenCalledOnce()
		pointer('pointerup', del)
		mouseClick(del)
		expect(onremove).toHaveBeenCalledOnce()
	})

	it('letting go early drains it with nothing done', () => {
		const onremove = vi.fn()
		render(Fixture, { onremove })
		const del = screen.getByTestId('delete')
		pointer('pointerdown', del)
		vi.advanceTimersByTime(HOLD_MS - 100)
		pointer('pointerleave', del)
		expect(del).toHaveAttribute('data-parasol-hold', 'draining')
		vi.advanceTimersByTime(1000)
		expect(onremove).not.toHaveBeenCalled()
	})

	it('holds from the keyboard: Enter held runs it, Enter tapped does not', async () => {
		const onremove = vi.fn()
		render(Fixture, { onremove })
		const del = screen.getByTestId('delete')
		await fireEvent.keyDown(del, { key: 'Enter' })
		await fireEvent.keyUp(del, { key: 'Enter' })
		vi.advanceTimersByTime(HOLD_MS)
		expect(onremove).not.toHaveBeenCalled()
		await fireEvent.keyDown(del, { key: 'Enter' })
		vi.advanceTimersByTime(HOLD_MS)
		expect(onremove).toHaveBeenCalledOnce()
	})

	it('a screen reader click arms it; a second runs it', () => {
		const onremove = vi.fn()
		render(Fixture, { onremove })
		const del = screen.getByTestId('delete')
		expect(del).toHaveAttribute('aria-description', 'Press and hold to confirm')
		del.click()
		expect(onremove).not.toHaveBeenCalled()
		expect(del).toHaveAttribute('data-parasol-hold', 'armed')
		del.click()
		expect(onremove).toHaveBeenCalledOnce()
	})

	it('works on a menu item: selects only after the hold', async () => {
		const onselect = vi.fn()
		render(Fixture, { menu: true, onselect })
		await tick()
		const item = await screen.findByTestId('menu-delete')
		expect(item).toHaveAttribute('data-parasol-hold', 'idle')
		pointer('pointerdown', item)
		pointer('pointerup', item)
		mouseClick(item)
		await fireEvent.keyDown(item, { key: 'Enter' })
		await fireEvent.keyUp(item, { key: 'Enter' })
		await tick()
		expect(onselect).not.toHaveBeenCalled()
		pointer('pointerdown', item)
		vi.advanceTimersByTime(HOLD_MS)
		await tick()
		expect(onselect).toHaveBeenCalledOnce()
	})
})
