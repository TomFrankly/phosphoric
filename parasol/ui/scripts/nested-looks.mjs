#!/usr/bin/env node
/**
 * npm run looks [-- --check]: writes the stylesheets for looks on part of a page from the ones for a
 * look on <html>. --check writes nothing and exits 1 when one is stale (`npm run check:looks`, in
 * check:design).
 *
 *   look-nested.css                        look.css's rules, each in `@scope`, so an element with
 *                                          data-parasol-look or data-parasol-layout is a look root too
 *   parasol-nested-looks.css               parasol.css with look-nested.css for look.css
 *   parasol-all-themes-nested-looks.css    parasol-all-themes.css with the same
 *
 * What a rule in look.css becomes:
 *
 *   :root { … }                      the base every look root starts from, with every other property a
 *                                    rule for the root sets put back to `initial`, so nothing of an
 *                                    outer look comes through
 *   :root[data-parasol-grain='on']   :scope[data-parasol-grain='on']
 *   :root [data-parasol-tone]        [data-parasol-tone] (a scoped rule is already only inside a root)
 *   :root:is(.parasol-highContrast…)[…]
 *                                    also for a root inside a page in that theme: the class is on <html>
 *
 * A selector that doesn't start with `:root`, or an at-rule other than @media, is an error.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const styles = resolve(fileURLToPath(import.meta.url), '../../styles')
const ROOTS = '[data-parasol-look], [data-parasol-layout]'
const SCOPE = `@scope (:root, ${ROOTS}) to (${ROOTS})`
/** `:where(:scope)` keeps the weight to one attribute; the attribute beside it keeps WebKit from trying the rule on every element. */
const BASE = [':where(:scope):root', ':where(:scope)[data-parasol-look]', ':where(:scope)[data-parasol-layout]']

/** Splits on `sep` outside brackets and strings. @param {string} text @param {string} sep */
export function splitTop(text, sep) {
	/** @type {string[]} */
	const out = []
	let depth = 0
	let quote = ''
	let from = 0
	for (let i = 0; i < text.length; i++) {
		const c = text[i]
		if (quote) {
			if (c === '\\') i++
			else if (c === quote) quote = ''
		} else if (c === '"' || c === "'") quote = c
		else if (c === '(' || c === '[' || c === '{') depth++
		else if (c === ')' || c === ']' || c === '}') depth--
		else if (c === sep && !depth) {
			out.push(text.slice(from, i))
			from = i + 1
		}
	}
	return [...out, text.slice(from)].map((s) => s.trim()).filter(Boolean)
}

/** The blocks of a stylesheet with its comments out: `[what comes before the braces, what is in them]`. @param {string} css */
export function blocks(css) {
	/** @type {[string, string][]} */
	const out = []
	let depth = 0
	let quote = ''
	let from = 0
	let open = 0
	for (let i = 0; i < css.length; i++) {
		const c = css[i]
		if (quote) {
			if (c === '\\') i++
			else if (c === quote) quote = ''
		} else if (c === '"' || c === "'") quote = c
		else if (c === '{' && depth++ === 0) open = i
		else if (c === '}' && --depth === 0) {
			out.push([css.slice(from, open).trim(), css.slice(open + 1, i).trim()])
			from = i + 1
		}
	}
	if (css.slice(from).trim()) throw new Error(`look.css: not a rule: ${css.slice(from).trim().slice(0, 80)}`)
	return out
}

/** @param {string} css */
export const uncomment = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '')

/** A rule for a look root itself: nothing after its first compound. @param {string} selector */
const forRoot = (selector) => splitTop(selector, ' ').length === 1

/** @param {string} selector */
function scoped(selector) {
	if (!/^:root(?![-\w])/.test(selector)) throw new Error(`look.css: a selector has to start with :root: ${selector}`)
	if (selector.startsWith(':root ')) return [selector.slice(6)]
	const own = selector.replaceAll(':root', ':scope')
	const theme = /^:root(:is\(\.parasol-[^)]*\))(\S*)$/.exec(selector)
	return theme ? [`:root${theme[1]} :scope${theme[2]}`, own] : [own]
}

/** @typedef {{ at: string, selectors: string[], body: string }} Rule */

