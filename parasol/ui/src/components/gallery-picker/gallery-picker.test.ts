// GalleryPicker, TilePicker and ThemePicker: a search field (the combobox) over a listbox of
// preview cards in groups. Typing filters by name and keywords, ← → move in reading order, Enter
// picks and the picker stays open, a locked card calls onlocked, Escape clears the search first.
// (jsdom lays nothing out, so ↑ ↓, which go to the nearest card by position, are the browser
// specs' job.)
// The jest-dom matchers' types (the setup file loads them at run time).
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte'
import Fixture from './Fixture.test.svelte'
import { ThemeMenu, ThemePicker } from '../theme-picker/index'
import { createTheme, themeGroups, themeLabel } from '../../theme.svelte'
import { viewport } from '../../viewport.svelte'

afterEach(cleanup)

const search = () => screen.getByRole<HTMLInputElement>('combobox', { name: 'Search looks' })
/** The cards shown, by key. */
const names = () => screen.getAllByRole('option').map((o) => o.dataset.galleryCard)
/** The key of the card the field names as active. */
const activeOf = (field: HTMLElement) => document.getElementById(field.getAttribute('aria-activedescendant') ?? '')?.dataset.galleryCard
const active = () => activeOf(search())

function open(props: Record<string, unknown> = {}) {
	const onpick = vi.fn()
	const onlocked = vi.fn()
	render(Fixture, { onpick, onlocked, ...props })
	return { onpick, onlocked }
}

describe('GalleryPicker', () => {
	it('is a combobox over a named listbox of cards in labeled groups', () => {
		open()
		expect(search()).toHaveAttribute('aria-controls', screen.getByRole('listbox', { name: 'Look' }).id)
		expect(screen.getByRole('group', { name: 'Plain' })).toBeInTheDocument()
		expect(screen.getByRole('group', { name: 'Bold' })).toBeInTheDocument()
		expect(screen.getAllByRole('option')).toHaveLength(4)
	})

	it('names a card with its note, and a locked card as locked', () => {
		open()
		expect(screen.getByRole('option', { name: 'Neon, By Ada' })).toBeInTheDocument()
		expect(screen.getByRole('option', { name: 'Gold, locked' })).toBeInTheDocument()
	})

	it('opens on the chosen card, marked as current', async () => {
		open({ chosen: 'neon' })
		await waitFor(() => expect(active()).toBe('neon'))
		expect(screen.getByRole('option', { name: 'Neon, By Ada' })).toHaveAttribute('aria-current', 'true')
	})

	it('focuses the search when it opens', async () => {
		open()
		await waitFor(() => expect(document.activeElement).toBe(search()))
	})

	it('typing filters by name or keyword start and makes the first match active', async () => {
		open({ chosen: 'neon' })
		await fireEvent.input(search(), { target: { value: 'gr' } })
		expect(names()).toEqual(['slate'])
		expect(active()).toBe('slate')
		await fireEvent.input(search(), { target: { value: 'zzz' } })
		expect(screen.queryAllByRole('option')).toHaveLength(0)
		expect(screen.getByText('No looks match')).toBeInTheDocument()
	})

	it('→ and ← move in reading order across groups', async () => {
		open()
		const field = search()
		await fireEvent.keyDown(field, { key: 'ArrowRight' })
		await fireEvent.keyDown(field, { key: 'ArrowRight' })
		expect(active()).toBe('neon')
		await fireEvent.keyDown(field, { key: 'ArrowLeft' })
		expect(active()).toBe('slate')
	})

	it('Enter picks the active card and it stays open', async () => {
		const { onpick } = open()
		await fireEvent.keyDown(search(), { key: 'ArrowRight' })
		await fireEvent.keyDown(search(), { key: 'Enter' })
		expect(onpick).toHaveBeenCalledWith('slate')
		expect(screen.getByRole('listbox')).toBeInTheDocument()
	})

	it('a click picks a card; a locked card calls onlocked instead', async () => {
		const { onpick, onlocked } = open()
		await fireEvent.click(screen.getByRole('option', { name: 'Paper' }))
		expect(onpick).toHaveBeenCalledWith('paper')
		await fireEvent.click(screen.getByRole('option', { name: 'Gold, locked' }))
		expect(onlocked).toHaveBeenCalledWith('gold')
		expect(onpick).toHaveBeenCalledTimes(1)
	})

	it('Escape clears the search first, then goes back to the host', async () => {
		const onback = vi.fn()
		open({ onback })
		await fireEvent.input(search(), { target: { value: 'neo' } })
		await fireEvent.keyDown(search(), { key: 'Escape' })
		expect(search().value).toBe('')
		expect(onback).not.toHaveBeenCalled()
		await fireEvent.keyDown(search(), { key: 'Escape' })
		expect(onback).toHaveBeenCalledOnce()
	})

	it('the clear button empties the search', async () => {
		open()
		await fireEvent.input(search(), { target: { value: 'neo' } })
		await fireEvent.click(screen.getByRole('button', { name: 'Clear the search' }))
		expect(search().value).toBe('')
		expect(screen.getAllByRole('option')).toHaveLength(4)
	})
})

