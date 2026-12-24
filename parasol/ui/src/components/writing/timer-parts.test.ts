// The writing timer's parts: the dial (drag-free: its keys and fields, the hour
// rings), StatusTimer (Start, Pause, Resume, Stop, the dial in a popover), the resume question
// after a reload, FloatingTimer only in Focus mode with a session going, and WritingStatus showing
// none unless given a timer.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import TimerDial from './timer-dial.svelte'
import StatusTimer from './status-timer.svelte'
import FloatingTimer from './floating-timer.svelte'
import WritingStatus from './writing-status.svelte'
import { createWritingTimer, type WritingTimer } from './timer.svelte'

const KEY = 'test:timer-parts'
let timers: WritingTimer[] = []
const make = (opts = {}) => {
	const t = createWritingTimer({ storageKey: KEY, player: () => ({ play() {}, stop() {} }), ...opts })
	timers.push(t)
	return t
}

beforeEach(() => {
	localStorage.clear()
	// jsdom has no Web Animations; Svelte's transitions run on it. An animation that ends at once.
	Element.prototype.animate ??= function () {
		const a = { onfinish: null as null | (() => void), cancel() {}, finished: Promise.resolve(), currentTime: 0, playState: 'finished' }
		queueMicrotask(() => a.onfinish?.())
		return a as unknown as Animation
	}
})
afterEach(() => {
	cleanup()
	for (const t of timers) t.destroy()
	timers = []
	vi.useRealTimers()
})

describe('TimerDial', () => {
	it('is a slider: arrows move a minute, Page keys five, Home and End the ends', async () => {
		render(TimerDial, { seconds: 25 * 60 })
		const face = screen.getByTestId('timer-dial-face')
		expect(face.getAttribute('role')).toBe('slider')
		expect(face.getAttribute('aria-valuenow')).toBe('25')
		expect(face.getAttribute('aria-valuetext')).toBe('25 minutes')
		await fireEvent.keyDown(face, { key: 'ArrowUp' })
		expect(face.getAttribute('aria-valuenow')).toBe('26')
		await fireEvent.keyDown(face, { key: 'PageDown' })
		expect(face.getAttribute('aria-valuenow')).toBe('21')
		await fireEvent.keyDown(face, { key: 'End' })
		expect(face.getAttribute('aria-valuenow')).toBe('180')
		await fireEvent.keyDown(face, { key: 'ArrowUp' })
		expect(face.getAttribute('aria-valuenow')).toBe('180')
		await fireEvent.keyDown(face, { key: 'Home' })
		expect(face.getAttribute('aria-valuenow')).toBe('1')
		expect((screen.getByTestId('timer-dial-minutes') as HTMLInputElement).value).toBe('01')
	})

	it('fills one ring per hour', () => {
		render(TimerDial, { seconds: 25 * 60 })
		expect(screen.queryByTestId('timer-dial-ring-1')).toBeTruthy()
		expect(screen.queryByTestId('timer-dial-ring-2')).toBeNull()
		cleanup()
		render(TimerDial, { seconds: 150 * 60 })
		for (const n of [1, 2, 3]) expect(screen.queryByTestId(`timer-dial-ring-${n}`)).toBeTruthy()
	})

	it('takes typed minutes and seconds, pads them on leaving, and starts on Enter', async () => {
		const onstart = vi.fn()
		render(TimerDial, { seconds: 25 * 60, onstart, oncancel: () => {} })
		const min = screen.getByTestId('timer-dial-minutes') as HTMLInputElement
		const sec = screen.getByTestId('timer-dial-seconds') as HTMLInputElement
		await fireEvent.focus(min)
		await fireEvent.input(min, { target: { value: '5' } })
		await fireEvent.input(sec, { target: { value: '7' } })
		await fireEvent.blur(sec)
		expect(min.value).toBe('05')
		expect(sec.value).toBe('07')
		expect(screen.getByTestId('timer-dial-face').getAttribute('aria-valuetext')).toBe('5 minutes 7 seconds')
		await fireEvent.keyDown(min, { key: 'Enter' })
		expect(onstart).toHaveBeenCalledWith(307)
	})

	it('moves round its fields and buttons with the arrow keys', async () => {
		render(TimerDial, { seconds: 1500, onstart: () => {}, oncancel: () => {}, sound: false })
		const min = screen.getByTestId('timer-dial-minutes')
		min.focus()
		await fireEvent.keyDown(min, { key: 'ArrowRight' })
		expect(document.activeElement).toBe(screen.getByTestId('timer-dial-seconds'))
		await fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
		expect(document.activeElement).toBe(screen.getByTestId('timer-dial-cancel'))
		await fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' })
		expect(document.activeElement).toBe(screen.getByTestId('timer-dial-start'))
		await fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' })
		expect(document.activeElement).toBe(screen.getByTestId('timer-dial-sound'))
		await fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' })
		expect(document.activeElement).toBe(screen.getByTestId('timer-dial-start'))
	})

	it('read-only, it shows the time and nothing changes it', async () => {
		render(TimerDial, { seconds: 754, readonly: true })
		const face = screen.getByTestId('timer-dial-face')
		await fireEvent.keyDown(face, { key: 'ArrowUp' })
		expect((screen.getByTestId('timer-dial-minutes') as HTMLInputElement).value).toBe('12')
		expect((screen.getByTestId('timer-dial-seconds') as HTMLInputElement).value).toBe('34')
		expect(screen.queryByTestId('timer-dial-start')).toBeNull()
		expect(screen.queryByTestId('timer-dial-sound')).toBeNull()
	})
})

