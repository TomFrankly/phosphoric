/**
 * Contrast for any repo: reads the colour custom properties out of its CSS, per theme, and checks
 * the pairs the repo names (or shadcn's, by its naming). No build of the repo is needed: the CSS
 * is read as text.
 *
 * In parasol-check.json:
 *
 *   "contrast": {
 *     "css": ["src/app.css"],                          // where the custom properties are set
 *     "themes": { "light": ":root", "dark": ".dark" }, // name → the selector that sets it
 *     "preset": "shadcn",                              // --foreground on --background, and so on
 *     "pairs": [{ "text": "--muted-foreground", "on": ["--background", "--card"], "min": 4.5 }]
 *   }
 *
 * A theme's selector can be a class or attribute (`.dark`, `[data-theme="dim"]`) or
 * `@media (prefers-color-scheme: dark)`. The first theme's values are every other theme's
 * starting point, as in the cascade. `on` can stack fills, top first: `--hover@--card` is the
 * hover wash over the card. A translucent fill with nothing under it sits on `page`
 * (default `--background`).
 */
import { contrast, hex, over, parseColor } from './color.mjs'

const blank = (s) => s.replace(/[^\n]/g, ' ')

/** Every custom property declaration in CSS text: `{ name, value, line, selectors, at }`, where `selectors` are the style rules it sits in and `at` the at-rules. */
export function customProperties(css) {
	const text = css.replace(/\/\*[\s\S]*?\*\//g, blank)
	const out = []
	const stack = []
	let buf = ''
	let start = 0
	let paren = 0
	let quote = null
	const flush = (end) => {
		const m = /^\s*(--[\w-]+)\s*:([\s\S]*)$/.exec(buf)
		if (m && stack.length) {
			out.push({
				name: m[1],
				value: m[2].replace(/\s*!important\s*$/, '').trim().replace(/\s+/g, ' '),
				line: text.slice(0, start + buf.search(/\S/)).split('\n').length,
				selectors: stack.filter((p) => !p.startsWith('@')),
				at: stack.filter((p) => p.startsWith('@')),
			})
		}
		buf = ''
		start = end + 1
	}
	for (let i = 0; i < text.length; i++) {
		const c = text[i]
		if (quote) {
			if (c === '\\') buf += text[i++]
			else if (c === quote) quote = null
			buf += text[i] ?? ''
			continue
		}
		if (c === '"' || c === "'") quote = c
		else if (c === '(') paren++
		else if (c === ')') paren--
		if (paren === 0 && c === ';') flush(i)
		else if (paren === 0 && c === '{') {
			stack.push(buf.trim().replace(/\s+/g, ' '))
			buf = ''
			start = i + 1
		} else if (paren === 0 && c === '}') {
			flush(i)
			stack.pop()
		} else buf += c
	}
	return out
}

const norm = (s) => s.trim().replace(/\s+/g, ' ').replace(/\s*([>+~,])\s*/g, '$1')
const BASE = new Set([':root', 'html', ':host', ':root,:host', 'body'])
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Does a declaration belong to a theme's selector? `base`: the theme the others start from. */
function applies(decl, spec, base) {
	const media = decl.at.filter((a) => /^@media\b/.test(a)).map(norm)
	const scheme = media.some((a) => /prefers-color-scheme/.test(a))
	const parts = decl.selectors.flatMap((s) => norm(s).split(','))
	if (spec.startsWith('@media')) {
		const want = norm(spec.replace(/^@media\s*/, '')).replace(/\s+/g, '')
		return media.some((a) => a.replace(/\s+/g, '').includes(want)) && parts.some((p) => BASE.has(p))
	}
	if (scheme) return false
	const inTheme = decl.at.some((a) => /^@theme\b/.test(a))
	const s = norm(spec)
	if (BASE.has(s) || base) {
		if (inTheme && !decl.selectors.length) return true
		if (parts.some((p) => BASE.has(p) || p === s)) return true
		if (BASE.has(s)) return false
	}
	const re = new RegExp(`(?:^|[\\s>+~(:,])${escapeRe(s)}(?:$|[\\s>+~),:.\\[#])`)
	return parts.some((p) => p === s || re.test(p) || (/^[.\[]/.test(s) && new RegExp(`^(?::root|html|body)?${escapeRe(s)}$`).test(p)))
}

/** The themes a CSS file set seems to have, when the config names none: the root, `.dark`, and each `[data-theme=…]`. */
export function guessThemes(decls) {
	const themes = { default: ':root' }
	const parts = new Set(decls.flatMap((d) => d.selectors.flatMap((s) => norm(s).split(','))))
	for (const p of parts) {
		if (/(?:^|[\s(:,])\.dark(?:$|[\s),:])/.test(p) || p === '.dark') themes.dark = '.dark'
		const m = /\[data-theme=["']?([\w-]+)["']?\]/.exec(p)
		if (m) themes[m[1]] = m[0]
	}
	if (decls.some((d) => d.at.some((a) => /prefers-color-scheme:\s*dark/.test(a))) && !themes.dark) themes.dark = '@media (prefers-color-scheme: dark)'
	return themes
}

/** shadcn's pairs, by its naming: each `-foreground` on the fill it is made for. */
const SHADCN = [
	{ text: '--foreground', on: ['--background'] },
	{ text: '--card-foreground', on: ['--card'] },
	{ text: '--popover-foreground', on: ['--popover'] },
	{ text: '--primary-foreground', on: ['--primary'] },
	{ text: '--secondary-foreground', on: ['--secondary'] },
	{ text: '--muted-foreground', on: ['--background', '--card', '--popover', '--muted'] },
	{ text: '--accent-foreground', on: ['--accent'] },
	{ text: '--destructive-foreground', on: ['--destructive'] },
	{ text: '--sidebar-foreground', on: ['--sidebar', '--sidebar-background'] },
	{ text: '--sidebar-primary-foreground', on: ['--sidebar-primary'] },
	{ text: '--sidebar-accent-foreground', on: ['--sidebar-accent'] },
	{ text: '--ring', on: ['--background'], min: 3 },
]
export const PRESETS = { shadcn: SHADCN }

/**
 * Check the pairs. `files`: [{ rel, text }], the CSS that sets the custom properties.
 * Returns `{ themes, checked, findings }`; a finding is one pair in one theme:
 * `{ theme, text, on, min, got, pass, detail, file, line }`.
 */
export function checkContrast(files, config = {}) {
	const decls = files.flatMap((f) => customProperties(f.text).map((d) => ({ ...d, file: f.rel })))
	const themes = config.themes && Object.keys(config.themes).length ? config.themes : guessThemes(decls)
	const names = Object.keys(themes)
	const baseSpec = themes[names[0]]
	const preset = config.preset ? PRESETS[config.preset] : config.pairs ? null : SHADCN
	if (config.preset && !preset) throw new Error(`contrast.preset "${config.preset}" isn't one of: ${Object.keys(PRESETS).join(', ')}`)
	const findings = []

	for (const theme of names) {
		const vars = new Map()
		for (const d of decls) if (applies(d, baseSpec, true)) vars.set(d.name, d)
		if (theme !== names[0]) for (const d of decls) if (applies(d, themes[theme], false)) vars.set(d.name, d)
		const resolve = (value, depth = 0) => {
			if (depth > 24) return null
			let out = ''
			for (let i = 0; i < value.length; ) {
				const at = value.indexOf('var(', i)
				if (at < 0) {
					out += value.slice(i)
					break
				}
				out += value.slice(i, at)
				let j = at + 4
				for (let depthP = 1; j < value.length && depthP; j++) depthP += value[j] === '(' ? 1 : value[j] === ')' ? -1 : 0
				const inner = value.slice(at + 4, j - 1)
				const comma = inner.indexOf(',')
				const name = (comma < 0 ? inner : inner.slice(0, comma)).trim()
				const got = vars.has(name) ? resolve(vars.get(name).value, depth + 1) : comma < 0 ? null : resolve(inner.slice(comma + 1).trim(), depth + 1)
				if (got === null) return null
				out += got
				i = j
			}
			// hsl(222 84% 5%) written as hsl(var(--x)) resolves to itself; so does hsl(var(--x) / 0.5).
			return out
		}
		const colorOf = (name) => {
			const d = vars.get(name)
			if (!d) return undefined
			const text = resolve(d.value)
			return text === null ? null : parseColor(text)
		}
		const pageName = config.page ?? ['--background', '--color-background', '--bg'].find((n) => vars.has(n))
		const page = (pageName && colorOf(pageName)) || null

		const pairs = [...(preset ?? []).filter((p) => vars.has(p.text)).map((p) => ({ ...p, on: p.on.filter((o) => vars.has(o)), preset: true })), ...(config.pairs ?? [])]
		for (const pair of pairs) {
			if (pair.themes && !pair.themes.includes(theme)) continue
			const min = pair.min ?? 4.5
			for (const on of [pair.on].flat()) {
				const where = vars.get(pair.text)
				const finding = { theme, text: pair.text, on, min, got: null, pass: false, detail: '', file: where?.file, line: where?.line }
				const fail = (detail) => findings.push({ ...finding, detail })
				const fg = colorOf(pair.text)
				if (fg === undefined) {
					fail(`${pair.text} isn't set in ${theme}`)
					continue
				}
				if (fg === null) {
					fail(`${pair.text}: its color can't be read (${vars.get(pair.text).value})`)
					continue
				}
				// Fills, bottom first; a translucent one sits on what's under it, or on the page.
				let bg = null
				let bad = null
				for (const layer of on.split('@').reverse()) {
					const c = colorOf(layer.trim())
					if (!c) {
						bad = c === undefined ? `${layer} isn't set in ${theme}` : `${layer}: its color can't be read (${vars.get(layer.trim()).value})`
						break
					}
					const under = bg ?? page
					if (c.a < 1 && !under) {
						bad = `${layer} is translucent and there is no page color under it (set contrast.page)`
						break
					}
					bg = c.a < 1 ? over(c, under) : c
				}
				if (bad) {
					fail(bad)
					continue
				}
				const text = fg.a < 1 ? over(fg, bg) : fg
				const got = contrast(text, bg)
				findings.push({ ...finding, got, pass: got >= min, detail: `${(Math.floor(got * 100) / 100).toFixed(2)} to 1, needs ${min} (${hex(text)} on ${hex(bg)})` })
			}
		}
	}
	return { themes, checked: findings.length, findings }
}
