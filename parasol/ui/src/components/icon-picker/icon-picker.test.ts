// IconPicker: a rail of sources (icons only, named), a search field (the combobox) over a grid of
// tiles (the listbox). Focus stays in the search: arrows move across the grid, Enter picks; a pick goes to Recent,
// which then joins the rail. Colour shows for sources that take one, Remove with onremove, and one
// source without Upload or Link has no rail. (jsdom lays nothing out, so the grid is one column.)
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte'
import IconPicker from './icon-picker.svelte'
import Icon from './icon.svelte'
import { clearRecentIcons, iconSources, recentIconList, recentIcons, searchNames, setIconSources, type IconSource } from '../../icon-value'

afterEach(cleanup)
beforeEach(() => {
	clearRecentIcons()
	localStorage.removeItem('parasol:icon-picker:source')
})

const NAMES = ['house', 'heart', 'star', 'rocket']
const shapes: IconSource = {
	id: 'shapes',
	name: 'Shapes',
	icon: 'lucide:box',
	color: true,
	local: true,
	search: (q) => ({ groups: [{ id: 'all', items: searchNames(NAMES.map((name) => ({ name })), q).map(({ name }) => ({ value: { type: 'icon', name: `lucide:${name}` }, label: name[0].toUpperCase() + name.slice(1) })) }] }),
}
const faces: IconSource = {
	id: 'faces',
	name: 'Faces',
	icon: 'lucide:smile',
	local: true,
	load: vi.fn(async () => {}),
	search: () => ({ groups: [{ id: 'f', label: 'Smileys', items: [{ value: { type: 'emoji', emoji: '😀', label: 'Grinning face' }, label: 'Grinning face' }] }] }),
}

const field = () => screen.getByRole<HTMLInputElement>('combobox')
const tiles = () => screen.queryAllByRole('option').map((o) => o.getAttribute('aria-label'))
const activeTile = () => document.getElementById(field().getAttribute('aria-activedescendant') ?? '')?.getAttribute('aria-label')

function open(props: Record<string, unknown> = {}) {
	const onpick = vi.fn()
	render(IconPicker, { sources: [recentIcons, shapes, faces], onpick, autofocus: false, ...props })
	return onpick
}

/** Pastes text where `el` is, as ⌘V would. */
const pasteText = (el: Element, text: string) =>
	fireEvent.paste(el, { clipboardData: { types: ['text/plain'], files: [], getData: (t: string) => (t === 'text/plain' ? text : '') } })

