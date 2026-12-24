import { afterEach, describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/svelte'
import { flushSync } from 'svelte'
import { writingModes, writingSetting, WRITING_DEFAULTS, WRITING_SETTING_KEY } from './setting.svelte'
import { PAPER_MOTION_DEFAULTS, resetPaperMotionSupport } from '../paper/paper-motion'
import MenuFixture from './MenuFixture.test.svelte'
import WritingSettings from './writing-settings.svelte'

describe('writing settings', () => {
	beforeEach(() => {
		writingSetting.reset()
		writingModes.focus = false
		writingModes.forget('a')
		// jsdom has no WebGL: the settings page asks, so say no (a test that needs it says yes).
		vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
		resetPaperMotionSupport()
	})
	afterEach(() => vi.restoreAllMocks())

	it('starts at the defaults and remembers a change', async () => {
		expect(writingSetting.text.width).toBeNull()
		expect(writingSetting.hemingway).toEqual(WRITING_DEFAULTS.hemingway)
		writingSetting.text.width = 860
		flushSync()
		await waitFor(() => expect(JSON.parse(localStorage.getItem(WRITING_SETTING_KEY)!).text.width).toBe(860))
	})

	it('keeps numbers in range and takes a whole new Teleprompter set', () => {
		writingSetting.text.width = 5000
		writingSetting.text.lineHeight = 1.637
		writingSetting.teleprompter = { ...writingSetting.teleprompter, speed: 1 }
		writingSetting.clamp()
		expect(writingSetting.text.width).toBe(1600)
		expect(writingSetting.text.lineHeight).toBe(1.65)
		expect(writingSetting.teleprompter.speed).toBe(5)
	})

	it('keeps Paper and Hemingway per page, Paper falling back to new pages’ setting', () => {
		expect(writingModes.on('a', 'paper')).toBe(false)
		writingSetting.paper.newDocs = true
		expect(writingModes.on('a', 'paper')).toBe(true)
		writingModes.set('a', 'paper', false)
		expect(writingModes.on('a', 'paper')).toBe(false)
		writingModes.toggle('a', 'hemingway')
		expect(writingModes.on('a', 'hemingway')).toBe(true)
		expect(writingModes.on('b', 'hemingway')).toBe(false)
	})

	it('the menu ticks and turns the modes on, and opens the Teleprompter and settings', async () => {
		const onteleprompter = vi.fn()
		const onsettings = vi.fn()
		render(MenuFixture, { onteleprompter, onsettings })
		const paper = await screen.findByTestId('writing-paper')
		await fireEvent.click(paper)
		await waitFor(() => expect(screen.getByTestId('state').textContent).toContain('paper'))
		await fireEvent.click(screen.getByTestId('writing-focus'))
		expect(writingModes.focus).toBe(true)
		await waitFor(() => expect(screen.getByTestId('writing-focus')).toHaveAttribute('aria-checked', 'true'))
		await fireEvent.click(screen.getByTestId('writing-teleprompter'))
		expect(onteleprompter).toHaveBeenCalled()
	})

	it('the settings page changes the options', async () => {
		render(WritingSettings)
		await fireEvent.click(screen.getByTestId('writing-hemingway-backspace'))
		expect(writingSetting.hemingway.backspace).toBe(false)
		const trigger = screen.getByTestId('writing-paper-desk')
		expect(trigger.textContent).toContain('Warm gray')
		// The field opens the picture picker in a popover (deskOf and chosenOf: paper-sources.test.ts).
		await fireEvent.click(trigger)
		expect(await screen.findByTestId('writing-paper-desk-picker')).toBeInTheDocument()
	})

	it('keeps Paper’s effects with the settings, in range, and resets them', () => {
		expect(writingSetting.paper.effects).toEqual(PAPER_MOTION_DEFAULTS)
		writingSetting.paper.effects.intensity = 3
		writingSetting.paper.effects.fpsCap = 47.6
		writingSetting.clamp()
		expect(writingSetting.paper.effects.intensity).toBe(1)
		expect(writingSetting.paper.effects.fpsCap).toBe(48)
		writingSetting.resetPaperEffects()
		expect(writingSetting.paper.effects).toEqual(PAPER_MOTION_DEFAULTS)
	})

	it('the settings page tunes Paper’s effects and resets them', async () => {
		writingSetting.paper.image = 'painting-a-marine'
		// Enough of a WebGL context for the preview's painting to start: every call succeeds.
		const gl = new Proxy({} as Record<string, unknown>, {
			get(_, key): unknown {
				if (typeof key !== 'string') return undefined
				if (/^[A-Z0-9_]+$/.test(key)) return 1
				if (key === 'getExtension') return (): null => null
				if (key === 'getAttribLocation') return (): number => 0
				if (key === 'getShaderParameter' || key === 'getProgramParameter') return (): boolean => true
				return (): object => ({})
			},
		})
		vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(gl as never)
		vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0)
		resetPaperMotionSupport()
		render(WritingSettings)
		expect(screen.queryByTestId('writing-paper-webgl')).toBeNull()
		const reset = screen.getByTestId('writing-paper-effects-reset')
		expect(reset).toBeDisabled()
		const slider = screen.getByTestId('writing-paper-intensity')
		const thumb = slider.querySelector<HTMLElement>('[role="slider"]') ?? screen.getAllByRole('slider', { name: 'Intensity' })[0]
		expect(thumb).toHaveAttribute('aria-valuetext', '60%')
		await fireEvent.keyDown(thumb, { key: 'ArrowRight' })
		await waitFor(() => expect(writingSetting.paper.effects.intensity).toBeCloseTo(0.61))
		await waitFor(() => expect(reset).not.toBeDisabled())
		await fireEvent.click(reset)
		expect(writingSetting.paper.effects.intensity).toBe(PAPER_MOTION_DEFAULTS.intensity)
		for (const key of ['speed', 'displacementPx', 'noiseScale', 'vignette', 'fpsCap', 'dprScale']) expect(screen.getByTestId(`writing-paper-${key}`)).toBeTruthy()
		// Grain is gone (it read as a moiré over the painting).
		expect(screen.queryByTestId('writing-paper-grain')).toBeNull()
		expect(screen.queryByRole('slider', { name: 'Grain' })).toBeNull()
	})

	it('says so when the browser can’t draw motion', () => {
		render(WritingSettings)
		expect(screen.getByTestId('writing-paper-webgl')).toBeInTheDocument()
	})

	it('previews the sheet on the chosen desk, as wide as the text width and its margins', async () => {
		render(WritingSettings)
		const preview = screen.getByTestId('writing-paper-preview')
		const sheet = preview.querySelector<HTMLElement>('[data-parasol-paper-sheet]')!
		expect(preview.querySelector('[data-parasol-paper-desk]')).toBeTruthy()
		expect(sheet.dataset.parasolPaperTone).toBe('white')
		expect(screen.queryByTestId('writing-paper-width')).toBeNull()
		expect(sheet.style.getPropertyValue('--parasol-writing-preview-width')).toBe(String(850 / 1200))
		writingSetting.paper.tone = 'sepia'
		writingSetting.text.width = 'full'
		writingSetting.paper.color = '#384a5c'
		flushSync()
		expect(sheet.dataset.parasolPaperTone).toBe('sepia')
		expect(sheet.style.getPropertyValue('--parasol-writing-preview-width')).toBe('1')
		expect(preview.querySelector<HTMLElement>('[data-parasol-paper-desk]')!.style.getPropertyValue('--parasol-paper-desk-color')).toBe('#384a5c')
	})

	it('the menu shows Paper color and background only while Paper is on, and stays open to try them', async () => {
		render(MenuFixture, {})
		const paper = await screen.findByTestId('writing-paper')
		expect(screen.queryByTestId('writing-paper-tone')).toBeNull()
		await fireEvent.click(paper)
		const tone = await screen.findByTestId('writing-paper-tone')
		expect(tone.textContent).toContain('White')
		expect(screen.getByTestId('writing-paper-desk').textContent).toContain('Warm gray')
		await fireEvent.click(tone)
		await fireEvent.click(await screen.findByTestId('writing-paper-tone-sepia'))
		expect(writingSetting.paper.tone).toBe('sepia')
		await waitFor(() => expect(screen.getByTestId('writing-paper-tone').textContent).toContain('Sepia'))
	})

	it('Paper Color and Paper Background line up with the other rows, and their choices have the rows’ color', async () => {
		render(MenuFixture, { paper: true })
		const tone = await screen.findByTestId('writing-paper-tone')
		// No inset: they sit at the same left edge as Paper Mode.
		expect(tone.hasAttribute('data-inset')).toBe(false)
		expect(screen.getByTestId('writing-paper-desk').hasAttribute('data-inset')).toBe(false)
		await fireEvent.click(tone)
		const sepia = await screen.findByTestId('writing-paper-tone-sepia')
		// A radio row is as quiet as the menu's other rows, not body text (it looked pure white).
		expect(sepia.className).toContain('text-muted-foreground')
		expect(sepia.className).not.toMatch(/(^|\s)text-foreground(\s|$)/)
		expect(screen.getByTestId('writing-paper').className).toContain('text-muted-foreground')
	})

	it('the menu’s Paper Background picks a picture or a color, and says which', async () => {
		render(MenuFixture, { paper: true })
		await fireEvent.click(await screen.findByTestId('writing-paper-desk'))
		const pictures = await screen.findAllByTestId('writing-paper-desk-image')
		await fireEvent.click(pictures[0])
		expect(writingSetting.paper.image).not.toBeNull()
		await waitFor(() => expect(screen.getByTestId('writing-paper-desk').textContent).toContain('A Marine'))
		const colours = screen.getAllByTestId('writing-paper-desk-color')
		await fireEvent.click(colours[5])
		expect(writingSetting.paper.image).toBeNull()
		expect(writingSetting.paper.color).toBe('#a8bcd4')
		expect(screen.getByTestId('writing-paper')).toBeInTheDocument()
	})
})

