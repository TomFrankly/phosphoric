/**
 * DesktopShell's narrow stack (the narrow-shell gallery's E): the sidebar is home, a row pushes the
 * page with Back, a tab bar and a search field sit on home, a full-window app's pushes are history
 * entries, and a wide shell is unchanged.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { tick } from 'svelte'
import Fixture from './StackFixture.test.svelte'

/** A ResizeObserver that says the shell is this wide. */
function shellWidth(width: number) {
	vi.stubGlobal(
		'ResizeObserver',
		class {
			constructor(private cb: ResizeObserverCallback) {}
			observe(el: Element) {
				this.cb([{ target: el, contentRect: { width, height: 700 } } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver)
			}
			unobserve() {}
			disconnect() {}
		},
	)
	vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} })
}

afterEach(() => {
	vi.unstubAllGlobals()
	vi.restoreAllMocks()
	cleanup()
	document.body.innerHTML = ''
})

const shell = () => document.querySelector<HTMLElement>('[data-parasol-desktop-shell]')!
const main = () => document.querySelector<HTMLElement>('.parasol-desktop-main')!
const nav = () => document.querySelector<HTMLElement>('nav.parasol-sidebar')!
/** Inert, as an attribute or (Svelte sets it so, and jsdom has no such property) a property. */
const inert = (el: Element) => el.hasAttribute('inert') || (el as { inert?: boolean }).inert === true
const frame = () => new Promise((r) => requestAnimationFrame(r))
/** Drawn, and two frames on: the screens slide in a frame of their own (`data-stack` follows then). */
const settle = async () => {
	await tick()
	await tick()
	await frame()
	await frame()
}

