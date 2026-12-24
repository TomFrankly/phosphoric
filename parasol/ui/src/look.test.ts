// createLook: customizations on top of any theme (styles/look.css). Each setting is an attribute
// on <html>; today's look sets none, the saved look is applied at once, and a bad save is ignored.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushSync } from 'svelte'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { applyLook, createLook, fitLook, lookAttrs, lookColours, matchingPreset, presetLook, shownStrength, sidebarFills, LOOK_DEFAULT, LOOK_PRESETS } from './look.svelte'
import { blocks, nestedLook, nestedLookFiles, splitTop, uncomment } from '../scripts/nested-looks.mjs'

const KEY = 'test:look'
const root = document.documentElement
const parasolAttrs = () => root.getAttributeNames().filter((n) => /^data-parasol-(layout|sidebar|pane-shadow|panels|edges|grain|backdrop|tone|effect)/.test(n))

beforeEach(() => {
	localStorage.clear()
	for (const n of parasolAttrs()) root.removeAttribute(n)
})

const styles = (f: string) => readFileSync(resolve(__dirname, '../styles', f), 'utf8')

describe('look.css', () => {
	const css = uncomment(styles('look.css'))
	const selectors = blocks(css).flatMap(([head, body]) => (head.startsWith('@media') ? blocks(body).flatMap(([h]) => splitTop(h, ',')) : splitTop(head, ',')))

	// WebKit works out an element's scope again for every scoped rule it tries on it (look-nested.css
	// is for the pages that need that). first-load.spec.ts times it on a real page.
	it('has no @scope: every rule starts from :root', () => {
		expect(css).not.toMatch(/@scope|:scope/)
		expect(selectors.length).toBeGreaterThan(80)
		expect(selectors.filter((s) => !/^:root(?![-\w])/.test(s))).toEqual([])
	})

	// A browser files a rule by the last part of its selector, and one it can't file is tried on every element.
	it('ends every rule in a class or an attribute, so it is tried on few elements', () => {
		const bare = (s: string) => {
			let last = splitTop(s, ' ').at(-1)!
			for (let was = ''; was !== last; ) [was, last] = [last, last.replace(/:(is|not|where|has)\([^()]*\)/g, '')]
			return !/[.[]|^:root/.test(last)
		}
		expect(['.a :is(.b, .c)', '.a > :not(.b)::after', '.a *'].filter(bare)).toHaveLength(3)
		// What sits beside a docked pane is an app's own element, with nothing to name it by.
		expect(selectors.filter((s) => bare(s) && !s.includes('[data-parasol-dock-row] > :not(.parasol-dock)'))).toEqual([])
	})
})

describe('looks on part of a page', () => {
	it('has every generated stylesheet up to date (npm run looks)', () => {
		for (const [file, want] of Object.entries(nestedLookFiles())) expect(styles(file) === want, file).toBe(true)
	})

	const css = uncomment(styles('look-nested.css'))
	it('names an attribute, a class or :root in every rule for a look root, so WebKit tries it on no other element', () => {
		expect(css.match(/:scope\)?(:is\([^()]*\))?\s*[,{]/g)).toBeNull()
	})
	it('has :scope in every rule for a look root: without it a scoped rule skips the root itself', () => {
		expect(css.match(/^\s*(\[data-parasol-(look|layout)\b[^\]]*\])\s*[,{]/gm)).toBeNull()
	})

	it('writes each kind of rule in its scoped form, and starts an inner look root from nothing', () => {
		const out = nestedLook(":root { --gap: 0px; }\n/* a, b { */\n:root[data-a='on'] { --gap: 8px; --glow: url(\"data:x;y}\"); }\n:root[data-a] .b, :root [data-c] { color: red; }\n@media print { :root:is(.parasol-x)[data-a] { --gap: 1px; } }")
		const flat = out.slice(out.indexOf('@scope')).replace(/\s+/g, ' ')
		const scope = '@scope (:root, [data-parasol-look], [data-parasol-layout]) to ([data-parasol-look], [data-parasol-layout]) {'
		const base = ':where(:scope):root, :where(:scope)[data-parasol-look], :where(:scope)[data-parasol-layout]'
		expect(flat.trim()).toBe(
			`${scope} ${base} { --glow: initial; } ${base} { --gap: 0px; } :scope[data-a='on'] { --gap: 8px; --glow: url("data:x;y}"); } :scope[data-a] .b, [data-c] { color: red; } } @media print { ${scope} :root:is(.parasol-x) :scope[data-a], :scope:is(.parasol-x)[data-a] { --gap: 1px; } } }`,
		)
		expect(() => nestedLook('.a { color: red; }')).toThrow(/has to start with :root/)
		expect(() => nestedLook('@supports (color: red) { :root { color: red; } }')).toThrow(/@supports/)
	})

	it('says once, in dev, when the page’s stylesheet has looks on <html> only', () => {
		vi.useFakeTimers()
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
		const box = document.body.appendChild(document.createElement('div'))
		const nest = () => {
			applyLook({ ...LOOK_DEFAULT, layout: 'float' }, box)
			vi.runAllTimers()
		}
		nest() // No kit stylesheet at all (a unit test): nothing to say.
		root.style.setProperty('--parasol-pane-gap', '0px')
		root.style.setProperty('--parasol-nested-looks', 'on')
		nest()
		expect(warn).not.toHaveBeenCalled()
		root.style.removeProperty('--parasol-nested-looks')
		nest()
		nest()
		expect(warn).toHaveBeenCalledOnce()
		expect(warn.mock.calls[0][0]).toContain('parasol-nested-looks.css')
		box.remove()
		root.removeAttribute('style')
		vi.restoreAllMocks()
		vi.useRealTimers()
	})
})

describe('look', () => {
	it('sets nothing for today’s look', () => {
		applyLook(LOOK_DEFAULT)
		expect(parasolAttrs()).toEqual([])
	})

	it('puts each setting on <html> as a named level', () => {
		applyLook({ ...LOOK_DEFAULT, layout: 'float', sidebarTone: 'window', shadow: 'lifted', panels: 'glass', panelsOn: 'sidebar', edges: 'lit', backdrop: 'mesh', strength: 'bold', grain: true })
		expect(root.getAttribute('data-parasol-layout')).toBe('float')
		expect(root.getAttribute('data-parasol-pane-shadow')).toBe('lifted')
		expect(root.getAttribute('data-parasol-backdrop')).toBe('mesh')
		expect(root.getAttribute('data-parasol-backdrop-strength')).toBe('bold')
		expect(root.getAttribute('data-parasol-panels')).toBe('glass')
		expect(root.getAttribute('data-parasol-panels-on')).toBe('sidebar')
		expect(root.getAttribute('data-parasol-edges')).toBe('lit')
		expect(root.getAttribute('data-parasol-grain')).toBe('on')
		applyLook(LOOK_DEFAULT)
		expect(parasolAttrs()).toEqual([])
	})

	it('leaves out which panels while they are Solid', () => {
		expect(lookAttrs({ ...LOOK_DEFAULT, panelsOn: 'menus' })['data-parasol-panels-on']).toBeNull()
	})

	it('gives a flush main area no shadow', () => {
		expect(lookAttrs({ ...LOOK_DEFAULT, shadow: 'lifted' })['data-parasol-pane-shadow']).toBeNull()
		expect(lookAttrs({ ...LOOK_DEFAULT, layout: 'inset', shadow: 'none' })['data-parasol-pane-shadow']).toBeNull()
		expect(lookAttrs({ ...LOOK_DEFAULT, layout: 'inset' })['data-parasol-pane-shadow']).toBe('soft')
	})

	it('never shows a backdrop stronger than the theme allows behind the panels', () => {
		const bold = { ...LOOK_DEFAULT, backdrop: 'mesh', strength: 'bold' } as const
		expect(shownStrength(bold)).toBe('bold')
		expect(shownStrength({ ...bold, panels: 'glass' }, 'everforestDark')).toBe('medium')
		expect(shownStrength({ ...bold, panels: 'glass' }, 'everforestLight')).toBeNull()
		expect(lookAttrs({ ...bold, panels: 'glass' }, 'everforestLight')['data-parasol-backdrop']).toBeNull()
		expect(shownStrength({ ...bold, strength: 'subtle', panels: 'frost' }, 'nordDark')).toBe('subtle')
	})

	it('caps the backdrop for a sidebar on the window, whose text sits straight on it', () => {
		const slack = { ...LOOK_DEFAULT, layout: 'inset', sidebarTone: 'window', backdrop: 'aurora', strength: 'bold' } as const
		expect(lookAttrs(slack)['data-parasol-sidebar']).toBe('window')
		expect(shownStrength(slack, 'light')).toBe('medium')
		expect(shownStrength(slack, 'catppuccinDark')).toBe('subtle')
		expect(shownStrength(slack, 'everforestDark')).toBeNull()
	})

	it('gives each surface its tone, and a sidebar on a toned window that window’s text', () => {
		const a = lookAttrs({ ...LOOK_DEFAULT, windowTone: 'tinted', sidebarTone: 'pale', mainTone: 'pale' }, 'light')
		expect(a['data-parasol-tone-window']).toBe('tinted')
		expect(a['data-parasol-tone-sidebar']).toBe('pale')
		expect(a['data-parasol-tone-main']).toBe('pale')
		const b = lookAttrs({ ...LOOK_DEFAULT, windowTone: 'darker', sidebarTone: 'window' }, 'light')
		expect(b['data-parasol-sidebar']).toBe('window')
		expect(b['data-parasol-tone-sidebar']).toBe('darker')
	})

	it('shows a tone a theme can’t keep readable as the theme’s own color', () => {
		const a = lookAttrs({ ...LOOK_DEFAULT, windowTone: 'tinted', sidebarTone: 'pale' }, 'nordDark')
		expect(a['data-parasol-tone-window']).toBeNull()
		expect(a['data-parasol-tone-sidebar']).toBeNull()
		expect(lookAttrs({ ...LOOK_DEFAULT, sidebarTone: 'deep' }, 'everforestDark')['data-parasol-tone-sidebar']).toBeNull()
	})

	it('caps the backdrop by every toned surface', () => {
		const deep = { ...LOOK_DEFAULT, sidebarTone: 'deep', backdrop: 'mesh', strength: 'bold' } as const
		expect(shownStrength(deep, 'light')).toBe('bold')
		// A sidebar on a toned window takes the tone's cap, not the bare window's.
		expect(shownStrength({ ...deep, windowTone: 'darker', sidebarTone: 'window' }, 'light')).toBe('bold')
	})

	it('puts an Icons pattern on the surface it rises up', () => {
		const a = lookAttrs({ ...LOOK_DEFAULT, sidebarTone: 'deep', sidebarEffect: 'icons', windowEffect: 'icons' }, 'dark')
		expect(a['data-parasol-effect-sidebar']).toBe('icons')
		expect(a['data-parasol-effect-window']).toBe('icons')
		expect(a['data-parasol-backdrop-strength']).toBe('medium')
		expect(lookAttrs({ ...LOOK_DEFAULT, sidebarEffect: 'icons' }, 'highContrastDark')['data-parasol-effect-sidebar']).toBeNull()
	})

	it('gives a dither a strength even with no backdrop', () => {
		const a = lookAttrs({ ...LOOK_DEFAULT, sidebarTone: 'deep', sidebarEffect: 'dither', strength: 'medium' }, 'light')
		expect(a['data-parasol-effect-sidebar']).toBe('dither')
		expect(a['data-parasol-backdrop']).toBeNull()
		expect(a['data-parasol-backdrop-strength']).toBe('medium')
	})

	it('moves an old Sidebar: Window save onto the sidebar’s tone', () => {
		localStorage.setItem(KEY, JSON.stringify({ layout: 'inset', sidebar: 'window' }))
		const a = createLook({ key: KEY })
		expect(a.current.sidebarTone).toBe('window')
		expect('sidebar' in a.current).toBe(false)
	})

	it('remembers the look and applies the saved one at start', () => {
		const a = createLook({ key: KEY })
		a.set({ layout: 'float', edges: 'rim' })
		flushSync()
		for (const n of parasolAttrs()) root.removeAttribute(n)
		const b = createLook({ key: KEY })
		expect(b.current.layout).toBe('float')
		expect(root.getAttribute('data-parasol-edges')).toBe('rim')
		expect(b.isDefault).toBe(false)
		b.reset()
		expect(b.isDefault).toBe(true)
		expect(parasolAttrs()).toEqual([])
	})

	it('holds settings over the saved look without saving them (Focus mode’s Flush), and lets go', () => {
		const a = createLook({ key: KEY })
		a.set({ layout: 'islands' })
		expect(root.getAttribute('data-parasol-layout')).toBe('islands')
		a.hold({ layout: 'flush' })
		expect(root.getAttribute('data-parasol-layout')).toBeNull()
		expect(a.shown.layout).toBe('flush')
		expect(a.current.layout).toBe('islands')
		flushSync()
		expect(JSON.parse(localStorage.getItem(KEY)!).layout).toBe('islands')
		// A change made while held is saved, and shows once the hold lets go.
		a.set({ layout: 'inset' })
		expect(root.getAttribute('data-parasol-layout')).toBeNull()
		a.hold(null)
		expect(root.getAttribute('data-parasol-layout')).toBe('inset')
	})

	it('fills in settings a save from before them lacks', () => {
		localStorage.setItem(KEY, JSON.stringify({ layout: 'float', panels: 'glass', panelsOn: 'all', edges: 'lit', grain: false }))
		const a = createLook({ key: KEY })
		expect(a.current.layout).toBe('float')
		expect(a.current.backdrop).toBe('none')
		expect(a.current.shadow).toBe('soft')
	})

	it('ignores a saved look with a level that does not exist', () => {
		localStorage.setItem(KEY, JSON.stringify({ layout: 'sideways' }))
		expect(createLook({ key: KEY }).current).toEqual(LOOK_DEFAULT)
	})

	it('lets panes show the surface they sit on, and raises floating ones like popovers', () => {
		const css = readFileSync(resolve(__dirname, '../styles/look.css'), 'utf8')
		// The main area is never see-through.
		expect(css).not.toMatch(/\.parasol-desktop-main \{[^}]*backdrop-filter/)
		expect(css).toMatch(/\[data-parasol-pane='raised'\] \{[^}]*--parasol-raised-fill:[^}]*--parasol-raised-filter:/)
		for (const f of ['desktop/DetailPanel.svelte', '../../views/src/page/PageShell.svelte']) expect(readFileSync(resolve(__dirname, f), 'utf8'), f).toContain('var(--parasol-pane-fill, var(--background))')
		expect(readFileSync(resolve(__dirname, 'desktop/DockPane.svelte'), 'utf8')).toContain("data-parasol-pane={floating ? 'raised' : undefined}")
	})

	// `solid` is a surface dialog's option, so the rule for other dialogs needn't name it.
	it('leaves a solid dialog (Dialog.Content solid) out of every see-through dialog rule', () => {
		const css = readFileSync(resolve(__dirname, '../styles/look.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
		const rules = [...css.matchAll(/([^{}]*\[data-parasol-panels\][^{}]*)\{([^}]*)\}/g)].filter(([, sel, body]) => sel.includes("data-slot='dialog-content'") && /backdrop-filter|--parasol-look-panel-keep|--border-subtle/.test(body) && !sel.includes('.parasol-settings') && !sel.includes(":not([data-parasol-surface])"))
		expect(rules.length).toBeGreaterThanOrEqual(3)
		for (const [, sel] of rules) expect(sel, sel.trim()).toMatch(/\[data-slot='dialog-content'\](\[data-parasol-surface\])?:not\(\[data-parasol-solid\]\)/)
	})

	it('keeps the rule 33 guarantees in its CSS', () => {
		const css = readFileSync(resolve(__dirname, '../styles/look.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
		// Glass falls back to Solid when less transparency is asked for, and in High contrast themes.
		expect(css).toMatch(/@media \(prefers-reduced-transparency: reduce\)[^}]*--parasol-look-panel-keep: 100%/)
		expect(css).toMatch(/parasol-highContrastLight[^}]*--parasol-look-panel-keep: 100%/)
		// Nothing moves, nothing blurs text, and forced colours get none of it.
		expect(css).not.toMatch(/animation|transition|(?<![-\w])filter:/)
		expect(css).toMatch(/@media screen and \(forced-colors: none\)/)
	})

	it('presets are whole looks a look can be matched back to', () => {
		expect(new Set(LOOK_PRESETS.map((p) => p.id)).size).toBe(LOOK_PRESETS.length)
		for (const p of LOOK_PRESETS) expect(matchingPreset(presetLook(p))?.id).toBe(p.id)
		expect(matchingPreset(LOOK_DEFAULT)?.id).toBe('today')
		expect(matchingPreset({ ...LOOK_DEFAULT, grain: true })).toBeNull()
	})

	it('a card layout puts the sidebar on the window', () => {
		expect(fitLook({ ...LOOK_DEFAULT, layout: 'float', sidebarTone: 'deep' }).sidebarTone).toBe('window')
		expect(fitLook({ ...LOOK_DEFAULT, layout: 'flush', sidebarTone: 'deep' }).sidebarTone).toBe('deep')
		expect(lookAttrs({ ...LOOK_DEFAULT, layout: 'inset', sidebarTone: 'pale' })['data-parasol-tone-sidebar']).toBe(lookAttrs({ ...LOOK_DEFAULT, layout: 'inset', sidebarTone: 'window' })['data-parasol-tone-sidebar'])
	})

	it('presets whose sidebar has no fill of its own put it on the window', () => {
		for (const p of LOOK_PRESETS) {
			const l = presetLook(p)
			if (!sidebarFills(l.layout)) expect(l.sidebarTone, p.id).toBe('window')
		}
	})

	it('Islands keeps the sidebar fill: the sidebar is a card of its own', () => {
		expect(sidebarFills('islands')).toBe(true)
		expect(fitLook({ ...LOOK_DEFAULT, layout: 'islands', sidebarTone: 'deep' }).sidebarTone).toBe('deep')
	})

	it('high contrast themes keep their own colors, only the layout settings apply', () => {
		expect(lookColours('highContrastDark')).toBe(false)
		expect(lookColours('nordDark')).toBe(true)
		const deep = presetLook(LOOK_PRESETS.find((p) => p.id === 'deep-sidebar')!)
		const attrs = lookAttrs({ ...deep, layout: 'inset', panels: 'glass' }, 'highContrastDark')
		for (const k of ['data-parasol-tone-window', 'data-parasol-tone-sidebar', 'data-parasol-effect-sidebar', 'data-parasol-backdrop', 'data-parasol-panels']) expect(attrs[k], k).toBeNull()
		expect(attrs['data-parasol-layout']).toBe('inset')
	})
})

describe('createLook store and sync', () => {
	it("store: 'changes' saves only the settings that differ from the fallback", () => {
		const look = createLook({ key: KEY, store: 'changes' })
		flushSync()
		expect(localStorage.getItem(KEY)).toBeNull()
		look.set({ grain: true })
		flushSync()
		expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({ grain: true })
	})
	it('saves the whole look by default, as before', () => {
		createLook({ key: KEY })
		flushSync()
		expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(LOOK_DEFAULT)
	})
	it('sync: a look changed in another tab shows here', () => {
		const look = createLook({ key: KEY, sync: true })
		flushSync()
		localStorage.setItem(KEY, JSON.stringify({ grain: true }))
		window.dispatchEvent(new StorageEvent('storage', { key: KEY, newValue: JSON.stringify({ grain: true }) }))
		flushSync()
		expect(look.current.grain).toBe(true)
		expect(root.hasAttribute('data-parasol-grain')).toBe(true)
	})
})
