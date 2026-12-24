/**
 * Text field heights (rule 113), over one file's text (lints.mjs runs it):
 *
 *   field-height   a field a person types into is given a thin height: `--parasol-control-h-sm` or
 *                  `-xs` (or the button / input tokens of those sizes), a raw length under 32px,
 *                  or a Tailwind `h-5` / `h-6` / `h-7` / `h-[24px]`.
 *
 * A field is an `<input>` of a text kind, a kit field (`Input`, `SearchField`,
 * `TimeField`, `NumberField`, `TextInput`, `Select.Trigger`, `Combobox`), a class one of them
 * carries in the same file (`<Input class="field">` makes `.field` one), `[data-slot=input]`, or
 * a selector whose own class is named like a field (`.field`, `.key-input`, `.parasol-time-field`,
 * `.search`). Only the selector's last part counts, so `.fields .label` is not a field.
 *
 * Escape, with a reason after the colon: `field-ok:` on the line, the selector's line, or the
 * three lines above either (a field that edits in place in a dense row, a deliberate example).
 */

const EXEMPT = [/\.(?:test|spec)\.(?:svelte|ts|js)$/, /(?:^|\/)(?:__tests__|fixtures?|tests|e2e)\//]
const FIELD_OK = /(?:\/\*|<!--|\/\/)\s*field-ok:\s*\S/
/** The smallest a text field may be, in px. */
export const MIN_FIELD_PX = 32

const lineAt = (text, offset) => text.slice(0, offset).split('\n').length
/** Keeps the newlines, so line numbers still hold. */
const blank = (s) => s.replace(/[^\n]/g, ' ')
const brief = (s, n = 80) => s.trim().replace(/\s+/g, ' ').slice(0, n)

/** Kit parts (and the native input) a person types into. */
const FIELD_TAG = /<(Input|SearchField|TimeField|NumberField|TextInput|Select\.Trigger|Combobox(?:\.Input|\.Trigger)?|input)(?=[\s/>])/g
/** `<input>` types that aren't typed into. */
const NOT_TEXT_TYPE = /\stype\s*=\s*["']?(?:checkbox|radio|range|color|file|hidden|submit|button|reset|image)\b/
/** Tokens that make a field thin. */
const THIN_TOKEN = /var\(\s*--parasol-(?:control-h-(?:xs|sm)|button-h-(?:xs|sm)|input-h-xs)\s*[,)]/
/** Tailwind heights under 32px: h-5 (20), h-6 (24), h-7 (28), and arbitrary ones. */
const TW_HEIGHT = /(?:^|[\s"'`])(?:[\w-]+:)*h-(?:(\d+(?:\.\d+)?)|\[([^\]\s]+)\])(?![\w-])/g
/** A class named like a field: `.field`, `.api-input`, `.parasol-time-field`, `.search`. Not `.fields`. */
const FIELD_CLASS_NAME = /^(?:[\w-]*[-_])?(?:field|input|search)$/i
const HEIGHT_DECL = /(?:^|[;{\s])(height|block-size)\s*:\s*([^;{}]+)/g

/** px of a plain length (`24px`, `1.5rem`), or null. */
function lengthPx(v) {
	const m = /^([\d.]+)(px|rem)$/.exec(v.trim().replace(/\s*!important$/, ''))
	return m ? (m[2] === 'rem' ? Number(m[1]) * 16 : Number(m[1])) : null
}

/** Why a height value is thin, or null when it isn't (or can't be told). */
export function thinHeight(value) {
	const v = value.trim()
	if (THIN_TOKEN.test(v)) return v.match(/--parasol-[\w-]+/)[0]
	const px = lengthPx(v)
	return px != null && px > 0 && px < MIN_FIELD_PX ? `${Math.round(px * 100) / 100}px` : null
}

/** The text of a tag from `<` to its closing `>`, skipping `{…}` expressions. */
function tagText(text, from) {
	let depth = 0
	let quote = ''
	for (let i = from + 1; i < text.length; i++) {
		const c = text[i]
		if (quote) {
			if (c === quote) quote = ''
		} else if (c === '{') depth++
		else if (c === '}') depth--
		else if (depth === 0 && (c === '"' || c === "'")) quote = c
		else if (depth === 0 && c === '>') return text.slice(from, i + 1)
	}
	return text.slice(from)
}

/** The static class names in a tag: `class="a b"`, and the string literals in `class={…}`. */
function tagClasses(tag) {
	const out = []
	const attr = /\sclass\s*=\s*(?:"([^"]*)"|'([^']*)'|\{([^}]*)\})/.exec(tag)
	if (!attr) return out
	const add = (s) => out.push(...s.split(/\s+/).filter((c) => /^[\w-]+$/.test(c)))
	if (attr[3] != null) for (const m of attr[3].matchAll(/["'`]([^"'`]*)["'`]/g)) add(m[1])
	else add(attr[1] ?? attr[2])
	return out
}

/** The css in a file: a stylesheet whole, or a component's / page's <style> blocks. */
function styleOf(rel, text) {
	if (/\.(?:css|scss)$/.test(rel)) return [{ css: text, at: 0 }]
	if (/\.(?:svelte|html)$/.test(rel)) return [...text.matchAll(/(<style[^>]*>)([\s\S]*?)<\/style>/g)].map((m) => ({ css: m[2], at: m.index + m[1].length }))
	return []
}

/** Does a selector's last part (its subject) name a field? */
function subjectIsField(selector, fieldClasses) {
	return selector.split(',').some((one) => {
		const plain = one.replace(/:global\(([^()]*)\)/g, '$1').replace(/:(?:not|is|where|has)\((?:[^()]|\([^()]*\))*\)/g, '').trim()
		const subject = plain.split(/[\s>+~]+/).filter(Boolean).pop() ?? ''
		if (/^input(?![\w-])/.test(subject) && !/type\s*=\s*["']?(?:checkbox|radio|range|color|file|hidden|submit|button|reset|image)/.test(subject)) return true
		if (/\[data-slot\s*=\s*["']?(?:input|select-trigger)["']?\]/.test(subject)) return true
		return [...subject.matchAll(/\.([\w-]+)/g)].some((m) => fieldClasses.has(m[1]) || FIELD_CLASS_NAME.test(m[1]))
	})
}

/**
 * Rule 113: text fields given a thin height, `{ line, what }`. Reads the file's markup (a field's
 * Tailwind height or inline style) and its CSS (a rule whose subject is a field).
 */
export function thinFields(rel, text) {
	if (!/\.(?:svelte|html|css|scss)$/.test(rel) || EXEMPT.some((re) => re.test(rel))) return []
	const lines = text.split('\n')
	const escaped = (...at) => at.some((line) => [0, 1, 2, 3].some((back) => FIELD_OK.test(lines[line - 1 - back] ?? '')))
	const found = []
	const fieldClasses = new Set()

	if (/\.(?:svelte|html)$/.test(rel)) {
		const markup = text.replace(/<style[^>]*>[\s\S]*?<\/style>/g, blank).replace(/<script[^>]*>[\s\S]*?<\/script>/g, blank).replace(/<!--[\s\S]*?-->/g, blank)
		for (const m of markup.matchAll(FIELD_TAG)) {
			const tag = tagText(markup, m.index)
			if (m[1] === 'input' && NOT_TEXT_TYPE.test(tag)) continue
			for (const c of tagClasses(tag)) fieldClasses.add(c)
			const line = lineAt(text, m.index)
			const flag = (why) => {
				if (!escaped(line)) found.push({ line, what: `<${m[1]}> ${why}` })
			}
			const cls = /\sclass\s*=\s*(?:"([^"]*)"|'([^']*)'|\{([^}]*)\})/.exec(tag)
			if (cls) {
				for (const h of (cls[1] ?? cls[2] ?? cls[3]).matchAll(TW_HEIGHT)) {
					const px = h[1] != null ? Number(h[1]) * 4 : lengthPx(h[2]) ?? (THIN_TOKEN.test(h[2].replace(/_/g, ' ')) ? 0 : null)
					if (px != null && px < MIN_FIELD_PX) flag(`is ${h[0].trim()} (${px ? `${px}px` : h[2]})`)
				}
			}
			const style = /\sstyle\s*=\s*"([^"]*)"/.exec(tag)
			if (style) for (const d of style[1].matchAll(HEIGHT_DECL)) {
				const why = thinHeight(d[2])
				if (why) flag(`has ${d[1]}: ${brief(d[2], 50)} (${why})`)
			}
			const directive = /\sstyle:(height|block-size)\s*=\s*"([^"]*)"/.exec(tag)
			if (directive) {
				const why = thinHeight(directive[2])
				if (why) flag(`has ${directive[1]}: ${brief(directive[2], 50)} (${why})`)
			}
		}
	}

	for (const { css, at } of styleOf(rel, text)) {
		const plain = css.replace(/\/\*[\s\S]*?\*\//g, blank)
		for (const r of plain.matchAll(/(?<![^{}@;])([^{}@;]+)\{([^{}]*)\}/g)) {
			if (!subjectIsField(r[1], fieldClasses)) continue
			const selLine = lineAt(text, at + r.index + r[0].search(/\S/))
			const bodyAt = at + r.index + r[1].length + 1
			for (const d of r[2].matchAll(HEIGHT_DECL)) {
				const why = thinHeight(d[2])
				if (!why) continue
				const line = lineAt(text, bodyAt + d.index + d[0].search(/[a-z]/))
				if (escaped(line, selLine)) continue
				found.push({ line, what: `${brief(r[1], 50)} { ${d[1]}: ${brief(d[2], 50)} } (${why})` })
			}
		}
	}
	return found.sort((a, b) => a.line - b.line)
}
