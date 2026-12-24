/**
 * Rule 58's test, for any repo's toolbars: sweep a bar from wide to narrow and back, and
 * at each width check that it is still one line, nothing in it is cut off and nothing overlaps
 * its neighbour. It drives Playwright but imports nothing, so a repo without Parasol UI can copy it.
 *
 *   import { sweepBar } from '@parasolui/checks/bar-sweep'
 *   const { bad, seen } = await sweepBar(page, { bar: page.getByTestId('toolbar'), host: page.getByTestId('pane') })
 *   expect(bad, seen.join(' ')).toEqual([])
 *
 * `host` is what gets resized (the bar's pane, or the bar itself): its inline width is set to each
 * width in turn. A button that is only a chevron, next to a control with a chevron of its own, fails
 * too: nothing says which is which. `parts` picks the bar's parts (default: its children, and their children when a
 * child is only a group; 'button' for every button, however deep); `least` is the smallest a part may
 * be, either way (44 under a finger); `step` reads the bar's form for the log (fitBar bars set `data-step`).
 */

/**
 * @param {any} page Playwright Page
 * @param {{ bar: any, host: any, from?: number, to?: number, by?: number, parts?: string, maxHeight?: number, least?: number }} opts
 * @returns {Promise<{ bad: string[], seen: string[] }>}
 */
export async function sweepBar(page, { bar, host, from = 1220, to = 320, by = 20, parts = ':scope > *', maxHeight, least = 0 }) {
	const widths = []
	for (let w = from; w >= to; w -= by) widths.push(w)
	// Back up again: a bar must also step back to its larger forms.
	widths.push(Math.round((from + to) / 2), from)
	const tall = maxHeight ?? (await bar.evaluate((el) => el.getBoundingClientRect().height)) + 1
	const seen = []
	const bad = []
	for (const w of widths) {
		await host.evaluate((el, width) => {
			el.style.flex = 'none'
			el.style.width = `${width}px`
		}, w)
		// Bars refit when the browser reports their new size, before the next paint.
		await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
		const f = await bar.evaluate((el, sel) => {
			const visible = (p) => getComputedStyle(p).visibility !== 'hidden' && p.getClientRects().length > 0
			const groups = [...el.querySelectorAll(sel)].filter(visible)
			// A part that only groups others (no box of its own worth checking) is read through to its children.
			const leaves = groups.flatMap((p) => (getComputedStyle(p).display === 'contents' ? [...p.children].filter(visible) : [p]))
			const box = el.getBoundingClientRect()
			leaves.sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)
			const rects = leaves.map((p) => p.getBoundingClientRect())
			// Lucide's chevron-down, by its shape: an icon's svg doesn't say its name.
			const chevrons = (p) => [...p.querySelectorAll('svg path')].filter((d) => /^m6 9 ?l?6 6 ?l?6-6$/.test(d.getAttribute('d') ?? '')).length
			const bare = (p) => p.matches('button') && chevrons(p) === 1 && p.querySelectorAll('svg, img').length === 1 && !p.textContent.trim()
			const name = (p) => p.getAttribute('aria-label') || p.textContent.trim()
			let overlap = 0
			for (let i = 1; i < rects.length; i++) overlap = Math.max(overlap, rects[i - 1].right - rects[i].left)
			return {
				width: Math.round(box.width),
				height: Math.round(box.height),
				spill: Math.round(Math.max(0, ...rects.map((r) => r.right - box.right), ...rects.map((r) => box.left - r.left))),
				overlap: Math.round(overlap),
				step: el.getAttribute('data-step'),
				smallest: Math.min(...rects.flatMap((r) => [r.width, r.height])),
				twins: leaves.slice(1).flatMap((p, i) => (chevrons(p) && chevrons(leaves[i]) && (bare(p) || bare(leaves[i])) ? [`${name(leaves[i])} | ${name(p)}`] : [])),
			}
		}, parts)
		seen.push(`${f.width}${f.step === null ? '' : '/' + f.step}${f.overlap > 0 ? '!' + f.overlap : ''}`)
		if (f.spill > 0 || f.overlap > 0 || f.height > tall) bad.push(`${w}px: spill ${f.spill}, overlap ${f.overlap}, height ${f.height}`)
		if (f.smallest < least - 0.5) bad.push(`${w}px: a part is only ${Math.round(f.smallest)}px`)
		if (f.twins.length) bad.push(`${w}px: two chevrons side by side (${f.twins.join('; ')})`)
	}
	return { bad, seen }
}

