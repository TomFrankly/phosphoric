/**
 * Layout lints over one file's text (lints.mjs runs them):
 *
 *   locked-root (rule 95)   an app's root stylesheet fills the window but lets the page scroll or
 *                           rubber-band: no `overscroll-behavior: none`, or no `overflow: hidden`.
 *   toolbar-fit (rule 58)   a bar holding a segmented switcher and other controls with nothing that
 *                           measures it (fitBar, a ResizeObserver, a container query), so it clips
 *                           or wraps at some width. The kit's PageHeader and ListToolbar measure
 *                           themselves: a switcher inside one is fine.
 *
 * Escapes, with a reason after the colon: `root-ok:` (the page is meant to scroll: a document
 * site) and `fit-ok:` (the bar can't run out of room), anywhere in the file.
 */

const EXEMPT = [/\.(?:test|spec)\.(?:svelte|ts|js)$/, /(?:^|\/)(?:__tests__|fixtures?|tests|e2e)\//]
const lineAt = (text, offset) => text.slice(0, offset).split('\n').length
/** Keeps the newlines, so line numbers still hold. */
const blank = (s) => s.replace(/[^\n]/g, ' ')

// ── The window never scrolls (rule 95) ────────────────────────────────────────────────────────
const ROOT_OK = /(?:\/\*|<!--|\/\/)\s*root-ok:\s*\S/
/** A selector naming html or body itself (also inside :global(…)), not `.body` or `html.dark .x`. */
const ROOT_SELECTOR = /(?:^|[\s,(])(?:html|body)(?=\s*(?:$|[,){]))/
const FILLS = /(?:^|[;{\s])(?:height|min-height)\s*:\s*(?:100%|100d?vh|100svh|100lvh)/
const LOCKED = /(?:^|[;{\s])overflow(?:-y)?\s*:\s*(?:hidden|clip)\b/
const NO_BOUNCE = /(?:^|[;{\s])overscroll-behavior(?:-[xy])?\s*:\s*none\b/

/** The css in a file: a stylesheet whole, or a component's / page's <style> blocks. */
function styleOf(rel, text) {
	if (/\.(?:css|scss)$/.test(rel)) return [{ css: text, at: 0 }]
	if (/\.(?:svelte|html)$/.test(rel)) return [...text.matchAll(/(<style[^>]*>)([\s\S]*?)<\/style>/g)].map((m) => ({ css: m[2], at: m.index + m[1].length }))
	return []
}

/**
 * Rule 95: a root rule (html / body) that makes the page fill the window (height 100% / 100vh /
 * 100dvh) is an app's root, so the file must also stop the page bouncing and scrolling.
 */
export function lockedRoot(rel, text) {
	if (EXEMPT.some((re) => re.test(rel)) || ROOT_OK.test(text)) return []
	const found = []
	for (const { css, at } of styleOf(rel, text)) {
		const body = css.replace(/\/\*[\s\S]*?\*\//g, blank)
		const roots = [...body.matchAll(/(?<![^{}@;])([^{}@;]+)\{([^{}]*)\}/g)].filter((m) => ROOT_SELECTOR.test(m[1].trim()))
		const fill = roots.find((m) => FILLS.test(m[2]))
		if (!fill) continue
		const decls = roots.map((m) => m[2]).join(';')
		const missing = [!NO_BOUNCE.test(decls) && 'overscroll-behavior: none', !LOCKED.test(decls) && 'overflow: hidden'].filter(Boolean)
		if (!missing.length) continue
		found.push({ line: lineAt(text, at + fill.index + fill[0].search(/\S/)), what: `${fill[1].trim().replace(/\s+/g, ' ').slice(0, 40)} fills the window without ${missing.join(' or ')}` })
	}
	return found
}

// ── Toolbars step down (rule 58) ──────────────────────────────────────────────────────────────
const FIT_OK = /(?:\/\*|<!--|\/\/)\s*fit-ok:\s*\S/
/** Something in the file measures a bar: fitBar, a ResizeObserver, a bound width, a container query. */
const MEASURES = /\bfitBar\b|\bResizeObserver\b|\bbind:(?:client|offset)Width\b|@container\b|container-type\s*:|\bcontainer\s*:\s*[\w-]/
const SWITCHER = /^<(?:SegmentedControl|ToggleGroup(?:\.Root)?)(?![\w.])/
/** The kit's bars that fit themselves with fitBar: what sits in them is measured. */
const MEASURED_BAR = /^<(?:PageHeader|ListToolbar)(?![\w.])/
const CONTROL = /^<(?:SegmentedControl|ToggleGroup(?:\.Root)?|Button|button|SearchField|ListSearch|Input|input|select|Select\.Root|MenuButton|PanelButton|DropdownMenu\.Trigger|Combobox)(?![\w.])/
const VOID = /^(?:area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)$/i
/** A bar by its name or role: a toolbar, a header, a bar of actions. */
const BAR_CLASS = /\bclass(?:Name)?=["'{][^"'}]*?(?<=["'{\s-])(?:[\w-]*tool-?bar|[\w-]*bar|[\w-]*header|[\w-]*head|controls|actions)(?=[\s"'}]|$)/
/** A one-line row of controls: flex, centred across, and neither a column nor allowed to wrap. */
const ROW_CLASS = /\bclass=["'{](?=[^"'}]*(?:^|[\s"'{])(?:inline-)?flex(?=[\s"'}]))(?=[^"'}]*\bitems-center\b)(?![^"'}]*\bflex-(?:col|wrap)\b)/

/** Every tag, opening or closing, in order: `{ tag, at, close }`. Attribute values and `{…}` may hold `>`. */
function* tags(text) {
	for (let i = text.indexOf('<'); i >= 0; i = text.indexOf('<', i + 1)) {
		const close = text[i + 1] === '/'
		if (!/[a-zA-Z]/.test(text[i + (close ? 2 : 1)] ?? '')) continue
		let depth = 0
		let quote = null
		let j = i + 1
		for (; j < text.length; j++) {
			const c = text[j]
			if (quote) {
				if (c === quote) quote = null
			} else if (c === '"' || c === "'" || c === '`') quote = c
			else if (c === '{') depth++
			else if (c === '}') depth--
			else if (c === '>' && depth === 0) break
		}
		yield { tag: text.slice(i, j + 1), at: i, close }
		i = j
	}
}

/**
 * Rule 58: a segmented switcher in a bar (an element named or roled as one, or a flex row) that
 * also holds other controls, in a file where nothing measures the bar.
 */
export function toolbarFit(rel, text) {
	if (!rel.endsWith('.svelte') || EXEMPT.some((re) => re.test(rel))) return []
	if (FIT_OK.test(text) || MEASURES.test(text)) return []
	const markup = text.replace(/<!--[\s\S]*?-->/g, blank).replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/g, blank)
	if (!/<(?:SegmentedControl|ToggleGroup)\b/.test(markup)) return []
	/** Open elements: what each holds so far. */
	const stack = []
	const found = []
	// The nearest bar round a switcher answers for it: flagged when it holds other controls too.
	const settle = (el) => {
		const parent = stack[stack.length - 1]
		if (MEASURED_BAR.test(el.tag)) {
			el.switchers = []
			el.controls = 0
		}
		const bar = /\brole=["']toolbar["']/.test(el.tag) || BAR_CLASS.test(el.tag) || ROW_CLASS.test(el.tag)
		if (bar && el.switchers.length) {
			if (el.controls >= 2) found.push({ line: lineAt(text, el.switchers[0]), what: `a switcher in a bar of ${el.controls} controls (${el.tag.split('\n')[0].trim().slice(0, 50)}) with nothing measuring the bar` })
			el.switchers = []
		}
		if (parent) {
			parent.controls += el.controls
			parent.switchers.push(...el.switchers)
		}
	}
	for (const { tag, at, close } of tags(markup)) {
		const name = tag.match(/^<\/?([\w.:-]+)/)?.[1] ?? ''
		if (close) {
			const i = stack.findLastIndex((el) => el.name === name)
			if (i < 0) continue
			while (stack.length > i) settle(stack.pop())
			continue
		}
		const top = stack[stack.length - 1]
		if (top && CONTROL.test(tag)) {
			top.controls++
			if (SWITCHER.test(tag)) top.switchers.push(at)
		}
		if (/\/>$/.test(tag) || VOID.test(name)) continue
		stack.push({ name, tag, controls: 0, switchers: [] })
	}
	while (stack.length) settle(stack.pop())
	return found
}
