/**
 * Rule 112: UI text and docs are US English ("Color", not "Colour"). `usSpelling(rel, text)` is the
 * `us-spelling` lint: a British spelling in what a person reads (a string with a space in it, a
 * one-word label that starts with a capital, a run of markup text), with the US word to use.
 *
 * Not read: comments, `<style>`, tests, and a word inside an identifier, a key, a path or a class
 * (`colourOf`, 'colour', `--parasol-grey-2`, `aria-labelledby`, `/favourites/`): a stored key or an API
 * field keeps its spelling, so only the label changes. A real exception (a quoted name, a person's
 * own words) takes a `spelling-ok: <reason>` comment on the line or the three lines above.
 *
 * `toUS(text)` gives the US form of each word the lint knows; `fixSpelling(rel, text)` fixes a file's
 * readable text the way the lint reads it.
 */

/**
 * British stems and their US forms. Each is matched as a whole word, with the endings in `end`.
 * Kept to words with one US spelling, so a fix never needs a person to choose.
 */
const STEMS = [
	// -our → -or
	['colour', 'color', '|s|ed|ing|ful|less|ize|izes|ized|ise|ises|ised|way|ways'],
	['behaviour', 'behavior', '|s|al'],
	['favour', 'favor', '|s|ed|ing|able'],
	['favourite', 'favorite', '|s'],
	['honour', 'honor', '|s|ed|ing'],
	['neighbour', 'neighbor', '|s|ing|hood'],
	['flavour', 'flavor', '|s|ed'],
	['humour', 'humor', ''],
	['labour', 'labor', ''],
	['rumour', 'rumor', '|s'],
	['harbour', 'harbor', '|s'],
	['armour', 'armor', ''],
	['endeavour', 'endeavor', '|s'],
	// -re → -er
	['centre', 'center', '|s'],
	['centred', 'centered', ''],
	['centring', 'centering', ''],
	['theatre', 'theater', '|s'],
	['fibre', 'fiber', '|s'],
	['metre', 'meter', '|s'],
	['litre', 'liter', '|s'],
	// -ce → -se
	['licence', 'license', '|s'],
	['defence', 'defense', '|s'],
	['offence', 'offense', '|s'],
	// doubled l
	['cancelled', 'canceled', ''],
	['cancelling', 'canceling', ''],
	['labelled', 'labeled', ''],
	['labelling', 'labeling', ''],
	['travelled', 'traveled', ''],
	['travelling', 'traveling', ''],
	['modelled', 'modeled', ''],
	['modelling', 'modeling', ''],
	['levelled', 'leveled', ''],
	['signalled', 'signaled', ''],
	['signalling', 'signaling', ''],
	['marshalled', 'marshaled', ''],
	['focussed', 'focused', ''],
	['focussing', 'focusing', ''],
	// others
	['grey', 'gray', '|s|ed|ing|er|est|ish'],
	['catalogue', 'catalog', '|s'],
	['catalogued', 'cataloged', ''],
	['programme', 'program', '|s'],
	['whilst', 'while', ''],
	['amongst', 'among', ''],
	['judgement', 'judgment', '|s'],
	['artefact', 'artifact', '|s'],
	['analyse', 'analyze', '|s|d|r|rs'],
	['analysing', 'analyzing', ''],
	['paralyse', 'paralyze', '|s|d'],
	['enquiry', 'inquiry', ''],
	['enquiries', 'inquiries', ''],
	['fulfil', 'fulfill', '|s'],
	['enrol', 'enroll', '|s'],
	['skilful', 'skillful', '|ly'],
	['aluminium', 'aluminum', ''],
	['sceptical', 'skeptical', '|ly'],
]