describe('IconPicker', () => {
	it('has a rail of named sources, then Upload; Recent only once something was picked', async () => {
		open()
		const tabs = screen.getAllByRole('tab').map((t) => t.getAttribute('aria-label'))
		expect(tabs).toEqual(['Shapes', 'Faces', 'Upload'])
		expect(screen.getByRole('tablist', { name: 'Where the icon comes from' })).toBeInTheDocument()
		await waitFor(() => expect(tiles()).toEqual(['House', 'Heart', 'Star', 'Rocket']))
	})

	it('searches as you type; Enter in the search picks the first result, in the chosen color', async () => {
		const onpick = open()
		await waitFor(() => expect(tiles()).toHaveLength(4))
		await fireEvent.input(field(), { target: { value: 'h' } })
		await waitFor(() => expect(tiles()).toEqual(['House', 'Heart']))
		expect(activeTile()).toBe('House')
		await fireEvent.keyDown(field(), { key: 'Enter' })
		expect(onpick).toHaveBeenCalledWith({ type: 'icon', name: 'lucide:house' })
		expect(recentIconList()).toEqual([{ type: 'icon', name: 'lucide:house' }])
		await waitFor(() => expect(screen.getAllByRole('tab')[0]).toHaveAttribute('aria-label', 'Recent'))
	})

	it('keeps focus in the search: plain arrows move across the grid, ⌥ or ⌘ arrows stay in the text', async () => {
		const onpick = open({ autofocus: true })
		await waitFor(() => expect(tiles()).toHaveLength(4))
		await waitFor(() => expect(field()).toHaveFocus())
		expect(await fireEvent.keyDown(field(), { key: 'ArrowRight' })).toBe(false)
		await fireEvent.keyDown(field(), { key: 'ArrowRight' })
		expect(activeTile()).toBe('Star')
		expect(await fireEvent.keyDown(field(), { key: 'ArrowLeft', altKey: true })).toBe(true)
		expect(await fireEvent.keyDown(field(), { key: 'ArrowLeft', metaKey: true })).toBe(true)
		expect(activeTile()).toBe('Star')
		await fireEvent.keyDown(field(), { key: 'ArrowLeft' })
		await fireEvent.keyDown(field(), { key: 'Enter' })
		expect(onpick).toHaveBeenCalledWith({ type: 'icon', name: 'lucide:heart' })
		expect(field()).toHaveFocus()
	})

	it('⌘] and ⌘[ go to the next and previous source, wrapping, and the search keeps focus', async () => {
		open({ autofocus: true })
		await waitFor(() => expect(tiles()).toHaveLength(4))
		const selected = () => screen.getAllByRole('tab').find((t) => t.getAttribute('aria-selected') === 'true')?.getAttribute('aria-label')
		expect(selected()).toBe('Shapes')
		const mac = /Mac|iPhone|iPad/.test(navigator.platform)
		const mod = (key: string) => ({ key, code: key === ']' ? 'BracketRight' : 'BracketLeft', metaKey: mac, ctrlKey: !mac })
		expect(await fireEvent.keyDown(field(), mod(']'))).toBe(false)
		await waitFor(() => expect(selected()).toBe('Faces'))
		await waitFor(() => expect(field()).toHaveFocus())
		await fireEvent.keyDown(field(), mod(']'))
		await waitFor(() => expect(selected()).toBe('Upload'))
		await fireEvent.keyDown(screen.getAllByRole('tab')[0], mod(']'))
		await waitFor(() => expect(selected()).toBe('Shapes'))
		await fireEvent.keyDown(field(), mod('['))
		await waitFor(() => expect(selected()).toBe('Upload'))
	})

	it('marks the icon in use and starts there; Escape clears the search first', async () => {
		open({ value: { type: 'icon', name: 'lucide:star', color: 'red' } })
		await waitFor(() => expect(activeTile()).toBe('Star'))
		expect(screen.getByRole('option', { name: 'Star' })).toHaveAttribute('aria-current', 'true')
		await fireEvent.input(field(), { target: { value: 'ho' } })
		const esc = await fireEvent.keyDown(field(), { key: 'Escape' })
		expect(esc).toBe(false)
		expect(field().value).toBe('')
	})

	it('offers Color for a source that takes one, Remove with onremove', async () => {
		const onremove = vi.fn()
		open({ value: { type: 'icon', name: 'lucide:star' }, onremove })
		expect(screen.getByRole('button', { name: 'Color' })).toBeInTheDocument()
		await fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
		expect(onremove).toHaveBeenCalled()
		await fireEvent.click(screen.getByRole('tab', { name: 'Faces' }))
		await waitFor(() => expect(tiles()).toEqual(['Grinning face']))
		expect(faces.load).toHaveBeenCalled()
		expect(screen.queryByRole('button', { name: 'Color' })).toBeNull()
	})

	it('opens on the source used last', async () => {
		localStorage.setItem('parasol:icon-picker:source', JSON.stringify('faces'))
		open()
		await waitFor(() => expect(screen.getByRole('tab', { name: 'Faces' })).toHaveAttribute('data-state', 'active'))
	})

	it('opens on the current icon’s source, not the one used last', async () => {
		localStorage.setItem('parasol:icon-picker:source', JSON.stringify('shapes'))
		const ownShapes = { ...shapes, owns: (key: string) => key.startsWith('icon:lucide:') }
		const ownFaces = { ...faces, owns: (key: string) => key.startsWith('emoji:') }
		open({ sources: [recentIcons, ownShapes, ownFaces], value: { type: 'emoji', emoji: '😀' } })
		await waitFor(() => expect(screen.getByRole('tab', { name: 'Faces' })).toHaveAttribute('data-state', 'active'))
		// Opening there isn't a choice: the source used last stays the one remembered.
		expect(JSON.parse(localStorage.getItem('parasol:icon-picker:source')!)).toBe('shapes')
		cleanup()
		// A picture of your own (no source has it): Upload, where it shows as the current icon.
		open({ sources: [recentIcons, ownShapes, ownFaces], value: { type: 'picture', src: 'https://example.com/a.png' } })
		await waitFor(() => expect(screen.getByRole('tab', { name: 'Upload' })).toHaveAttribute('data-state', 'active'))
		cleanup()
		// No icon: the source used last.
		open({ sources: [recentIcons, ownShapes, ownFaces] })
		await waitFor(() => expect(screen.getByRole('tab', { name: 'Shapes' })).toHaveAttribute('data-state', 'active'))
	})

	it('one source without Upload or Link has no rail', async () => {
		open({ sources: [shapes], upload: false, link: false })
		expect(screen.queryByRole('tablist')).toBeNull()
		await waitFor(() => expect(tiles()).toHaveLength(4))
	})

	it('Upload takes a pasted https image URL and refuses anything else', async () => {
		const onpick = open({ source: 'upload' })
		const drop = screen.getByTestId('icon-picker-drop')
		await pasteText(drop, 'http://example.com/a.png')
		await waitFor(() => expect(screen.getByTestId('icon-picker-upload-error')).toHaveTextContent('https://'))
		await pasteText(drop, 'https://example.com/a.png')
		expect(onpick).toHaveBeenCalledWith({ type: 'picture', src: 'https://example.com/a.png' })
	})

	it('Upload offers Remove only for an image of yours in use', async () => {
		const onremove = vi.fn()
		open({ source: 'upload', onremove, value: { type: 'icon', name: 'lucide:star' } })
		expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull()
		cleanup()
		open({ source: 'upload', onremove, value: { type: 'picture', src: 'https://example.com/a.png', title: 'Mine' } })
		expect(screen.getByTestId('icon-picker-current')).toHaveTextContent('Mine')
		await fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
		expect(onremove).toHaveBeenCalled()
	})

	it('says why a source didn’t load, with Try again', async () => {
		const broken: IconSource = { id: 'broken', name: 'Broken', icon: 'lucide:x', load: async () => Promise.reject(new Error('Couldn’t reach the icon library.')), search: () => ({ groups: [] }) }
		open({ sources: [broken], upload: false, link: false })
		await waitFor(() => expect(screen.getAllByRole('alert').some((a) => a.textContent?.includes('Couldn’t reach'))).toBe(true))
		expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
	})
})

