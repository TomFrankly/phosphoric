/**
 * checkPattern: a rendered widget against its WAI-ARIA Authoring Practices pattern, the way a
 * keyboard user meets it, in a real browser. It drives a Playwright page (passed in, so this
 * package still has no dependencies) and returns every problem as a line of text; an empty list
 * is a pass. `assertPattern` throws them as one error.
 *
 *   import { checkPattern } from '@parasolui/checks/pattern'
 *   const problems = await checkPattern(page, page.getByRole('tablist'), 'tabs')
 *
 * Patterns, by the role of the element handed in (`patternOf` maps a role to its pattern):
 * - Lists (listbox, menu, menubar, tabs, radiogroup, toolbar): one Tab stop; arrows by
 *   aria-orientation (left and right swapped right to left) move to the next and previous item;
 *   Home and End to the first and last. Home and End are required in listbox, tabs and toolbar,
 *   stricter than the APG. A radio arrowed to is checked. A tablist needs a name.
 * - combobox: ArrowDown opens its popup (aria-expanded, aria-controls) and moves to an option;
 *   Escape closes it with focus back on the combobox.
 * - slider: arrows step aria-valuenow up and down, Home and End reach min and max.
 * - switch, checkbox: Space flips aria-checked (or a native checkbox's checked), twice is back.
 * - disclosure (a button with aria-expanded and no popup): Enter and Space flip aria-expanded.
 * - A trigger (`checkPopup`): Enter opens a menu, listbox or dialog with focus inside it; a menu
 *   is then checked as a list; a dialog needs a name, and aria-modal=true with Tab kept inside
 *   unless its trigger says aria-haspopup="dialog" (a popover, which may be non-modal); Escape
 *   closes it with focus back on the trigger.
 *
 * After every key: focus is not on <body> or inside aria-hidden or inert content, and every
 * id that aria-controls, aria-labelledby, aria-describedby, aria-activedescendant and
 * aria-owns name is on the page (popups rendered elsewhere included). The first lost focus
 * stops the keys for that widget, since what follows would only repeat it.
 *
 * Left out for now: typeahead, trees and grids, submenus, Tab out of an open menu.
 */

/** @typedef {'listbox'|'menu'|'menubar'|'tabs'|'radiogroup'|'toolbar'|'combobox'|'slider'|'switch'|'checkbox'|'disclosure'} Pattern */

const ROLE_PATTERN = {
	listbox: 'listbox',
	menu: 'menu',
	menubar: 'menubar',
	tablist: 'tabs',
	radiogroup: 'radiogroup',
	toolbar: 'toolbar',
	combobox: 'combobox',
	slider: 'slider',
	switch: 'switch',
	checkbox: 'checkbox',
}

/** The pattern for an element's role, or null. */
export const patternOf = (role) => ROLE_PATTERN[role] ?? null

const LISTS = {
	listbox: { items: '[role="option"]', orientation: 'vertical', homeEnd: true },
	menu: { items: '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]', orientation: 'vertical', homeEnd: false, tabStops: 'at most one' },
	menubar: { items: '[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]', orientation: 'horizontal', homeEnd: false },
	tabs: { items: '[role="tab"]', orientation: 'horizontal', homeEnd: true, named: true },
	radiogroup: { items: '[role="radio"], input[type="radio"]', orientation: 'both', homeEnd: false, checks: true },
	toolbar: {
		items: 'button, [role="button"], a[href], input, select, textarea, [role="radio"], [role="checkbox"], [role="switch"], [role="menuitem"], [tabindex]:not([tabindex="-1"]), [role="combobox"]',
		orientation: 'horizontal',
		homeEnd: true,
	},
}

const pause = (page, ms = 60) => page.waitForTimeout(ms)

// ---- in the page -----------------------------------------------------------------------------
// These run through locator.evaluate, so each is self-contained.

