/** The document inside the glass: the editor, and the painter that turns it into the tube's picture. */
import './screen.css'
import { mount } from 'svelte'
import { Painter } from './painter'
import Screen from './Screen.svelte'

const monitor = window.parent.phosphoric!
const painter = new Painter(() => {
	window.focus()
	document.querySelector<HTMLElement>('[data-overlay] :is(input, [data-at]), .ProseMirror, .cm-content')?.focus()
})
void Promise.all(['24px VT323', '24px "IBM 3270"'].map((font) => document.fonts.load(font))).finally(() => {
	mount(Screen, { target: document.body, props: { monitor } })
	monitor.attach(painter)
})
