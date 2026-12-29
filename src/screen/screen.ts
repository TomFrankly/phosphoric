/** The document inside the glass: the editor, and the painter that turns it into the tube's picture. */
import './screen.css'
import { mount } from 'svelte'
import { Painter } from './painter'
import { LocalPages, type PageStore } from './pages'
import Screen from './Screen.svelte'

/** Starts the editor on a store's pages. */
export function open(store: PageStore = new LocalPages()): void {
	const monitor = window.parent.phosphoric!
	// The page stays where it's scrolled to, wherever the caret is.
	const painter = new Painter(() => {
		window.focus()
		document.querySelector<HTMLElement>('[data-overlay] :is(input, [data-at]), .ProseMirror, .cm-content')?.focus({ preventScroll: true })
	})
	void Promise.all(['24px VT323', '24px "IBM 3270"'].map((font) => document.fonts.load(font))).finally(() => {
		mount(Screen, { target: document.body, props: { monitor, store } })
		monitor.attach(painter)
	})
}