/** Marks the composite's items (`data-pattern-item`), and returns what's needed to drive it. */
function markItems(root, { items, orientation }) {
	const ownerRole = root.getAttribute('role')
	const els = [...root.querySelectorAll(items)].filter((el) => {
		const r = el.getBoundingClientRect()
		if (!r.width && !r.height) return false
		if (ownerRole === 'toolbar') return true
		// Items of this composite, not of one nested in it.
		const owner = el.parentElement?.closest('[role="listbox"], [role="menu"], [role="menubar"], [role="tablist"], [role="radiogroup"], [role="toolbar"]')
		return owner === root
	})
	document.querySelectorAll('[data-pattern-item]').forEach((el) => el.removeAttribute('data-pattern-item'))
	document.querySelectorAll('[data-pattern-root]').forEach((el) => el.removeAttribute('data-pattern-root'))
	root.setAttribute('data-pattern-root', '')
	// A virtual list renders a window of its items, each with aria-posinset and aria-setsize:
	// they're numbered by position, and the count is the whole set.
	const size = Number(els[0]?.getAttribute('aria-setsize') ?? NaN)
	const virtual = size > 0 && els.every((el) => el.hasAttribute('aria-posinset'))
	const at = (el, i) => (virtual ? Number(el.getAttribute('aria-posinset')) - 1 : i)
	els.forEach((el, i) => el.setAttribute('data-pattern-item', String(at(el, i))))
	const isOff = (el) => el.getAttribute('aria-disabled') === 'true' || el.disabled === true || el.hasAttribute('data-disabled')
	const disabled = virtual ? Array.from({ length: size }, () => false) : els.map(isOff)
	if (virtual) els.forEach((el) => (disabled[at(el)] = isOff(el)))
	const tabbable = [root, ...root.querySelectorAll('*')].filter((el) => {
		if (!(el instanceof HTMLElement) || el.tabIndex < 0 || el.disabled || el.closest('[inert]')) return false
		if (el.tagName === 'INPUT' && el.type === 'radio' && !el.checked && root.querySelector(`input[type=radio][name="${el.name}"]:checked`)) return false
		const r = el.getBoundingClientRect()
		return r.width > 0 || r.height > 0
	})
	const rtl = getComputedStyle(root).direction === 'rtl'
	const label = (root.getAttribute('aria-labelledby') ?? '')
		.split(/\s+/)
		.map((id) => id && document.getElementById(id)?.textContent?.trim())
		.filter(Boolean)
		.join(' ')
	return {
		count: virtual ? size : els.length,
		disabled,
		tabbable: tabbable.length,
		orientation: root.getAttribute('aria-orientation') ?? orientation,
		rtl,
		named: !!(root.getAttribute('aria-label')?.trim() || label),
	}
}

/** Where focus is, which marked item is active (focused, holding focus, or aria-activedescendant), and anything wrong. */
function readState() {
	const a = document.activeElement
	const root = document.querySelector('[data-pattern-root]')
	// An item's number: its mark, or its position in a virtual list (rendered after marking).
	const indexOf = (el) => {
		if (!el || !root?.contains(el)) return -1
		if (el.hasAttribute('data-pattern-item')) return Number(el.getAttribute('data-pattern-item'))
		return el.hasAttribute('aria-posinset') && el.closest('[data-pattern-root]') === root ? Number(el.getAttribute('aria-posinset')) - 1 : -1
	}
	const ad = a?.getAttribute?.('aria-activedescendant')
	const adEl = ad ? document.getElementById(ad) : null
	const item = indexOf(adEl) >= 0 ? adEl : a?.closest?.('[data-pattern-item], [aria-posinset]')
	const active = indexOf(item)
	const broken = []
	for (const el of [...document.querySelectorAll('[aria-controls], [aria-labelledby], [aria-describedby], [aria-activedescendant], [aria-owns]')]) {
		if (el.closest('[data-side="dont"]')) continue
		for (const attr of ['aria-controls', 'aria-labelledby', 'aria-describedby', 'aria-activedescendant', 'aria-owns']) {
			for (const id of (el.getAttribute(attr) ?? '').split(/\s+/).filter(Boolean)) {
				if (!document.getElementById(id)) broken.push(`${attr}="${id}" on ${el.tagName.toLowerCase()}${el.getAttribute('role') ? `[role=${el.getAttribute('role')}]` : ''} names nothing`)
			}
		}
	}
	return {
		active,
		checked: active >= 0 ? item.getAttribute('aria-checked') === 'true' || item.checked === true || item.getAttribute('data-state') === 'checked' : null,
		lost: !a || a === document.body || a === document.documentElement,
		hidden: !!a?.closest?.('[aria-hidden="true"], [inert]'),
		focus: a ? `${a.tagName.toLowerCase()}${a.getAttribute('role') ? `[role=${a.getAttribute('role')}]` : ''} "${(a.getAttribute('aria-label') ?? a.textContent ?? '').trim().slice(0, 30)}"` : 'nothing',
		broken,
	}
}