describe('DesktopShell stack', () => {
	it('narrow: home is the sidebar, the page is out of reach', async () => {
		shellWidth(390)
		render(Fixture)
		await settle()
		expect(shell().dataset.stack).toBe('home')
		expect(inert(main())).toBe(true)
		expect(inert(nav())).toBe(false)
		expect(screen.getByTestId('state').textContent).toBe('home narrow')
		// Home has no collapse button and no resize edge; it has the tab bar and the search field.
		expect(screen.queryByRole('button', { name: /sidebar/i })).toBeNull()
		expect(screen.queryByRole('separator')).toBeNull()
		expect(screen.getByRole('navigation', { name: 'Tabs' })).toBeTruthy()
		expect(screen.getByTestId('stack-search').textContent).toContain('Search')
	})

	it('getSidebarMode: a sidebar collapsed to a rail draws open as a phone’s home, and as a rail when wide', async () => {
		shellWidth(390)
		render(Fixture, { mode: 'rail' })
		await settle()
		expect(screen.getByTestId('mode-probe').textContent).toBe('open')
		cleanup()
		shellWidth(1200)
		render(Fixture, { mode: 'rail' })
		await settle()
		expect(screen.getByTestId('mode-probe').textContent).toBe('rail')
	})

	it('a row pushes its page, with Back that goes home', async () => {
		shellWidth(390)
		render(Fixture)
		await settle()
		await fireEvent.click(screen.getByRole('button', { name: 'Files' }))
		await settle()
		expect(shell().dataset.stack).toBe('page')
		expect(inert(nav())).toBe(true)
		expect(inert(main())).toBe(false)
		expect(inert(document.querySelector('.parasol-stack-tabs')!)).toBe(true)
		expect(screen.getByRole('heading').textContent).toBe('files')
		await fireEvent.click(screen.getByRole('button', { name: 'Back' }))
		await settle()
		expect(shell().dataset.stack).toBe('home')
		expect(screen.getByTestId('state').textContent).toBe('home narrow')
		// Focus was on the page, now hidden: it goes to the page's own row, not the first one.
		await settle()
		expect(document.activeElement?.textContent).toContain('Files')
	})

	it('a row that acts in place (push={false}) and home’s search field leave home in front', async () => {
		shellWidth(390)
		const searched: string[] = []
		render(Fixture, { searched })
		await settle()
		await fireEvent.click(screen.getByRole('button', { name: 'Find' }))
		await fireEvent.click(screen.getByTestId('stack-search'))
		await settle()
		expect(searched).toEqual(['row', 'home'])
		expect(shell().dataset.stack).toBe('home')
	})

	it('a page picked in a Settings dialog over home leaves home in front', async () => {
		shellWidth(390)
		render(Fixture, { settings: true })
		await settle()
		await fireEvent.click(document.querySelector('[data-settings-page-row="appearance"]')!)
		await settle()
		expect(document.body.textContent).toContain('Appearance settings')
		expect(screen.getByTestId('state').textContent).toBe('home narrow')
		expect(shell().dataset.stack).toBe('home')
	})

	it('an app shows a page by setting pushed (the tab bar’s New)', async () => {
		shellWidth(390)
		render(Fixture)
		await settle()
		await fireEvent.click(screen.getByRole('button', { name: 'New' }))
		await settle()
		expect(shell().dataset.stack).toBe('page')
		// A part inside reads the stack through shellStack, and can go home.
		expect(screen.getByTestId('probe').textContent).toBe('narrow page')
		await fireEvent.click(screen.getByTestId('probe-back'))
		await settle()
		expect(shell().dataset.stack).toBe('home')
		expect(screen.getByTestId('probe').textContent).toBe('narrow home')
	})

	it('a push slides two frames after pushed, going home at once, and inert follows at once both ways', async () => {
		shellWidth(390)
		render(Fixture)
		await settle()
		await fireEvent.click(screen.getByRole('button', { name: 'New' }))
		await tick()
		// The page is in reach already; the slide waits for the frame after the page is drawn.
		expect(inert(main())).toBe(false)
		expect(shell().dataset.stack).toBe('home')
		await frame()
		await frame()
		expect(shell().dataset.stack).toBe('page')
		// Home is drawn already: it starts back in with the tap.
		await fireEvent.click(screen.getByRole('button', { name: 'Back' }))
		expect(shell().dataset.stack).toBe('home')
		expect(inert(main())).toBe(true)
		expect(inert(nav())).toBe(false)
	})

	it('wide: no stack, no tab bar, no search field, no Back', async () => {
		shellWidth(900)
		render(Fixture)
		await settle()
		expect(shell().hasAttribute('data-stack')).toBe(false)
		expect(inert(main())).toBe(false)
		expect(screen.queryByRole('navigation', { name: 'Tabs' })).toBeNull()
		expect(screen.queryByTestId('stack-search')).toBeNull()
		expect(screen.queryByRole('button', { name: 'Back' })).toBeNull()
		expect(screen.getByRole('button', { name: 'Collapse sidebar' })).toBeTruthy()
		expect(screen.getByTestId('state').textContent).toBe('home wide')
		expect(screen.getByTestId('probe').textContent).toBe('wide home')
	})

	it('embedded: Back never touches the page’s history', async () => {
		shellWidth(390)
		const push = vi.spyOn(window.history, 'pushState')
		render(Fixture)
		await settle()
		await fireEvent.click(screen.getByRole('button', { name: 'Mail' }))
		await settle()
		expect(push).not.toHaveBeenCalled()
	})

	it('a full-window app: a push is a history entry, and the browser’s Back goes home', async () => {
		shellWidth(390)
		const push = vi.spyOn(window.history, 'pushState')
		render(Fixture, { embedded: false, fill: 'window' })
		await settle()
		await fireEvent.click(screen.getByRole('button', { name: 'Mail' }))
		await settle()
		expect(push).toHaveBeenCalledTimes(1)
		expect(shell().dataset.stack).toBe('page')
		// The browser's Back: the entry before ours.
		window.history.replaceState({}, '')
		window.dispatchEvent(new PopStateEvent('popstate', { state: {} }))
		await settle()
		expect(shell().dataset.stack).toBe('home')
	})
})

describe('DesktopShell density', () => {
	it('puts Large density on the shell with density="large", and none by default', async () => {
		shellWidth(390)
		const { unmount } = render(Fixture)
		expect(shell().hasAttribute('data-parasol-density')).toBe(false)
		unmount()
		render(Fixture, { density: 'large' })
		expect(shell().getAttribute('data-parasol-density')).toBe('large')
		// The kit's parts read it from the nearest element that has it.
		expect(main().closest("[data-parasol-density='large']")).toBe(shell())
	})
})