describe('Icon', () => {
	it('draws a picture from a pixel-art source without smoothing, any other smoothed', () => {
		const before = iconSources()
		const sprites: IconSource = { id: 'sprites', name: 'Sprites', icon: 'lucide:gamepad-2', pixelArt: true, owns: (key) => key.startsWith('picture:/sprites/'), search: () => ({ groups: [] }) }
		setIconSources([...before, sprites])
		render(Icon, { value: { type: 'picture', src: '/sprites/25.png' } })
		expect(document.querySelector('img')).toHaveClass('pixelated')
		cleanup()
		render(Icon, { value: { type: 'picture', src: '/artwork/25.png' } })
		expect(document.querySelector('img')).not.toHaveClass('pixelated')
		setIconSources(before)
	})

	it('draws an emoji, a picture or an icon in its color, and nothing for no icon', () => {
		const { container, unmount } = render(Icon, { value: '🚀', label: 'Rocket' })
		expect(screen.getByRole('img', { name: 'Rocket' })).toHaveTextContent('🚀')
		unmount()
		render(Icon, { value: { type: 'icon', name: 'lucide:house', color: 'blue' } })
		const icon = document.querySelector('[data-icon-type="icon"]') as HTMLElement
		expect(icon.style.color).toBe('var(--parasol-hue-blue-text)')
		expect(icon).toHaveAttribute('aria-hidden', 'true')
		cleanup()
		render(Icon, { value: 'https://example.com/a.png' })
		expect(document.querySelector('img')).toHaveAttribute('src', 'https://example.com/a.png')
		cleanup()
		const none = render(Icon, { value: 'nope' })
		expect(none.container.innerHTML.replace(/<!---->/g, '')).toBe('')
		void container
	})
})

describe('IconPicker backgrounds', () => {
	const emoji: IconSource = { ...faces, id: 'emoji', name: 'Emoji' }
	const background = () => document.querySelector<HTMLElement>('[data-testid=icon-picker-background]')

	it('offers Background on the Emoji source only, and only with `backgrounds`', async () => {
		open({ sources: [shapes, emoji] })
		await fireEvent.click(screen.getByRole('tab', { name: 'Emoji' }))
		expect(background()).toBeNull()
		cleanup()
		open({ sources: [shapes, emoji], backgrounds: true })
		await fireEvent.click(screen.getByRole('tab', { name: 'Shapes' }))
		await waitFor(() => expect(tiles()).toHaveLength(4))
		expect(background()).toBeNull()
		await fireEvent.click(screen.getByRole('tab', { name: 'Emoji' }))
		await waitFor(() => expect(background()).not.toBeNull())
	})

	it('a hue goes on the emoji in use and on the next one picked; None takes it off', async () => {
		const onpick = open({ sources: [emoji], backgrounds: true, value: { type: 'emoji', emoji: '😀' } })
		await waitFor(() => expect(background()).not.toBeNull())
		await fireEvent.click(background()!)
		await fireEvent.click(await screen.findByRole('radio', { name: /blue/i }))
		expect(onpick).toHaveBeenLastCalledWith({ type: 'emoji', emoji: '😀', background: 'blue' })
		await waitFor(() => expect(tiles()).toEqual(['Grinning face']))
		await fireEvent.keyDown(field(), { key: 'Enter' })
		expect(onpick).toHaveBeenLastCalledWith({ type: 'emoji', emoji: '😀', label: 'Grinning face', background: 'blue' })
		await fireEvent.click(background()!)
		await fireEvent.click(await screen.findByTestId('icon-picker-background-none'))
		expect(onpick).toHaveBeenLastCalledWith({ type: 'emoji', emoji: '😀' })
	})
})