function focusEntry(root) {
	const marked = [...root.querySelectorAll('[data-pattern-item]')]
	const pick =
		marked.find((el) => el.tabIndex >= 0 && (el.getAttribute('aria-selected') === 'true' || el.getAttribute('aria-checked') === 'true' || el.checked)) ??
		marked.find((el) => el.tabIndex >= 0) ??
		(root.tabIndex >= 0 ? root : null) ??
		[...root.querySelectorAll('*')].find((el) => el.tabIndex >= 0)
	pick?.focus()
	return !!pick
}

// ---- driving it ------------------------------------------------------------------------------

/** Reads state after a key and records what's wrong with it. Returns false once focus is lost. */
async function after(page, problems, what, key) {
	const s = await page.evaluate(readState)
	for (const b of s.broken) if (!problems.includes(`${what}: ${b}`)) problems.push(`${what}: ${b}`)
	if (s.lost) {
		problems.push(`${what}: after ${key}, focus fell to <body>`)
		return null
	}
	if (s.hidden) {
		problems.push(`${what}: after ${key}, focus is inside aria-hidden or inert content (${s.focus})`)
		return null
	}
	return s
}

async function describe(root) {
	return root.evaluate((el) => {
		const name = el.getAttribute('aria-label') ?? (el.getAttribute('aria-labelledby') ?? '').split(/\s+/).map((id) => id && document.getElementById(id)?.textContent?.trim()).filter(Boolean).join(' ')
		return `${el.getAttribute('role') ?? el.tagName.toLowerCase()}${name ? ` "${name.slice(0, 40)}"` : ''}`
	})
}

/**
 * Where a key may land: a later item for a forward key, an earlier one for a back key (a grid
 * layout moves a row at a time), a wrap to the other end, or staying put when nothing enabled is
 * left that way.
 */
function expectedSteps(from, step, count, disabled) {
	const all = Array.from({ length: count }, (_, i) => i)
	const ahead = all.filter((i) => (step > 0 ? i > from : i < from))
	return new Set(ahead.some((i) => !disabled[i]) ? ahead : all)
}

async function checkList(page, root, pattern, problems, { entered = false } = {}) {
	const spec = LISTS[pattern]
	const what = `${pattern} ${await describe(root)}`
	// A list a combobox drives keeps focus on the combobox: the combobox check covers it.
	if (!entered && (await root.evaluate((el) => !!el.id && [...document.querySelectorAll('[role="combobox"][aria-controls]')].some((c) => c.getAttribute('aria-controls').split(/\s+/).includes(el.id))))) return
	const info = await root.evaluate(markItems, spec)
	if (!info.count) {
		problems.push(`${what}: has no ${spec.items.split(',')[0]} items`)
		return
	}
	if (spec.named && !info.named) problems.push(`${what}: has no name (aria-label or aria-labelledby)`)
	if (!entered) {
		if (spec.tabStops === 'at most one' ? info.tabbable > 1 : info.tabbable !== 1)
			problems.push(`${what}: ${info.tabbable} Tab stops; a composite has one`)
		if (!(await root.evaluate(focusEntry))) {
			problems.push(`${what}: nothing in it takes focus`)
			return
		}
		await pause(page)
	}
	let s = await after(page, problems, what, 'focusing it')
	if (!s) return

	const horizontal = info.orientation === 'horizontal'
	const [back, fwd] = horizontal ? (info.rtl ? ['ArrowRight', 'ArrowLeft'] : ['ArrowLeft', 'ArrowRight']) : ['ArrowUp', 'ArrowDown']
	const first = info.disabled.indexOf(false)
	const last = info.disabled.lastIndexOf(false)

	if (s.active < 0) {
		// A listbox driven by aria-activedescendant may have no active option until the first arrow.
		await page.keyboard.press(fwd)
		await pause(page)
		if (!(s = await after(page, problems, what, fwd))) return
		if (s.active < 0) {
			problems.push(`${what}: focus is on ${s.focus}, not on one of its items, and ${fwd} doesn't move to one`)
			return
		}
	}

	const press = async (key, ok, label) => {
		const from = s.active
		await page.keyboard.press(key)
		await pause(page)
		const next = await after(page, problems, what, key)
		if (!next) return false
		if (!ok.has(next.active)) problems.push(`${what}: ${key} from item ${from + 1} ${next.active === from ? 'stayed there' : `went to ${next.active < 0 ? next.focus : `item ${next.active + 1}`}`}, not to ${label}`)
		if (spec.checks && key.startsWith('Arrow') && next.active >= 0 && !next.checked) problems.push(`${what}: ${key} moved to item ${next.active + 1} without checking it`)
		s = next
		return true
	}

	if (info.count > 1) {
		if (spec.homeEnd || pattern === 'menu') {
			if (!(await press('Home', new Set(spec.homeEnd ? [first, 0] : [first, 0, s.active]), 'the first'))) return
		}
		for (let n = 0; n < Math.min(info.count, 4); n++) {
			if (!(await press(fwd, expectedSteps(s.active, 1, info.count, info.disabled), 'a later one'))) return
		}
		if (!(await press(back, expectedSteps(s.active, -1, info.count, info.disabled), 'an earlier one'))) return
		if (spec.homeEnd) {
			if (!(await press('End', new Set([last, info.count - 1]), 'the last'))) return
			if (!(await press('Home', new Set([first, 0]), 'the first'))) return
		}
		if (info.orientation === 'both') {
			if (!(await press('ArrowRight', expectedSteps(s.active, info.rtl ? -1 : 1, info.count, info.disabled), 'a later one'))) return
		}
	}
}