describe('StatusTimer', () => {
	it('starts, pauses, resumes and stops', async () => {
		const t = make()
		render(StatusTimer, { timer: t })
		expect(screen.getByTestId('status-timer-length').textContent).toContain('25:00')
		await fireEvent.click(screen.getByTestId('status-timer-start'))
		expect(t.state).toBe('running')
		expect(screen.getByTestId('status-timer-countdown').textContent).toBe('25:00')
		await fireEvent.click(screen.getByTestId('status-timer-pause'))
		expect(t.state).toBe('paused')
		await fireEvent.click(screen.getByTestId('status-timer-resume'))
		expect(t.state).toBe('running')
		await fireEvent.click(screen.getByTestId('status-timer-stop'))
		expect(t.state).toBe('idle')
		expect(t.last?.completed).toBe(false)
	})

	it('sets the length on the dial and starts from it', async () => {
		const t = make()
		render(StatusTimer, { timer: t })
		await fireEvent.click(screen.getByTestId('status-timer-length'))
		const face = await screen.findByTestId('status-timer-dial-face')
		await fireEvent.keyDown(face, { key: 'PageUp' })
		expect(screen.queryByTestId('status-timer-dial-sound')).toBeNull() // no sounds given
		await fireEvent.click(screen.getByTestId('status-timer-dial-start'))
		expect(t.state).toBe('running')
		expect(t.planned).toBe(30 * 60)
		expect(t.duration).toBe(30 * 60)
	})

	it('offers Play sounds when the app gave sounds', async () => {
		const t = make({ sounds: { end: 'end.mp3' } })
		render(StatusTimer, { timer: t })
		await fireEvent.click(screen.getByTestId('status-timer-length'))
		const sound = await screen.findByTestId('status-timer-dial-sound')
		await fireEvent.click(sound)
		expect(t.sound).toBe(true)
	})

	it('after a reload paused a session, asks to pick it up', async () => {
		const a = make()
		a.start(600)
		window.dispatchEvent(new Event('pagehide'))
		a.destroy()
		const t = make()
		render(StatusTimer, { timer: t })
		const prompt = await screen.findByTestId('timer-prompt')
		expect(prompt.textContent).toContain('Pick up where you left off?')
		expect(prompt.textContent).toMatch(/interrupted with (10:00|9:59) left/)
		await fireEvent.click(screen.getByTestId('timer-prompt-continue'))
		expect(t.state).toBe('running')
		await tick()
		expect(t.interrupted).toBe(false)
	})

	it('Stop in the question ends the session', async () => {
		const a = make()
		a.start(600)
		a.destroy()
		const t = make()
		render(StatusTimer, { timer: t })
		await fireEvent.click(await screen.findByTestId('timer-prompt-stop'))
		expect(t.state).toBe('idle')
		expect(t.last?.completed).toBe(false)
	})
})

describe('FloatingTimer', () => {
	it('shows only in Focus mode while a session is going', async () => {
		const t = make()
		const { rerender } = render(FloatingTimer, { timer: t, shown: true })
		expect(screen.queryByTestId('floating-timer')).toBeNull()
		t.start()
		await tick()
		expect(screen.getByTestId('floating-timer-countdown').textContent).toBe('25:00')
		await rerender({ timer: t, shown: true, hidden: true })
		await vi.waitFor(() => expect(screen.queryByTestId('floating-timer')).toBeNull())
		await rerender({ timer: t, shown: false, hidden: false })
		expect(screen.queryByTestId('floating-timer')).toBeNull()
	})

	it('is frosted in Paper mode and moves left by the offset', async () => {
		const t = make()
		t.start()
		render(FloatingTimer, { timer: t, shown: true, paper: true, offset: 320 })
		const el = screen.getByTestId('floating-timer')
		expect(el.classList.contains('paper')).toBe(true)
		expect(el.style.getPropertyValue('--parasol-floating-timer-offset')).toBe('320px')
	})
})

describe('WritingStatus', () => {
	it('has no timer unless given one', () => {
		render(WritingStatus, { words: 10 })
		expect(screen.queryByTestId('status-timer')).toBeNull()
		cleanup()
		render(WritingStatus, { words: 10, timer: make() })
		expect(screen.getByTestId('status-timer')).toBeTruthy()
	})
})