describe('TilePicker', () => {
	it('its trigger names what is picked and the current card', () => {
		render(Fixture, { tile: true, chosen: 'slate' })
		const trigger = screen.getByRole('button', { name: 'Record look: Slate' })
		expect(trigger).toHaveTextContent('Slate')
		expect(trigger.querySelector('[data-preview="slate"]')).not.toBeNull()
	})

	it('with thumbIcon, its trigger draws the icon beside the name and no picture box', () => {
		render(Fixture, { tile: true, chosen: 'slate', thumbIcon: () => 'lucide:table' })
		const trigger = screen.getByRole('button', { name: 'Record look: Slate' })
		expect(trigger.querySelector('.parasol-tile-thumb')).toBeNull()
		expect(trigger.querySelector('[data-preview]')).toBeNull()
		expect(trigger).toHaveAttribute('data-icon-thumb')
	})

	it('says "none" with nothing picked', () => {
		render(Fixture, { tile: true })
		expect(screen.getByRole('button', { name: 'Record look: none' })).toHaveTextContent('Choose a look')
	})

	it('opens a gallery of the cards on the current one; a pick stays open', async () => {
		const onpick = vi.fn()
		render(Fixture, { tile: true, chosen: 'neon', open: true, onpick })
		const field = await screen.findByRole('combobox', { name: 'Search looks' })
		await waitFor(() => expect(activeOf(field)).toBe('neon'))
		await fireEvent.keyDown(field, { key: 'Enter' })
		expect(onpick).toHaveBeenCalledWith('neon')
		expect(screen.getByTestId('open')).toHaveTextContent('true')
	})

	it('closes on a pick with closeOnPick', async () => {
		const onpick = vi.fn()
		render(Fixture, { tile: true, open: true, closeOnPick: true, onpick })
		await fireEvent.click(await screen.findByRole('option', { name: 'Paper' }))
		expect(onpick).toHaveBeenCalledWith('paper')
		await waitFor(() => expect(screen.getByTestId('open')).toHaveTextContent('false'))
	})
})

