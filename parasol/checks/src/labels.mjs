/**
 * Label lints over one file's text (lints.mjs runs them):
 *
 *   label-now (rule 94)   a name a person reads says both states ("Toggle captions", "Captions on
 *                         or off", "Show or hide the grid") instead of what the command will do
 *                         now. Read in an object's `label` / `title` / `tooltip` (an action, a menu
 *                         item) unless that object also has a `labelNow`, and in markup: a
 *                         `label` / `aria-label` / `title` attribute, a tooltip attachment's text
 *                         and a button's own text.
 *
 *   label-standard (rule 111)  a name that has a standard form people know ("Hand-placed" for
 *                         Manual, "Fewest first" for Low → High; the list is names.mjs), or a word
 *                         chatbots overuse ("Seamlessly", "Leverage"). Read in every string and
 *                         every run of markup text, since a name can come from anywhere (a
 *                         function's return, a menu's items), but not in comments.
 *
 * Escape, with a reason after the colon: `label-ok:` (label-now) or `name-ok:` (label-standard),
 * on the line or the three lines above.
 */

import { CHATBOT, NAMES } from './names.mjs'

const EXEMPT = [/\.(?:test|spec|stories)\.(?:svelte|ts|js)$/, /(?:^|\/)(?:__tests__|fixtures?|tests|e2e)\//]
const lineAt = (text, offset) => text.slice(0, offset).split('\n').length
const LABEL_OK = /(?:\/\*|<!--|\/\/)\s*label-ok:\s*\S/
/**
 * The words of a name that covers both states. "Toggle" counts as a verb with an object
 * ("Toggle captions"), not alone or as a noun ("Toggle", "Toggle list": a collapsible block).
 */
export const BOTH_STATES = /\btoggle\s+(?!(?:list|block|heading|group|button|switch)s?\b)\w|\bon\s*(?:or|\/)\s*off\b|\b(?:show|hide)\s*(?:or|\/)\s*(?:show|hide)\b/i

/** Strings blanked to spaces (quotes kept), so braces inside them don't count. Keeps offsets. */
const STRING = /'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/g
const maskStrings = (text) => text.replace(STRING, (s) => s[0] + s.slice(1, -1).replace(/[^\n]/g, ' ') + s[s.length - 1])

/** The object literal round `at`: its text from `{` to the matching `}`, or null. */
function objectAround(masked, at) {
	let depth = 0
	let open = -1
	for (let i = at; i >= 0; i--) {
		const c = masked[i]
		if (c === '}') depth++
		else if (c === '{') {
			if (depth === 0) {
				open = i
				break
			}
			depth--
		}
	}
	if (open < 0) return null
	depth = 0
	for (let i = open; i < masked.length; i++) {
		const c = masked[i]
		if (c === '{') depth++
		else if (c === '}' && --depth === 0) return masked.slice(open, i + 1)
	}
	return masked.slice(open)
}

/** An object key whose string a person reads as the thing's name. */
const KEY = /(?:^|[\s{,])(label|title|tooltip)\s*:\s*(?:'((?:\\.|[^'\\\n])*)'|"((?:\\.|[^"\\\n])*)"|`((?:\\.|[^`\\$])*)`)/g
/** Markup that names a control: an attribute, a tooltip attachment, a button's text. */
const ATTR = /\s(label|aria-label|title)=(?:"([^"]*)"|'([^']*)'|\{\s*(?:'([^']*)'|"([^"]*)"|`([^`$]*)`)\s*\})/g
const TIP = /\b(shellTooltip|tip|tooltip)\(\s*(?:'([^']*)'|"([^"]*)"|`([^`$]*)`)/g
const BUTTON_TEXT = /<(button|Button)\b(?:[^>{]|\{[^}]*\})*>([^<{]*)/g

/**
 * Rule 94: an action, menu item or button named for both states. An object with a `labelNow`
 * passes: its readers show the state's name.
 */
export function labelNow(rel, text) {
	if (!/\.(?:svelte|ts|js|html)$/.test(rel) || EXEMPT.some((re) => re.test(rel))) return []
	const lines = text.split('\n')
	const masked = maskStrings(text)
	const found = []
	const seen = new Set()
	const flag = (at, name) => {
		const line = lineAt(text, at)
		if (seen.has(line) || [0, 1, 2, 3].some((back) => LABEL_OK.test(lines[line - 1 - back] ?? ''))) return
		seen.add(line)
		found.push({ line, what: `"${name.trim().slice(0, 60)}" names both states` })
	}
	for (const m of text.matchAll(KEY)) {
		const value = m[2] ?? m[3] ?? m[4]
		if (!BOTH_STATES.test(value)) continue
		const at = m.index + m[0].indexOf(m[1])
		const object = objectAround(masked, at)
		if (object && /\blabelNow\b/.test(object)) continue
		flag(at, value)
	}
	if (/\.(?:svelte|html)$/.test(rel)) {
		const markup = text.replace(/<!--[\s\S]*?-->/g, (s) => s.replace(/[^\n]/g, ' ')).replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/g, (s) => s.replace(/[^\n]/g, ' '))
		for (const m of markup.matchAll(ATTR)) {
			const value = m[2] ?? m[3] ?? m[4] ?? m[5] ?? m[6]
			if (BOTH_STATES.test(value)) flag(m.index + 1, value)
		}
		for (const m of markup.matchAll(BUTTON_TEXT)) if (BOTH_STATES.test(m[2])) flag(m.index + m[0].length - m[2].length + m[2].search(/\S/), m[2])
	}
	for (const m of text.matchAll(TIP)) {
		const value = m[2] ?? m[3] ?? m[4]
		if (BOTH_STATES.test(value)) flag(m.index, value)
	}
	return found
}

const NAME_OK = /(?:\/\*|<!--|\/\/)\s*name-ok:\s*\S/
/** A comment or a string, in source order, so a string's quotes inside a comment don't count. */
const CODE = /\/\*[\s\S]*?\*\/|(?<![:\w])\/\/[^\n]*|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/g
/** Text between tags, outside braces. */
const MARKUP_TEXT = />([^<>{}]+)</g

/** Rule 111: a made-up name for something that has a standard one, or a chatbot word. */
export function labelStandard(rel, text) {
	if (!/\.(?:svelte|ts|js|html)$/.test(rel) || EXEMPT.some((re) => re.test(rel))) return []
	const lines = text.split('\n')
	const found = []
	const seen = new Set()
	const check = (at, value) => {
		const bare = value.trim().replace(/^['"`]|['"`]$/g, '').trim()
		const name = NAMES.find((n) => n.bad.test(n.whole ? bare : value))
		const word = name ? null : CHATBOT.exec(value)?.[0]
		if (!name && !word) return
		const line = lineAt(text, at)
		if (seen.has(line) || [0, 1, 2, 3].some((back) => NAME_OK.test(lines[line - 1 - back] ?? ''))) return
		seen.add(line)
		const said = value.trim().replace(/^['"`]|['"`]$/g, '').slice(0, 60)
		found.push({ line, what: name ? `"${said}": say "${name.use}"` : `"${said}": "${word}" is a chatbot word; say it plainly` })
	}
	// Comments and <style> blocks blanked (offsets kept), so only what a person can read is checked.
	const blank = (s) => s.replace(/[^\n]/g, ' ')
	let body = /\.(?:svelte|html)$/.test(rel) ? text.replace(/<!--[\s\S]*?-->/g, blank).replace(/<style[^>]*>[\s\S]*?<\/style>/g, blank) : text
	for (const m of body.matchAll(CODE)) if (m[0][0] !== '/') check(m.index, m[0])
	if (/\.(?:svelte|html)$/.test(rel)) {
		const markup = body.replace(/<script[^>]*>[\s\S]*?<\/script>/g, blank)
		for (const m of markup.matchAll(MARKUP_TEXT)) if (m[1].trim()) check(m.index + 1 + m[1].search(/\S/), m[1])
	}
	return found
}
