// ThemeMenu's picker loads apart from its button: after the app's first content (whenFirstContent),
// or sooner on intent (a press, focus, opening). Asked open before it's in, the popover waits for it
// up to the spinner delay, so a quick arrival opens it whole; a longer wait opens on a wait with the
// picker's search at its place that keeps what's typed (caret and composition too), a failure says
// so with Try again. The picker's code is swapped for one each test holds.
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import { flushSync } from 'svelte'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte'
import ThemeMenu from './theme-menu.svelte'
import { createTheme, themeGroups } from '../../theme.svelte'
import { createLook } from '../../look.svelte'
import { loadLater, type LoadLater } from '../../load-later.svelte'
import { holdFirstContent } from '../../first-content'
import { viewport } from '../../viewport.svelte'
import { BUSY_DELAY_MS } from '../../delayed-busy.svelte'

const held = vi.hoisted(() => ({ code: undefined as unknown as LoadLater<unknown> }))
vi.mock('./picker-code.svelte', () => ({
	themePicker: {
		get name() {
			return held.code.name
		},
		get current() {
			return held.code.current
		},
		get error() {
			return held.code.error
		},
		get loading() {
			return held.code.loading
		},
		load: () => held.code.load(),
		preload: () => held.code.preload(),
	},
}))

const sheets = vi.hoisted(() => ({ going: 0, most: 0, asked: [] as string[] }))
vi.mock('../../theme-sheets', async (original) => ({
	...(await original<typeof import('../../theme-sheets')>()),
	loadThemeSheet: async (id: string) => {
		sheets.asked.push(id)
		sheets.most = Math.max(sheets.most, ++sheets.going)
		await new Promise((r) => setTimeout(r, 5))
		sheets.going--
		return true
	},
}))

type Gate = { resolve: () => void; reject: (err: Error) => void }
let gates: Gate[] = []
const fetch = vi.fn(
	() =>
		new Promise<{ default: unknown }>((resolve, reject) => {
			gates.push({ resolve: () => void import('./theme-picker.svelte').then(resolve), reject })
		}),
)
/** Lets the last fetch of the picker's code arrive. */
const arrive = () => gates.at(-1)!.resolve()

// The picker's module graph is transformed once here, so a test's wait for it is only its own.
beforeAll(() => import('./theme-picker.svelte'))
// The app's first content is on its way in every test but the one about it: nothing loads on its own.
let release = () => {}
beforeEach(() => {
	gates = []
	fetch.mockClear()
	held.code = loadLater(fetch, 'The theme picker', (m: { default: unknown }) => m.default)
	release = holdFirstContent()
})
afterEach(() => {
	cleanup()
	release()
})
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))
/** Records whether the wait was ever drawn. */
function watchWait() {
	const seen = { wait: false }
	const observer = new MutationObserver(() => (seen.wait ||= !!document.querySelector('[data-testid="theme-picker-wait"]')))
	observer.observe(document.body, { childList: true, subtree: true })
	return { seen, stop: () => observer.disconnect() }
}

const button = () => screen.getByTestId('theme-open')
const pickerSearch = () => screen.findByRole('combobox', { name: 'Search themes' })