/** look-nested.css, from look.css. @param {string} css */
export function nestedLook(css) {
	const top = blocks(uncomment(css)).flatMap(([head, body]) => {
		if (!head.startsWith('@')) return [{ at: '', selectors: splitTop(head, ','), body }]
		if (!head.startsWith('@media')) throw new Error(`look.css: ${head} isn't something this script knows`)
		return blocks(body).map(([h, b]) => ({ at: head, selectors: splitTop(h, ','), body: b }))
	})
	/** The custom properties some rules set. @param {Rule[]} rules */
	const set = (rules) => new Set(rules.flatMap((r) => splitTop(r.body, ';').map((d) => /^--[\w-]+/.exec(d)?.[0]).filter((p) => p !== undefined)))
	/** @param {Rule} r */
	const isBase = (r) => !r.at && r.selectors.join() === ':root'
	const based = set(top.filter(isBase))
	const reset = [...set(top.filter((r) => !isBase(r) && r.selectors.some(forRoot)))].filter((p) => !based.has(p))
	/** @param {string} at */
	const group = (at) => (at ? `${at} {\n${SCOPE} {` : `${SCOPE} {`)
	/** @type {string[]} */
	const lines = []
	/** @type {string | undefined} */
	let at
	/** @param {string[]} selectors @param {string} body */
	const rule = (selectors, body) => lines.push(`${selectors.join(',\n')} {\n${body}\n}`)
	const close = () => at !== undefined && lines.push(at ? '}\n}' : '}')
	for (const r of top) {
		if (r.at !== at) {
			close()
			at = r.at
			lines.push(group(at))
			if (lines.length === 1) rule(BASE, reset.map((p) => `${p}: initial;`).join('\n'))
		}
		rule(isBase(r) ? BASE : r.selectors.flatMap(scoped), r.body.replace(/\n\s+/g, '\n'))
	}
	close()
	return `/*
  Generated from look.css by \`npm run looks\` (packages/ui/scripts/nested-looks.mjs). Do not edit.

  look.css for a page with looks inside it: an element with data-parasol-look or data-parasol-layout
  is a look root, and every rule reaches from a look root down to the next one, so a shell takes its
  nearest root's look whole, even a flush one. Menus, popovers and dialogs portaled to <body> take
  <html>'s. An app gets it from parasol-nested-looks.css, in place of parasol.css. It is slower than
  look.css in Safari on a long page (WebKit works out each element's scope), so an app whose only look
  is on <html> has no use for it.
*/
/* applyLook reads this to tell that a look on part of the page can show. */
:root {
--parasol-nested-looks: on;
}
${lines.join('\n')}
`
}

/** A whole-kit stylesheet (parasol.css) with look-nested.css for look.css. @param {string} css @param {string} name @returns {string} */
export function nestedBundle(css, name) {
	const line = "@import './look.css';"
	if (css.split(line).length !== 2) throw new Error(`${name}: expected one ${line}`)
	const body = css.slice(css.indexOf('*/\n') + 3)
	return `/*
  Generated from ${name} by \`npm run looks\` (packages/ui/scripts/nested-looks.mjs). Do not edit.

  ${name} for an app that puts a look on part of a page (\`applyLook(look, element)\`, or
  data-parasol-look on an element): import it in place of ${name}. An app whose only look is on
  <html> imports ${name}, which is faster in Safari.

    @import 'tailwindcss';
    @import '@parasolui/ui/styles/${name.replace('.css', '-nested-looks.css')}';
*/
${body.replace(line, "@import './look-nested.css';")}`
}

/** Every generated file and what it should hold. @returns {Record<string, string>} */
export function nestedLookFiles(read = (/** @type {string} */ f) => readFileSync(resolve(styles, f), 'utf8')) {
	return {
		'look-nested.css': nestedLook(read('look.css')),
		...Object.fromEntries(['parasol.css', 'parasol-all-themes.css'].map((f) => [f.replace('.css', '-nested-looks.css'), nestedBundle(read(f), f)])),
	}
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const check = process.argv.includes('--check')
	const stale = []
	for (const [file, want] of Object.entries(nestedLookFiles())) {
		const path = resolve(styles, file)
		let now = ''
		try {
			now = readFileSync(path, 'utf8')
		} catch {
			// Not written yet.
		}
		if (now === want) continue
		if (check) stale.push(file)
		else writeFileSync(path, want)
		if (!check) console.log(`wrote packages/ui/styles/${file}`)
	}
	if (stale.length) {
		console.error(`Out of date: ${stale.join(', ')} (packages/ui/styles). Run \`npm run looks\` and commit what it writes.`)
		process.exit(1)
	}
}