async function checkCombobox(page, root, problems) {
	const what = `combobox ${await describe(root)}`
	if (await root.evaluate((el) => el.disabled || el.getAttribute('aria-disabled') === 'true')) return
	// A combobox whose list is always shown (a search over a list on the page) has nothing to open or close.
	const alwaysOpen = (await root.getAttribute('aria-expanded')) === 'true'
	await root.focus()
	await pause(page)
	if (!(await after(page, problems, what, 'focusing it'))) return
	if ((await root.getAttribute('aria-expanded')) === null) problems.push(`${what}: has no aria-expanded`)
	await page.keyboard.press('ArrowDown')
	await pause(page, 300)
	const s = await after(page, problems, what, 'ArrowDown')
	if (!s) return
	if (!alwaysOpen && (await root.getAttribute('aria-expanded')) !== 'true') {
		problems.push(`${what}: ArrowDown doesn't open it (aria-expanded isn't true)`)
		return
	}
	const controls = await root.getAttribute('aria-controls')
	const popup = controls ? page.locator(`[id="${controls}"]`) : null
	if (!popup || !(await popup.count())) problems.push(`${what}: open, but aria-controls names no popup`)
	else {
		const role = await popup.getAttribute('role')
		if (role !== 'listbox' && role !== 'grid' && role !== 'tree' && role !== 'dialog') problems.push(`${what}: its popup has role ${role}, not listbox, grid, tree or dialog`)
		if (role === 'listbox') {
			const info = await popup.evaluate(markItems, LISTS.listbox)
			const state = await page.evaluate(readState)
			if (info.count && state.active < 0) {
				await page.keyboard.press('ArrowDown')
				await pause(page)
				const s2 = await after(page, problems, what, 'a second ArrowDown')
				if (s2 && s2.active < 0) problems.push(`${what}: open, but arrows show no active option (focus or aria-activedescendant)`)
			}
		}
	}
	if (alwaysOpen) return
	await page.keyboard.press('Escape')
	await pause(page, 300)
	const e = await after(page, problems, what, 'Escape')
	if (!e) return
	if ((await root.getAttribute('aria-expanded')) === 'true') problems.push(`${what}: Escape doesn't close it`)
	if (!(await root.evaluate((el) => el === document.activeElement || el.contains(document.activeElement)))) problems.push(`${what}: after Escape, focus is on ${e.focus}, not the combobox`)
}

async function checkSlider(page, root, problems) {
	const what = `slider ${await describe(root)}`
	const read = () =>
		root.evaluate((el) => {
			const num = (a, fallback) => (el.getAttribute(a) !== null ? Number(el.getAttribute(a)) : fallback)
			const native = el instanceof HTMLInputElement
			return {
				now: native ? Number(el.value) : num('aria-valuenow', NaN),
				min: native ? Number(el.min || 0) : num('aria-valuemin', 0),
				max: native ? Number(el.max || 100) : num('aria-valuemax', 100),
				disabled: el.getAttribute('aria-disabled') === 'true' || el.hasAttribute('data-disabled') || el.disabled === true,
			}
		})
	const v = await read()
	if (v.disabled) return
	if (Number.isNaN(v.now)) {
		problems.push(`${what}: has no aria-valuenow`)
		return
	}
	await root.focus()
	await pause(page)
	if (!(await after(page, problems, what, 'focusing it'))) return
	const up = v.now >= v.max ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft']
	const vertical = (await root.getAttribute('aria-orientation')) === 'vertical'
	const keys = vertical ? up.map((k) => (k === 'ArrowRight' ? 'ArrowUp' : 'ArrowDown')) : up
	await page.keyboard.press(keys[0])
	await pause(page)
	if (!(await after(page, problems, what, keys[0]))) return
	const a = (await read()).now
	if (a === v.now) problems.push(`${what}: ${keys[0]} doesn't change the value (${v.now})`)
	await page.keyboard.press('Home')
	await pause(page)
	if (!(await after(page, problems, what, 'Home'))) return
	if ((await read()).now !== v.min) problems.push(`${what}: Home doesn't go to the minimum (${v.min})`)
	await page.keyboard.press('End')
	await pause(page)
	if (!(await after(page, problems, what, 'End'))) return
	if ((await read()).now !== v.max) problems.push(`${what}: End doesn't go to the maximum (${v.max})`)
}