describe('ThemePicker', () => {
	beforeEach(() => localStorage.clear())

	it('lists System first, then every theme in its group, the chosen one current', () => {
		const theme = createTheme({ key: 'test:theme-picker', fallback: 'dark' })
		render(ThemePicker, { theme, autofocus: false })
		expect(screen.getByRole('listbox', { name: 'Theme' })).toBeInTheDocument()
		const options = screen.getAllByRole('option')
		expect(options[0]).toHaveTextContent('System')
		expect(screen.getByRole('group', { name: 'Standard' })).toBeInTheDocument()
		expect(screen.getByRole('option', { name: 'Dark' })).toHaveAttribute('aria-current', 'true')
	})

	it('draws no info mark on a credited theme, and names it by its name alone', () => {
		const theme = createTheme({ key: 'test:theme-picker', fallback: 'dark' })
		const { container } = render(ThemePicker, { theme, autofocus: false })
		expect(container.querySelector('.parasol-gallery-note')).toBeNull()
		// Yin and Catppuccin carry credits (themeInfo's `credit`); the card names only the theme.
		expect(screen.getByRole('option', { name: 'Yin' })).toBeInTheDocument()
		expect(screen.getByRole('option', { name: 'Catppuccin Mocha' })).toBeInTheDocument()
	})

	it('a pick applies the theme at once', async () => {
		const theme = createTheme({ key: 'test:theme-picker', fallback: 'light' })
		render(ThemePicker, { theme, autofocus: false })
		await fireEvent.click(screen.getByRole('option', { name: /^Sepia/ }))
		expect(theme.choice).toBe('sepia')
		expect(document.documentElement.classList.contains('parasol-sepia')).toBe(true)
		theme.set('light')
	})

	it('a pick calls onpick after the theme is set', async () => {
		const theme = createTheme({ key: 'test:theme-picker', fallback: 'light' })
		const onpick = vi.fn(() => expect(theme.choice).toBe('sepia'))
		render(ThemePicker, { theme, autofocus: false, onpick })
		await fireEvent.click(screen.getByRole('option', { name: /^Sepia/ }))
		expect(onpick).toHaveBeenCalledWith('sepia')
		theme.set('light')
	})

	describe('on a phone', () => {
		beforeEach(() => void (viewport.phone = true))
		afterEach(() => void (viewport.phone = false))
		const cards = () => screen.getAllByRole('option')

		it('opens with the cards that fit the screen, and the rest once it has opened', async () => {
			render(ThemePicker, { theme: createTheme({ key: 'test:theme-picker', fallback: 'light' }), autofocus: false })
			const first = cards().length
			expect(first).toBeLessThanOrEqual(20)
			await waitFor(() => expect(cards().length).toBeGreaterThan(first), { timeout: 2000 })
			const all = cards().length
			cleanup()
			viewport.phone = false
			render(ThemePicker, { theme: createTheme({ key: 'test:theme-picker', fallback: 'light' }), autofocus: false })
			expect(cards()).toHaveLength(all)
		})

		it('has the chosen card from the start, however far down, and a search looks in all of them', async () => {
			const last = themeGroups.flatMap((g) => g.themes).at(-1)!
			const theme = createTheme({ key: 'test:theme-picker', fallback: 'light' })
			theme.set(last)
			render(ThemePicker, { theme, autofocus: false })
			expect(cards().map((o) => o.dataset.galleryCard)).toContain(last)
			theme.set('light')
			cleanup()
			render(ThemePicker, { theme, autofocus: false })
			await fireEvent.input(screen.getByRole('combobox', { name: 'Search themes' }), { target: { value: themeLabel(last) } })
			expect(cards().map((o) => o.dataset.galleryCard)).toContain(last)
		})
	})

	it('ThemeMenu closes after a pick, as a pick-one menu does', async () => {
		const theme = createTheme({ key: 'test:theme-picker', fallback: 'light' })
		render(ThemeMenu, { theme, open: true })
		await fireEvent.click(await screen.findByRole('option', { name: /^Sepia/ }))
		expect(theme.choice).toBe('sepia')
		await waitFor(() => expect(screen.queryByTestId('theme-menu')).toBeNull())
		theme.set('light')
	})

	it('finds System by its keywords', async () => {
		const theme = createTheme({ key: 'test:theme-picker' })
		render(ThemePicker, { theme, autofocus: false })
		await fireEvent.input(screen.getByRole('combobox', { name: 'Search themes' }), { target: { value: 'auto' } })
		expect(screen.getAllByRole('option').map((o) => o.dataset.galleryCard)).toEqual(['system'])
	})

	it("a card drops its group's words (\"Light\" under High contrast) but keeps the full name for search and screen readers", async () => {
		const theme = createTheme({ key: 'test:theme-picker', fallback: 'light' })
		render(ThemePicker, { theme, autofocus: false })
		const card = screen.getByRole('option', { name: 'High Contrast Light' })
		expect(card.querySelector('.parasol-gallery-name')).toHaveTextContent(/^Light$/)
		await fireEvent.input(screen.getByRole('combobox', { name: 'Search themes' }), { target: { value: 'contrast' } })
		expect(screen.getAllByRole('option').map((o) => o.dataset.galleryCard)).toEqual(expect.arrayContaining([card.dataset.galleryCard]))
	})
})