/** Opens a Select from its trigger (Bits UI opens on a pointer press) and picks an option by name. */
async function pick(trigger: HTMLElement, name: string | RegExp) {
	// jsdom has no pointer capture, which Bits UI's trigger asks about.
	const proto = Element.prototype as unknown as Record<string, unknown>
	proto.hasPointerCapture ??= () => false
	proto.releasePointerCapture ??= () => {}
	proto.setPointerCapture ??= () => {}
	trigger.focus()
	await fireEvent.keyDown(trigger, { key: 'Enter' })
	const option = await screen.findByRole('option', { name })
	await fireEvent.pointerUp(option, { button: 0, pointerType: 'mouse' })
	await fireEvent.click(option)
}

describe('text and view settings', () => {
	beforeEach(() => {
		writingSetting.reset()
		vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
		resetPaperMotionSupport()
	})
	afterEach(() => vi.restoreAllMocks())

	it('the settings page sets the text width, size, weight, line spacing and font, and resets them', async () => {
		render(WritingSettings)
		const width = screen.getByTestId('writing-text-width')
		expect(width.textContent).toContain('Default')
		await pick(width, /^860 px/)
		await waitFor(() => expect(writingSetting.text.width).toBe(860))
		await waitFor(() => expect(width.textContent).toContain('860 px'))
		await pick(screen.getByTestId('writing-text-size'), '18 px')
		await waitFor(() => expect(writingSetting.text.size).toBe(18))
		await pick(screen.getByTestId('writing-text-weight'), 'Medium')
		await waitFor(() => expect(writingSetting.text.weight).toBe(500))
		const line = screen.getByTestId('writing-text-line')
		expect(line.textContent).toContain('Default')
		expect(writingSetting.text.lineHeight).toBeNull()
		await pick(line, '1.65')
		await waitFor(() => expect(writingSetting.text.lineHeight).toBe(1.65))
		const font = screen.getByTestId('writing-text-font')
		await fireEvent.click(font)
		const georgia = await screen.findByTestId('editor-font-georgia')
		// Each font is drawn in its own face.
		expect(georgia.style.fontFamily).toContain('Georgia')
		await fireEvent.click(georgia)
		await waitFor(() => expect(writingSetting.text.font).toBe('georgia'))
		await waitFor(() => expect(font.textContent).toContain('Georgia'))
		const reset = screen.getByTestId('writing-text-reset')
		await fireEvent.click(reset)
		expect(writingSetting.text).toEqual(WRITING_DEFAULTS.text)
		await waitFor(() => expect(width.textContent).toContain('Default'))
	})

	it('the font list searches', async () => {
		render(WritingSettings)
		await fireEvent.click(screen.getByTestId('writing-text-font'))
		const search = await screen.findByPlaceholderText('Search fonts')
		await fireEvent.input(search, { target: { value: 'pal' } })
		await waitFor(() => expect(screen.getAllByRole('option').map((o) => o.textContent?.trim())).toEqual(['Palatino']))
	})

	it('View: shows and hides the toolbar and status bar, and indent guides', async () => {
		render(WritingSettings)
		expect(writingSetting.view).toEqual({ toolbar: true, statusBar: true, indentGuides: false })
		await fireEvent.click(screen.getByTestId('writing-view-toolbar'))
		await fireEvent.click(screen.getByTestId('writing-view-status'))
		await fireEvent.click(screen.getByTestId('writing-view-guides'))
		expect(writingSetting.view).toEqual({ toolbar: false, statusBar: false, indentGuides: true })
	})
})