describe('ThemeMenu', () => {
	it('fetches nothing until the button is wanted, then the picker once', async () => {
		render(ThemeMenu, { theme: createTheme({ key: 'test:theme-menu' }) })
		expect(fetch).not.toHaveBeenCalled()
		await fireEvent.pointerDown(button())
		expect(fetch).toHaveBeenCalledTimes(1)
		await fireEvent.click(button())
		expect(fetch).toHaveBeenCalledTimes(1)
	})

	it('loads the picker once the app’s first content has drawn and the browser is idle, with no intent', async () => {
		render(ThemeMenu, { theme: createTheme({ key: 'test:theme-menu' }) })
		await pause(50)
		expect(fetch).not.toHaveBeenCalled()
		release()
		await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
	})

	it.each([true, false])('the wait’s search takes the caret, except under a finger (touch: %s)', async (touch) => {
		vi.stubGlobal('matchMedia', (query: string) => ({ matches: touch && query === '(pointer: coarse)', media: query, addEventListener() {}, removeEventListener() {} }))
		onTestFinished(() => void vi.unstubAllGlobals())
		// Focus that comes and goes raises the keyboard too.
		const focused: EventTarget[] = []
		const note = (e: FocusEvent) => focused.push(e.target!)
		document.addEventListener('focusin', note)
		onTestFinished(() => document.removeEventListener('focusin', note))
		render(ThemeMenu, { theme: createTheme({ key: 'test:theme-menu' }), open: true })
		const field = await screen.findByTestId('theme-picker-wait-search')
		await pause(50)
		expect(focused.includes(field)).toBe(!touch)
	})

	it.each([
		{ phone: true, loads: 'loads the first cards’ colors, one file at a time, once the app’s first content has drawn' },
		{ phone: false, loads: 'loads no colors before it opens' },
	])('phone: $phone, it $loads', async ({ phone }) => {
		sheets.asked = []
		sheets.most = 0
		viewport.phone = phone
		onTestFinished(() => void (viewport.phone = false))
		render(ThemeMenu, { theme: createTheme({ key: 'test:theme-menu' }) })
		await pause(50)
		expect(sheets.asked).toEqual([])
		release()
		if (phone) await waitFor(() => expect(sheets.asked.slice(0, 3)).toEqual(themeGroups.flatMap((g) => g.themes).slice(0, 3)), { timeout: 2000 })
		else await pause(300)
		expect(sheets.most).toBe(phone ? 1 : 0)
	})

	it('pressed just before the picker is in: open at once (the trigger says so), drawn once it arrives, whole, never on the wait', async () => {
		render(ThemeMenu, { theme: createTheme({ key: 'test:theme-menu', fallback: 'light' }) })
		const watch = watchWait()
		await fireEvent.click(button())
		await pause(BUSY_DELAY_MS / 3)
		expect(screen.queryByTestId('theme-menu')).toBeNull()
		expect(button()).toHaveAttribute('aria-expanded', 'true')
		expect(button()).toHaveAttribute('data-state', 'open')
		arrive()
		await pickerSearch()
		await waitFor(() => expect(screen.getByTestId('theme-menu').contains(document.activeElement)).toBe(true))
		watch.stop()
		expect(watch.seen.wait).toBe(false)
	})

	// What closes the open popover closes it while it waits, as if it had been there since the press.
	const closers: [string, () => Promise<unknown>][] = [
		['Esc', () => fireEvent.keyDown(document.body, { key: 'Escape' })],
		// jsdom has no PointerEvent; a MouseEvent named pointerdown carries what clickAway reads.
		['a press outside', async () => ['pointerdown', 'mousedown', 'mouseup', 'click'].forEach((type) => document.body.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 })))],
		['a second press of the trigger', () => fireEvent.click(button())],
	]
	it.each(closers)('pending, %s closes it, and it stays closed when the picker arrives', async (_, act) => {
		render(ThemeMenu, { theme: createTheme({ key: 'test:theme-menu' }) })
		const elsewhere = document.body.appendChild(Object.assign(document.createElement('button'), { textContent: 'Elsewhere' }))
		elsewhere.dataset.testid = 'elsewhere'
		onTestFinished(() => elsewhere.remove())
		button().focus()
		await fireEvent.click(button())
		expect(button()).toHaveAttribute('aria-expanded', 'true')
		await act()
		await waitFor(() => expect(button()).toHaveAttribute('aria-expanded', 'false'))
		arrive()
		await pause(BUSY_DELAY_MS + 50)
		expect(screen.queryByTestId('theme-menu')).toBeNull()
		expect(button()).toHaveAttribute('aria-expanded', 'false')
	})

	it('pending, focus moved elsewhere comes back to its button and it stays open, as the popover’s focus trap does', async () => {
		render(ThemeMenu, { theme: createTheme({ key: 'test:theme-menu' }) })
		const elsewhere = document.body.appendChild(Object.assign(document.createElement('button'), { textContent: 'Elsewhere' }))
		onTestFinished(() => elsewhere.remove())
		button().focus()
		await fireEvent.click(button())
		elsewhere.focus()
		expect(button()).toHaveFocus()
		expect(button()).toHaveAttribute('aria-expanded', 'true')
	})

	it('pending, Esc first clears what was typed and keeps it open, as the picker’s search does; the next Esc closes it', async () => {
		render(ThemeMenu, { theme: createTheme({ key: 'test:theme-menu', fallback: 'light' }) })
		button().focus()
		await fireEvent.click(button())
		for (const key of 'sep') await fireEvent.keyDown(button(), { key })
		await fireEvent.keyDown(button(), { key: 'Escape' })
		expect(button()).toHaveAttribute('aria-expanded', 'true')
		arrive()
		const search = await pickerSearch()
		expect(search).toHaveValue('')
		await fireEvent.keyDown(search, { key: 'Escape' })
		await waitFor(() => expect(button()).toHaveAttribute('aria-expanded', 'false'))
	})

	it('pending, what is typed goes to the picker’s search once it is drawn', async () => {
		render(ThemeMenu, { theme: createTheme({ key: 'test:theme-menu', fallback: 'light' }) })
		button().focus()
		await fireEvent.click(button())
		for (const key of 'sep') await fireEvent.keyDown(button(), { key })
		arrive()
		const search = await pickerSearch()
		await waitFor(() => expect(search).toHaveValue('sep'))
		expect(search).toHaveFocus()
	})

	it('opened by the pointer well before the picker is in: its search waits at its place and what is typed carries over', async () => {
		render(ThemeMenu, { theme: createTheme({ key: 'test:theme-menu', fallback: 'light' }) })
		await fireEvent.click(button())
		const wait = await screen.findByTestId('theme-picker-wait-search')
		expect(wait).toHaveAttribute('placeholder', 'Search themes')
		await fireEvent.input(wait, { target: { value: 'sep' } })
		arrive()
		const search = await pickerSearch()
		await waitFor(() => expect(search).toHaveValue('sep'))
		expect(search).toHaveFocus()
		expect(screen.queryByTestId('theme-picker-wait')).toBeNull()
		expect(screen.getAllByRole('option').map((o) => o.dataset.galleryCard)).toEqual(['sepia'])
	})

	it('hands over the selection too: typing over it after the swap replaces what was selected', async () => {
		render(ThemeMenu, { theme: createTheme({ key: 'test:theme-menu', fallback: 'light' }) })
		await fireEvent.click(button())
		const wait = (await screen.findByTestId('theme-picker-wait-search')) as HTMLInputElement
		await fireEvent.input(wait, { target: { value: 'sepia' } })
		wait.setSelectionRange(2, 4, 'backward')
		arrive()
		const search = (await pickerSearch()) as HTMLInputElement
		await waitFor(() => expect(search).toHaveValue('sepia'))
		expect([search.selectionStart, search.selectionEnd, search.selectionDirection]).toEqual([2, 4, 'backward'])
	})

	it('keeps the wait while an input method is composing, and swaps once the composition ends', async () => {
		render(ThemeMenu, { theme: createTheme({ key: 'test:theme-menu', fallback: 'light' }) })
		await fireEvent.click(button())
		const wait = await screen.findByTestId('theme-picker-wait-search')
		await fireEvent.input(wait, { target: { value: 'に' } })
		await fireEvent.compositionStart(wait)
		await fireEvent.input(wait, { target: { value: 'に日' } })
		arrive()
		await pause(50)
		expect(screen.getByTestId('theme-picker-wait-search')).toBe(wait)
		expect(screen.queryByTestId('theme-picker')).toBeNull()
		await fireEvent.compositionEnd(wait)
		// Nothing matches, so the search is no combobox here: found by its place.
		const search = (await screen.findByTestId('theme-picker')).querySelector('input[type="search"]')
		await waitFor(() => expect(search).toHaveValue('に日'))
		expect(search).toHaveFocus()
	})

	// Where the focus lands inside is the browser's to say (jsdom finds nothing tabbable, so Bits UI
	// focuses the popover itself); here, that the keys open it whole and the focus goes into it.
	it.each(['Enter', ' '])('opens whole from the keyboard (%j) once the picker is in, the focus inside it', async (key) => {
		render(ThemeMenu, { theme: createTheme({ key: 'test:theme-menu' }) })
		button().focus()
		const loaded = held.code.load()
		arrive()
		await loaded
		await fireEvent.keyDown(button(), { key })
		flushSync()
		// The first frame it's open in has the picker, not the wait.
		expect(screen.getByTestId('theme-picker')).toBeInTheDocument()
		expect(screen.queryByTestId('theme-picker-wait')).toBeNull()
		await waitFor(() => expect(screen.getByTestId('theme-menu').contains(document.activeElement)).toBe(true))
	})

	it("says so when the picker doesn't load, and Try again brings it", async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {})
		render(ThemeMenu, { theme: createTheme({ key: 'test:theme-menu' }), open: true })
		await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
		gates[0].reject(new TypeError('Failed to fetch dynamically imported module'))
		const alert = await screen.findByRole('alert')
		expect(alert).toHaveTextContent("The theme picker didn't load.")
		await fireEvent.click(screen.getByTestId('theme-picker-wait-retry'))
		expect(fetch).toHaveBeenCalledTimes(2)
		expect(screen.getByTestId('theme-picker-wait')).toBeInTheDocument()
		arrive()
		await pickerSearch()
		expect(screen.queryByRole('alert')).toBeNull()
		log.mockRestore()
	})

	it('opened again after a failure: tries again, without the old failure', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {})
		const { rerender } = render(ThemeMenu, { theme: createTheme({ key: 'test:theme-menu' }), open: true })
		await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
		gates[0].reject(new TypeError('Failed to fetch dynamically imported module'))
		await screen.findByRole('alert')
		await rerender({ open: false })
		await waitFor(() => expect(screen.queryByTestId('theme-menu')).toBeNull())
		await rerender({ open: true })
		expect(fetch).toHaveBeenCalledTimes(2)
		expect(screen.queryByRole('alert')).toBeNull()
		arrive()
		await pickerSearch()
		expect(screen.queryByRole('alert')).toBeNull()
		log.mockRestore()
	})

	it('opened on the look well before the picker is in: a wait with no search, Esc goes back to the themes, and the first setting takes the keyboard once it arrives', async () => {
		const theme = createTheme({ key: 'test:theme-menu' })
		const look = createLook({ key: 'test:theme-menu-look', theme })
		render(ThemeMenu, { theme, look, open: true, page: 'look' })
		const wait = await screen.findByTestId('theme-picker-wait')
		expect(wait.querySelector('input')).toBeNull()
		arrive()
		const page = await screen.findByTestId('theme-look')
		await waitFor(() => expect(page.querySelector('.parasol-theme-look-body')?.contains(document.activeElement)).toBe(true))
	})

	it('Esc on the look’s wait goes back to the themes, as the Look page does, and keeps it open', async () => {
		const theme = createTheme({ key: 'test:theme-menu' })
		const look = createLook({ key: 'test:theme-menu-look', theme })
		render(ThemeMenu, { theme, look, open: true, page: 'look' })
		const wait = await screen.findByTestId('theme-picker-wait')
		await fireEvent.keyDown(wait, { key: 'Escape' })
		expect(await screen.findByTestId('theme-picker-wait-search')).toBeInTheDocument()
		expect(screen.getByTestId('theme-menu')).toBeInTheDocument()
	})
})