async function checkToggle(page, root, pattern, problems) {
	const what = `${pattern} ${await describe(root)}`
	const read = () =>
		root.evaluate((el) => ({
			on: el instanceof HTMLInputElement ? (el.indeterminate ? 'mixed' : String(el.checked)) : el.getAttribute('aria-checked'),
			disabled: el.getAttribute('aria-disabled') === 'true' || el.hasAttribute('data-disabled') || el.disabled === true,
		}))
	const v = await read()
	if (v.disabled) return
	if (v.on === null) {
		problems.push(`${what}: has no aria-checked`)
		return
	}
	await root.focus()
	await pause(page)
	if (!(await after(page, problems, what, 'focusing it'))) return
	await page.keyboard.press('Space')
	await pause(page)
	if (!(await after(page, problems, what, 'Space'))) return
	const flipped = (await read()).on
	if (flipped === v.on) problems.push(`${what}: Space doesn't change aria-checked (${v.on})`)
	await page.keyboard.press('Space')
	await pause(page)
	if (!(await after(page, problems, what, 'a second Space'))) return
	if ((await read()).on !== v.on && v.on !== 'mixed') problems.push(`${what}: Space twice doesn't come back to ${v.on}`)
}

async function checkDisclosure(page, root, problems) {
	const what = `disclosure ${await describe(root)}`
	const read = () => root.getAttribute('aria-expanded')
	const v = await read()
	if ((await root.evaluate((el) => el.disabled || el.getAttribute('aria-disabled') === 'true'))) return
	await root.focus()
	await pause(page)
	if (!(await after(page, problems, what, 'focusing it'))) return
	for (const key of ['Enter', 'Space']) {
		const before = await read()
		await page.keyboard.press(key)
		await pause(page, 200)
		if (!(await after(page, problems, what, key))) return
		const now = await read()
		if (now === before) problems.push(`${what}: ${key} doesn't change aria-expanded (${before})`)
		if (now === null) {
			problems.push(`${what}: ${key} took aria-expanded away`)
			return
		}
	}
	if ((await read()) !== v) problems.push(`${what}: Enter then Space doesn't come back to aria-expanded=${v}`)
}

/**
 * One widget against its pattern. `root` is a Playwright locator for the composite (listbox,
 * tablist, …) or the control (combobox, slider, switch, checkbox, disclosure button).
 * @param {import('@playwright/test').Page} page
 * @param {import('@playwright/test').Locator} root
 * @param {Pattern} pattern
 * @returns {Promise<string[]>}
 */
export async function checkPattern(page, root, pattern) {
	const problems = []
	if (pattern in LISTS) await checkList(page, root, pattern, problems)
	else if (pattern === 'combobox') await checkCombobox(page, root, problems)
	else if (pattern === 'slider') await checkSlider(page, root, problems)
	else if (pattern === 'switch' || pattern === 'checkbox') await checkToggle(page, root, pattern, problems)
	else if (pattern === 'disclosure') await checkDisclosure(page, root, problems)
	else problems.push(`no pattern called ${pattern}`)
	return problems
}

const POPUP = '[role="menu"], [role="listbox"], [role="dialog"], [role="alertdialog"], [role="tree"], [role="grid"]'

/**
 * A trigger (aria-haspopup, or a button that opens something): Enter opens its popup with focus
 * inside, the popup is checked (a menu as a list, a dialog for aria-modal and a Tab that stays
 * inside), and Escape closes it with focus back on the trigger.
 * @param {import('@playwright/test').Page} page
 * @param {import('@playwright/test').Locator} trigger
 * @returns {Promise<string[]>}
 */