describe('Teleprompter settings', () => {
	beforeEach(() => {
		writingSetting.reset()
		vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
		resetPaperMotionSupport()
	})
	afterEach(() => vi.restoreAllMocks())

	it('Scrolling, Split by, color, spacing, reading line and dim; labels follow the split', async () => {
		render(WritingSettings)
		expect(writingSetting.teleprompter).toMatchObject({ mode: 'auto', split: 'block', color: 'white', spacing: null, dim: true })
		await pick(screen.getByTestId('writing-prompter-mode'), /^Manual/)
		await waitFor(() => expect(writingSetting.teleprompter.mode).toBe('manual'))
		expect(screen.getAllByLabelText('Block spacing').length).toBeGreaterThan(0)
		await pick(screen.getByTestId('writing-prompter-split'), /^Sentence/)
		await waitFor(() => expect(writingSetting.teleprompter.split).toBe('sentence'))
		await waitFor(() => expect(screen.getAllByLabelText('Sentence spacing').length).toBeGreaterThan(0))
		expect(screen.getAllByLabelText('Dim other sentences').length).toBeGreaterThan(0)
		await pick(screen.getByTestId('writing-prompter-color'), 'Light sky')
		await waitFor(() => expect(writingSetting.teleprompter.color).toBe('sky-light'))
		await pick(screen.getByTestId('writing-prompter-spacing'), '60 px')
		await waitFor(() => expect(writingSetting.teleprompter.spacing).toBe(60))
		await pick(screen.getByTestId('writing-prompter-line'), 'Middle')
		await waitFor(() => expect(writingSetting.teleprompter.readingLine).toBe(50))
		await fireEvent.click(screen.getByTestId('writing-prompter-dim'))
		expect(writingSetting.teleprompter.dim).toBe(false)
	})

	it('an older saved set gets the new fields’ defaults', async () => {
		localStorage.setItem(WRITING_SETTING_KEY, JSON.stringify({ teleprompter: { speed: 60, fontSize: 48, width: 900, mirror: true, guide: true } }))
		vi.resetModules()
		const s = (await import('./setting.svelte')).writingSetting
		expect(s.teleprompter).toMatchObject({ speed: 60, mirror: true, mode: 'auto', split: 'block', color: 'white', spacing: null, dim: true })
		localStorage.clear()
		vi.resetModules()
	})
})

describe('migrating Paper’s page width', () => {
	afterEach(() => {
		localStorage.clear()
		vi.resetModules()
	})
	const load = async (saved: unknown) => {
		localStorage.setItem(WRITING_SETTING_KEY, JSON.stringify(saved))
		vi.resetModules()
		return (await import('./setting.svelte')).writingSetting
	}

	it('a sheet someone chose becomes the text width that gives the same sheet', async () => {
		const s = await load({ paper: { width: 1000, tone: 'sepia' } })
		expect(s.text.width).toBe(880)
		expect(s.paper.tone).toBe('sepia')
		expect('width' in s.paper).toBe(false)
	})

	it('the default sheet stays the page’s own width, and a saved text width wins', async () => {
		expect((await load({ paper: { width: 850 } })).text.width).toBeNull()
		expect((await load({ paper: { width: 1000 }, text: { width: 'full' } })).text.width).toBe('full')
	})
})