/** -ise verbs (and -isation nouns) whose US form is -ize: only these, since advertise, exercise, surprise… are -ise in US English too. */
const ISE = ['organ', 'recogn', 'custom', 'minim', 'maxim', 'initial', 'synchron', 'optim', 'normal', 'serial', 'visual', 'priorit', 'summar', 'categor', 'final', 'real', 'author', 'apolog', 'util', 'standard', 'personal', 'capital', 'memor', 'emphas', 'special', 'sanit', 'random', 'local', 'material', 'critic', 'central', 'modern', 'character', 'colon', 'desensit', 'familiar', 'general', 'harmon', 'hospital', 'ideal', 'industrial', 'internal', 'legal', 'mobil', 'neutral', 'patron', 'polar', 'popular', 'rational', 'sympath', 'symbol', 'vapor', 'digit', 'global', 'stabil', 'equal', 'agon', 'computer', 'deserial', 'parameter', 'virtual', 'italic', 'alphabet', 'trivial', 'factor', 'sensit', 'subsid', 'canonical', 'operational']
	.map((s) => [`${s}ise`, `${s}ize`, '|s|d|r|rs'])
	.concat(['organ', 'recogn', 'custom', 'minim', 'maxim', 'initial', 'synchron', 'optim', 'normal', 'serial', 'visual', 'priorit', 'summar', 'categor', 'final', 'real', 'author', 'standard', 'personal', 'capital', 'special', 'sanit', 'random', 'local', 'material', 'central', 'modern', 'character', 'general', 'internal', 'legal', 'neutral', 'popular', 'symbol', 'digit', 'global', 'stabil', 'equal', 'virtual', 'alphabet', 'deserial', 'parameter'].flatMap((s) => [
		[`${s}ising`, `${s}izing`, ''],
		[`${s}isation`, `${s}ization`, '|s'],
	]))
	// analyse etc. are in STEMS; recognisable, customisable…
	.concat(['recogn', 'custom', 'organ', 'serial', 'visual', 'real', 'normal', 'local', 'final', 'standard'].map((s) => [`${s}isable`, `${s}izable`, '']))

/** Every British word form → its US form, lower case. */
const WORDS = new Map()
for (const [gb, us, ends] of [...STEMS, ...ISE]) for (const e of ends.split('|')) WORDS.set(gb + e, us + e)