export async function checkPopup(page, trigger, { key = 'Enter' } = {}) {
	const problems = []
	const what = `trigger ${await describe(trigger)}`
	if (await trigger.evaluate((el) => el.disabled || el.getAttribute('aria-disabled') === 'true')) return problems
	await page.locator(POPUP).evaluateAll((els) => els.forEach((el) => el.setAttribute('data-pattern-before', '')))
	await trigger.focus()
	await page.keyboard.press(key)
	await pause(page, 350)
	if (!(await after(page, problems, what, key))) return problems
	const popup = page.locator(`:is(${POPUP}):not([data-pattern-before]):visible`).last()
	if (!(await popup.count())) {
		const opened = await page.locator('[data-slot$="-content"][data-state="open"]:visible').count()
		problems.push(`${what}: ${key} opens ${opened ? 'something with no role (menu, listbox or dialog)' : 'nothing'}`)
		await page.keyboard.press('Escape')
		await pause(page, 300)
		return problems
	}
	const role = await popup.getAttribute('role')
	const popupWhat = `${role} from ${what}`
	const inside = () => popup.evaluate((el) => el.contains(document.activeElement))
	if ((await trigger.getAttribute('aria-expanded')) !== null && (await trigger.getAttribute('aria-expanded')) !== 'true') problems.push(`${what}: open, but aria-expanded isn't true`)

	if (role === 'menu') {
		if (!(await inside())) problems.push(`${popupWhat}: ${key} opens it without moving focus into it`)
		else await checkList(page, popup, 'menu', problems, { entered: true })
	} else if (role === 'dialog' || role === 'alertdialog') {
		// A popover (its trigger says aria-haspopup="dialog") may be non-modal: Tab may leave it.
		// Any other dialog is modal, and Tab stays inside.
		const modal = (await popup.getAttribute('aria-modal')) === 'true' || (await popup.evaluate((el) => el.matches('dialog:modal')))
		const popover = (await trigger.getAttribute('aria-haspopup')) === 'dialog'
		if (!modal && !popover) problems.push(`${popupWhat}: has no aria-modal="true"`)
		if (!(await popup.evaluate((el) => !!(el.getAttribute('aria-label')?.trim() || (el.getAttribute('aria-labelledby') ?? '').split(/\s+/).some((id) => document.getElementById(id)?.textContent?.trim() || document.getElementById(id)?.getAttribute('aria-label'))))))
			problems.push(`${popupWhat}: has no name (aria-label or aria-labelledby)`)
		if (!(await inside())) problems.push(`${popupWhat}: ${key} opens it without moving focus into it`)
		else if (modal) {
			for (let n = 0; n < 8; n++) {
				await page.keyboard.press('Tab')
				await pause(page, 30)
				if (!(await after(page, problems, popupWhat, 'Tab'))) break
				if (!(await inside())) {
					problems.push(`${popupWhat}: Tab ${n + 1} times leaves it`)
					break
				}
			}
		}
	} else if (role === 'listbox' && !(await inside())) {
		// Focus may be on a combobox (a search field in the popover) that drives the list.
		const driven = await popup.evaluate((list) => {
			const a = document.activeElement
			return !!a && (a.getAttribute('aria-controls') ?? '').split(/\s+/).includes(list.id)
		})
		if (!driven) problems.push(`${popupWhat}: open, but focus is neither in it nor on a combobox that controls it`)
	}

	for (let i = 0; i < 3 && (await popup.isVisible().catch(() => false)); i++) {
		await page.keyboard.press('Escape')
		await pause(page, 300)
	}
	if (await popup.isVisible().catch(() => false)) problems.push(`${popupWhat}: Escape doesn't close it`)
	else {
		const s = await page.evaluate(readState)
		if (s.lost) problems.push(`${popupWhat}: after Escape, focus fell to <body>`)
		else if (!(await trigger.evaluate((el) => el === document.activeElement || el.contains(document.activeElement)))) problems.push(`${popupWhat}: after Escape, focus is on ${s.focus}, not the trigger`)
	}
	await page.locator('[data-pattern-before]').evaluateAll((els) => els.forEach((el) => el.removeAttribute('data-pattern-before')))
	return problems
}

/** checkPattern, throwing one error that lists every problem. */
export async function assertPattern(page, root, pattern) {
	const problems = await checkPattern(page, root, pattern)
	if (problems.length) throw new Error(`${pattern} doesn't follow its pattern:\n- ${problems.join('\n- ')}`)
}
