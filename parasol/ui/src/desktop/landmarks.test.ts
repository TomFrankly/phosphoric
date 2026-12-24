// Landmarks in the desktop shell: the main area is the main landmark unless the app
// brings its own <main>, a "Skip to content" link is the first Tab stop and moves focus there, and
// the popup layer is a region only while something is open in it.
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/svelte'
import { createRawSnippet, flushSync, tick } from 'svelte'
import DesktopShell from './DesktopShell.svelte'
import RememberFixture from './ShellRememberFixture.test.svelte'

const html = (h: string) => createRawSnippet(() => ({ render: () => h }))
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)))

afterEach(() => cleanup())

const area = () => document.querySelector<HTMLElement>('.parasol-desktop-main')!
const skipLink = () => document.querySelector<HTMLAnchorElement>('a.parasol-skip-link')
const layer = () => document.querySelector<HTMLElement>('.parasol-desktop-layer')!

describe('DesktopShell landmarks', () => {
	it('makes the main area the main landmark, with the skip link first and pointing at it', () => {
		render(DesktopShell, { sidebar: html('<nav aria-label="Sidebar"><button>Inbox</button></nav>'), children: html('<p>page</p>') })
		flushSync()
		expect(area().getAttribute('role')).toBe('main')
		const link = skipLink()!
		expect(link.textContent).toBe('Skip to content')
		expect(link.getAttribute('href')).toBe(`#${area().id}`)
		// The first thing in the shell, so the first Tab stop: before the sidebar's rows.
		expect(document.querySelector('.parasol-desktop-shell')!.firstElementChild).toBe(link)
	})

	it('moves focus to the main area without changing the address, and leaves no tab stop behind', () => {
		render(DesktopShell, { children: html('<button>first</button>') })
		flushSync()
		const before = location.hash
		const link = skipLink()!
		link.focus()
		link.click()
		expect(document.activeElement).toBe(area())
		expect(location.hash).toBe(before)
		// Focused only to move the Tab order: no ring of its own while there.
		expect(area().hasAttribute('data-focus-park')).toBe(true)
		area().blur()
		expect(area().hasAttribute('tabindex')).toBe(false)
		expect(area().hasAttribute('data-focus-park')).toBe(false)
	})

	it('leaves the landmark to an app that brings its own <main>, and skips to that', async () => {
		render(DesktopShell, { children: html('<main id="app-main"><button>first</button></main>') })
		flushSync()
		await frame()
		await tick()
		expect(area().hasAttribute('role')).toBe(false)
		skipLink()!.click()
		expect(document.activeElement?.id).toBe('app-main')
	})

	it('draws no skip link when asked not to, or inside another shell', () => {
		render(DesktopShell, { skipLink: false, children: html('<p>page</p>') })
		expect(skipLink()).toBeNull()
		expect(area().getAttribute('role')).toBe('main')
	})

	it('makes the popup layer a region only while something is in it', async () => {
		render(DesktopShell, { children: html('<p>page</p>') })
		flushSync()
		expect(layer().hasAttribute('role')).toBe(false)
		expect(layer().hasAttribute('aria-label')).toBe(false)
		const menu = document.createElement('div')
		menu.setAttribute('role', 'menu')
		// A closed card dialog's empty box stays in the layer: that alone is not something open.
		const box = document.createElement('div')
		box.append(document.createElement('div'))
		layer().append(box)
		await frame()
		flushSync()
		expect(layer().hasAttribute('role')).toBe(false)
		layer().append(menu)
		await frame()
		flushSync()
		expect(layer().getAttribute('role')).toBe('region')
		expect(layer().getAttribute('aria-label')).toBe('Popups')
		menu.remove()
		await frame()
		flushSync()
		expect(layer().hasAttribute('role')).toBe(false)
	})

	it('adds no main landmark and no skip link when embedded, even with nothing of its own inside', () => {
		render(DesktopShell, { embedded: true, children: html('<p>page</p>') })
		flushSync()
		expect(area().hasAttribute('role')).toBe(false)
		expect(skipLink()).toBeNull()
	})
})

describe('DesktopShell remember', () => {
	const sidebarWidth = () => document.querySelector<HTMLElement>('.parasol-sidebar')?.style.getPropertyValue('--parasol-sidebar-w')
	const stored = () => Object.keys(localStorage).filter((k) => k.includes('fixture')).sort()
	const all = ['parasol-master-detail:fixture:width', 'parasol-sidebar:fixture:collapsed', 'parasol-sidebar:fixture:width', 'parasol:dock:fixture']
	const layout = () => document.querySelector('[data-testid="layout"]')?.textContent
	afterEach(() => localStorage.clear())

	it('lets a Sidebar and a DockPane keep their layout by id', () => {
		localStorage.setItem('parasol-sidebar:fixture:width', '300')
		render(RememberFixture)
		flushSync()
		expect(sidebarWidth()).toBe('300px')
		expect(stored()).toEqual(all)
	})
	it('opens the list at its width and the sidebar collapsed, as they were left', async () => {
		localStorage.setItem('parasol-sidebar:fixture:collapsed', 'true')
		localStorage.setItem('parasol-master-detail:fixture:width', '410')
		render(RememberFixture)
		flushSync()
		expect(layout()).toBe('hidden 410')
		cleanup()
		// An app that keeps the width itself passes it, and its value counts.
		render(RememberFixture, { listWidth: 350 })
		flushSync()
		expect(layout()).toBe('hidden 350')
		cleanup()
		localStorage.clear()
		render(RememberFixture)
		flushSync()
		expect(layout()).toBe('open 320')
		await fireEvent.click(document.querySelector('.parasol-sidebar-toggle')!)
		flushSync()
		expect(localStorage.getItem('parasol-sidebar:fixture:collapsed')).toBe('true')
	})
	it('keeps nothing when embedded', () => {
		localStorage.setItem('parasol-sidebar:fixture:width', '300')
		render(RememberFixture, { embedded: true })
		flushSync()
		expect(stored()).toEqual(['parasol-sidebar:fixture:width'])
		// Nor reads what a full-window copy of the app saved.
		expect(sidebarWidth()).toBe('240px')
	})
	it('keeps it when embedded and asked to remember', () => {
		render(RememberFixture, { embedded: true, remember: true })
		flushSync()
		expect(stored()).toEqual(all)
	})
})