const WORD = /[A-Za-z]+/g
/** A word touching one of these is part of a name: an identifier, a key, a path, a class, a CSS variable. */
const JOINED = /[\w\-/@#$&={}]/
const same = (word, us) => (word === word.toUpperCase() && word.length > 1 ? us.toUpperCase() : word[0] === word[0].toUpperCase() ? us[0].toUpperCase() + us.slice(1) : us)

/** The British words in `text` that stand on their own (not in a name), each with its US form. */
export function britishWords(text) {
	const found = []
	for (const m of text.matchAll(WORD)) {
		const us = WORDS.get(m[0].toLowerCase())
		if (!us) continue
		const end = m.index + m[0].length
		const before = text[m.index - 1] ?? ''
		const after = text[end] ?? ''
		// `theme.colour`, `colour.ts`, `grey:hover` are names; "the colour." and "Colour: red" are words.
		if (JOINED.test(before) || /[.:]/.test(before) || JOINED.test(after) || (/[.:]/.test(after) && /\w/.test(text[end + 1] ?? ''))) continue
		found.push({ at: m.index, word: m[0], us: same(m[0], us) })
	}
	return found
}

/** `text` with each standalone British word in its US form. */
export function toUS(text) {
	let out = ''
	let last = 0
	for (const f of britishWords(text)) {
		out += text.slice(last, f.at) + f.us
		last = f.at + f.word.length
	}
	return out + text.slice(last)
}

const EXEMPT = [/\.(?:test|spec|stories)\.(?:svelte|ts|js|mjs)$/, /(?:^|\/)(?:__tests__|fixtures?|tests|e2e)\//]
const SPELLING_OK = /(?:\/\*|<!--|\/\/)\s*spelling-ok:\s*\S/
/** A comment or a string, in source order, so a string's quotes inside a comment don't count. */
const CODE = /\/\*[\s\S]*?\*\/|(?<![:\w])\/\/[^\n]*|(?<=(?:^|[=(,:!&|?{};[]|\breturn)\s*)\/(?![/*])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[a-z]*|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/g
/** Text between tags, outside braces. */
const MARKUP_TEXT = />([^<>{}]+)</g
const lineAt = (text, offset) => text.slice(0, offset).split('\n').length

/**
 * Is this string something a person reads? Words with a space between them, or one word that starts
 * with a capital ("Colour"). Not a lone lower-case word ('colour': a key), a CSS value or a selector.
 */
function readable(inner) {
	const t = inner.trim()
	if (!t) return false
	if (/^[\w-]+$/.test(t)) return /^[A-Z][a-z]/.test(t)
	if (!/\s/.test(t)) return false
	// A class list, a CSS declaration or value ("1px solid grey", "color: grey"), SQL or a selector.
	if (/^[\w\-:/[\]().%#!]+(?:\s+[\w\-:/[\]().%#!]+)*$/.test(t) && !/[A-Z]/.test(t) && /[-:]|\d/.test(t)) return false
	// Only declarations (`color: grey; border: 0`), so a sentence with a colon and a semicolon still counts.
	// No `\s*` after the colon: `[^;:]+` takes the spaces, and two ways to match them backtrack
	// exponentially on a long list of blank values (a whole page's colors took 30 seconds).
	if (/^(?:[\w-]+\s*:[^;:]+;\s*)*[\w-]+\s*:[^;:]+;?$/.test(t)) return false
	if (/\b(?:SELECT|UPDATE|INSERT|WHERE|FROM)\b/.test(t)) return false
	return true
}

/**
 * The stretches of a file a person reads, as `{ from, to }` offsets: the inside of each readable
 * string (a template's `${…}` parts blanked) and each run of markup text. Comments, `<style>`,
 * `<script>` in markup and the code itself are left out.
 */
function readSpans(rel, text) {
	const spans = []
	const blank = (s) => s.replace(/[^\n]/g, ' ')
	const markupFile = /\.(?:svelte|html)$/.test(rel)
	const body = markupFile ? text.replace(/<!--[\s\S]*?-->/g, blank).replace(/<style[^>]*>[\s\S]*?<\/style>/g, blank) : text
	// Comments and regex literals start with a slash: neither is read.
	for (const m of body.matchAll(CODE)) {
		if (m[0][0] === '/') continue
		let inner = m[0].slice(1, -1)
		// A template's ${…} parts are code.
		if (m[0][0] === '`') inner = inner.replace(/\$\{[^}]*\}/g, blank)
		if (readable(inner)) spans.push({ from: m.index + 1, text: inner, quoted: m[0] })
	}
	if (markupFile) {
		const markup = body.replace(/<script[^>]*>[\s\S]*?<\/script>/g, blank)
		for (const m of markup.matchAll(MARKUP_TEXT)) if (m[1].trim()) spans.push({ from: m.index + 1, text: m[1], quoted: m[1] })
	}
	return spans
}

const skipped = (rel) => !/\.(?:svelte|ts|js|mjs|html)$/.test(rel) || /\.d\.ts$/.test(rel)

/** Rule 112: a British spelling in UI text. */
export function usSpelling(rel, text) {
	if (skipped(rel) || EXEMPT.some((re) => re.test(rel))) return []
	const lines = text.split('\n')
	const found = []
	const seen = new Set()
	for (const span of readSpans(rel, text)) {
		const words = britishWords(span.text)
		if (!words.length) continue
		const line = lineAt(text, span.from + words[0].at)
		if (seen.has(line) || [0, 1, 2, 3].some((back) => SPELLING_OK.test(lines[line - 1 - back] ?? ''))) continue
		seen.add(line)
		const said = [...new Set(words.map((w) => `"${w.word}" → "${w.us}"`))].join(', ')
		found.push({ line, what: `${said} in "${span.quoted.trim().slice(0, 50)}"` })
	}
	return found
}

/**
 * `text` with every British spelling the lint would flag put in its US form (tests included, so a
 * test that reads a label changes with it). Lines under a `spelling-ok:` comment are left.
 */
export function fixSpelling(rel, text) {
	if (skipped(rel) || !britishWords(text).length) return text
	const lines = text.split('\n')
	const starts = [0]
	for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) starts.push(i + 1)
	const lineOf = (at) => {
		let lo = 0
		let hi = starts.length - 1
		while (lo < hi) {
			const mid = (lo + hi + 1) >> 1
			if (starts[mid] <= at) lo = mid
			else hi = mid - 1
		}
		return lo + 1
	}
	const edits = []
	for (const span of readSpans(rel, text))
		for (const w of britishWords(span.text)) {
			const at = span.from + w.at
			const line = lineOf(at)
			if ([0, 1, 2, 3].some((back) => SPELLING_OK.test(lines[line - 1 - back] ?? ''))) continue
			edits.push({ at, length: w.word.length, us: w.us })
		}
	edits.sort((a, b) => b.at - a.at)
	let out = text
	for (const e of edits) out = out.slice(0, e.at) + e.us + out.slice(e.at + e.length)
	return out
}
