/**
 * Rule 106's test, for any repo's pages: where two panes meet there is one line, not two.
 * Finds every hairline the page draws (a border, an inset box-shadow edge, a 1px divider element)
 * and reports two that run side by side, touching, for more than a short stretch: a sidebar that
 * draws its edge beside a list that draws its own, a pane's border beside a divider. It drives
 * Playwright but imports nothing, so a repo without Parasol UI can copy it.
 *
 *   import { doubleLines } from '@parasolui/checks/pane-lines'
 *   expect(await doubleLines(page)).toEqual([])
 *
 * Each finding names both elements, which way the lines run, where, and how long they run together.
 */

/**
 * @param {any} page Playwright Page
 * @param {{ root?: string, minRun?: number }} [opts] `root` limits the search to one element's
 *   insides (a selector); `minRun` is the px two lines must run together to count (default 24).
 * @returns {Promise<string[]>}
 */
export async function doubleLines(page, { root = 'body', minRun = 24 } = {}) {
	return page.evaluate(
		([rootSel, minRun]) => {
			const scope = document.querySelector(rootSel)
			if (!scope) return []
			const name = (el) => {
				const cls = String(el.className?.baseVal ?? el.className ?? '')
					.split(/\s+/)
					.filter((c) => c && !/^s-|^svelte-/.test(c))
					.slice(0, 2)
					.join('.')
				return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${cls ? `.${cls}` : ''}`
			}
			const seen = (c) => {
				const m = c.match(/rgba?\(([^)]+)\)/)
				if (!m) return c !== 'transparent'
				const parts = m[1].split(/[\s,/]+/).filter(Boolean)
				return parts.length < 4 || Number(parts[3]) > 0.05
			}
			/** The box an element is drawn inside after its scrolling and clipping ancestors cut it. */
			const clipOf = (el) => {
				let box = { left: -Infinity, right: Infinity, top: -Infinity, bottom: Infinity }
				for (let a = el.parentElement; a; a = a.parentElement) {
					const cs = getComputedStyle(a)
					if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue
					const r = a.getBoundingClientRect()
					box = { left: Math.max(box.left, r.left), right: Math.min(box.right, r.right), top: Math.max(box.top, r.top), bottom: Math.min(box.bottom, r.bottom) }
				}
				return box
			}
			/** @type {{ dir: 'v' | 'h', at: number, w: number, from: number, to: number, el: Element }[]} */
			const lines = []
			const add = (dir, at, w, from, to, el, clip) => {
				if (w < 0.5) return
				const lo = dir === 'v' ? clip.left : clip.top
				const hi = dir === 'v' ? clip.right : clip.bottom
				if (at + w / 2 < lo - 0.5 || at - w / 2 > hi + 0.5) return
				const a = Math.max(from, dir === 'v' ? clip.top : clip.left)
				const b = Math.min(to, dir === 'v' ? clip.bottom : clip.right)
				if (b - a >= minRun) lines.push({ dir, at, w, from: a, to: b, el })
			}
			for (const el of [scope, ...scope.querySelectorAll('*')]) {
				const r = el.getBoundingClientRect()
				if (r.width === 0 || r.height === 0) continue
				if (el.checkVisibility && !el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue
				if (el.closest('[aria-hidden="true"], [inert]')) continue
				const cs = getComputedStyle(el)
				const clip = clipOf(el)
				const border = (side) => {
					const w = parseFloat(cs[`border${side}Width`])
					return w > 0 && cs[`border${side}Style`] !== 'none' && cs[`border${side}Style`] !== 'hidden' && seen(cs[`border${side}Color`]) ? w : 0
				}
				let w
				if ((w = border('Left')) && w <= 2) add('v', r.left + w / 2, w, r.top, r.bottom, el, clip)
				if ((w = border('Right')) && w <= 2) add('v', r.right - w / 2, w, r.top, r.bottom, el, clip)
				if ((w = border('Top')) && w <= 2) add('h', r.top + w / 2, w, r.left, r.right, el, clip)
				if ((w = border('Bottom')) && w <= 2) add('h', r.bottom - w / 2, w, r.left, r.right, el, clip)
				// Inset hairline shadows: `<colour> <x> <y> 0px 0px inset`, one per edge.
				if (cs.boxShadow && cs.boxShadow !== 'none') {
					for (const sh of cs.boxShadow.split(/,(?![^(]*\))/)) {
						if (!/\binset\b/.test(sh)) continue
						const color = sh.match(/(?:rgba?|oklch|oklab|color|hsla?)\([^)]*\)|#[\da-f]+/i)?.[0] ?? ''
						if (color && !seen(color)) continue
						const n = sh.replace(color, '').match(/-?[\d.]+px/g)?.map(parseFloat) ?? []
						const [x = 0, y = 0, blur = 0, spread = 0] = n
						if (blur || spread) continue
						if (x && !y && Math.abs(x) <= 2) add('v', x > 0 ? r.left + x / 2 : r.right + x / 2, Math.abs(x), r.top, r.bottom, el, clip)
						if (y && !x && Math.abs(y) <= 2) add('h', y > 0 ? r.top + y / 2 : r.bottom + y / 2, Math.abs(y), r.left, r.right, el, clip)
					}
				}
				// A divider drawn as a thin filled box (SplitPane's line).
				const fill = seen(cs.backgroundColor)
				if (fill && r.width <= 2 && r.height >= minRun) add('v', r.left + r.width / 2, r.width, r.top, r.bottom, el, clip)
				if (fill && r.height <= 2 && r.width >= minRun) add('h', r.top + r.height / 2, r.height, r.left, r.right, el, clip)
			}
			const out = []
			const said = new Set()
			for (let i = 0; i < lines.length; i++) {
				for (let j = i + 1; j < lines.length; j++) {
					const a = lines[i]
					const b = lines[j]
					if (a.dir !== b.dir || a.el === b.el) continue
					const gap = Math.abs(a.at - b.at) - (a.w + b.w) / 2
					// Side by side and touching (or a hair apart); drawn on the same pixels they read as one.
					if (gap > 0.6 || Math.abs(a.at - b.at) < 0.6) continue
					const run = Math.min(a.to, b.to) - Math.max(a.from, b.from)
					if (run < minRun) continue
					const what = `${a.dir === 'v' ? 'vertical' : 'horizontal'} lines of ${name(a.el)} and ${name(b.el)} side by side at ${Math.round(Math.min(a.at, b.at))}px for ${Math.round(run)}px`
					if (!said.has(what)) out.push(what)
					said.add(what)
				}
			}
			return out
		},
		[root, minRun],
	)
}