/**
 * Bars stacked at the top of a page share one left edge and one right edge (the bar gutter):
 * each bar's first glyph starts at the same x, and each bar's last control ends at the same x.
 * A glyph is text, an icon (svg, img) or a loading placeholder; a control that draws its box at rest
 * (a filled or outline button, a text field, a Select's trigger) counts by its box. A ghost button's or a tab's fill
 * may hang out past the edge: it's the glyphs that line up. Clipped content counts as it shows.
 *
 *   import { barEdges } from '@parasolui/checks/bar-sweep'
 *   const { bad, seen } = await barEdges(page, { bars: page.locator('.stack > *'), ends: [true, true, false, true] })
 *   expect(bad, seen.join('\n')).toEqual([])
 *
 * `ends` says, per bar, whether its end counts (a bar of tabs with nothing at its end doesn't);
 * by default every bar's does; `starts` the same for their starts. `within` is how far apart, in
 * pixels, still counts as one edge. `boxed` adds what else counts by its box (a bordered card a page
 * of settings draws). `found` hands back each bar's edges, to compare one state with another (the
 * pages of a panel, each shown in turn).
 *
 * @param {any} page Playwright Page
 * @param {{ bars: any, ends?: boolean[], starts?: boolean[], within?: number, boxed?: string }} opts
 * @returns {Promise<{ bad: string[], seen: string[], found: { name: string, left: number | null, right: number | null }[] }>}
 */
export async function barEdges(page, { bars, ends, starts, within = 1, boxed }) {
	const found = await bars.evaluateAll((els, extra) => {
		// As the kit's barEdges reads them (packages/ui/src/bar-edges.ts): a Select's or Combobox's trigger and a number or time field count by their box too.
		const BOXED = "[data-slot='button']:not([data-variant='ghost'], [data-variant='link']), input:not([type='checkbox'], [type='radio'], [type='hidden']), textarea, select, [data-slot='select-trigger'][data-size], [data-slot='combobox-trigger'], .parasol-number-field, .parasol-time-field:not([data-look='quiet'])" + (extra ? `, ${extra}` : '')
		return els.map((bar) => {
			let left = Infinity
			let right = -Infinity
			const add = (r, clips) => {
				if (r.width <= 1 && r.height <= 1) return
				let l = r.left
				let rr = r.right
				for (const c of clips) {
					l = Math.max(l, c.left)
					rr = Math.min(rr, c.right)
				}
				if (rr - l <= 0) return
				left = Math.min(left, l)
				right = Math.max(right, rr)
			}
			const walk = (el, clips) => {
				for (const node of el.childNodes) {
					if (node.nodeType === Node.TEXT_NODE) {
						if (!node.textContent.trim()) continue
						const range = document.createRange()
						range.selectNodeContents(node)
						for (const r of range.getClientRects()) add(r, clips)
						continue
					}
					if (!(node instanceof Element)) continue
					const s = getComputedStyle(node)
					if (s.display === 'none' || s.visibility !== 'visible' || s.opacity === '0' || s.position === 'fixed') continue
					if (node.matches(BOXED) || node.matches('svg, img, [data-slot="skeleton"]')) {
						add(node.getBoundingClientRect(), clips)
						continue
					}
					const clipped = s.display !== 'contents' && /hidden|clip|auto|scroll/.test(`${s.overflowX} ${s.overflowY}`)
					walk(node, clipped ? [...clips, node.getBoundingClientRect()] : clips)
				}
			}
			walk(bar, [])
			const name = bar.getAttribute('data-testid') || bar.getAttribute('aria-label') || bar.className.split(' ')[0] || bar.tagName.toLowerCase()
			return { name, left: left === Infinity ? null : left, right: right === -Infinity ? null : right }
		})
	}, boxed)
	const seen = found.map((f) => `${f.name}: ${f.left === null ? 'nothing drawn' : `${Math.round(f.left * 10) / 10} … ${Math.round(f.right * 10) / 10}`}`)
	const bad = []
	const drawn = found.filter((f) => f.left !== null)
	if (drawn.length < found.length) bad.push(`${found.length - drawn.length} bar(s) draw nothing`)
	if (!drawn.length) return { bad, seen, found }
	const starting = found.filter((f, i) => f.left !== null && (starts ? starts[i] : true))
	const first = starting[0]
	for (const f of starting) if (Math.abs(f.left - first.left) > within) bad.push(`${f.name}'s first glyph is at ${Math.round(f.left * 10) / 10}, ${first.name}'s at ${Math.round(first.left * 10) / 10}`)
	const ending = found.filter((f, i) => f.left !== null && (ends ? ends[i] : true))
	for (const f of ending) if (Math.abs(f.right - ending[0].right) > within) bad.push(`${f.name}'s last control ends at ${Math.round(f.right * 10) / 10}, ${ending[0].name}'s at ${Math.round(ending[0].right * 10) / 10}`)
	return { bad, seen, found }
}
