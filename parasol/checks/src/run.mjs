/**
 * Running the checks over a repo: which files, with what settings, against which baseline.
 * The lints themselves are in lints.mjs (source code) and contrast.mjs (colour pairs in CSS).
 *
 * Settings come from `parasol-check.json` at the repo's root; every field is optional:
 *
 *   {
 *     "include": ["src"],          // folders (or globs) to read. Default: the usual source folders that exist.
 *     "exclude": ["src/vendor"],   // left out. node_modules, build output and tests always are.
 *     "kit": true,                 // the repo builds on @parasolui/ui. Default: true when package.json depends on it.
 *     "app": ["src"],              // with "kit": the app's own code, where rule 59 and raw-button apply. Default: everything.
 *     "tokens": ["src/app.css"],   // where colours are defined, so literals there aren't counted. Default: found by looking.
 *     "lints": { "color-literal": "warn", "focus-halo": "off" },   // change a lint's level
 *     "allow": { "no-scrollbar-track": ["src/styles/scrollbars.css"] },   // files a lint leaves alone
 *     "baseline": "parasol-check-baseline.json",
 *     "contrast": { … }            // see contrast.mjs
 *   }
 *
 * The baseline is what the repo had when it started: findings per lint, per file, as counts. A
 * file at or under its count passes; over it, the lint's findings in that file are reported.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { checkContrast } from './contrast.mjs'
import { EXT, LINTS, analyze, givesInputsEllipsis, lintById, stylesScrollbars } from './lints.mjs'

export { LINTS, lintById }
export const CONFIG_FILE = 'parasol-check.json'
export const BASELINE_FILE = 'parasol-check-baseline.json'

const ALWAYS_SKIP_DIR = new Set(['node_modules', 'dist', 'build', 'out', 'coverage', 'target', 'vendor', 'generated', '__fixtures__', '__snapshots__'])
const ALWAYS_SKIP_FILE = [/\.(?:test|spec)\.[tj]s$/, /\.test\.svelte$/, /\.d\.ts$/, /\.min\.(?:js|css)$/, /(?:^|\/)icons\/.*\.json$/]
const USUAL = ['src', 'app', 'lib', 'packages', 'apps', 'desktop-tools']

/** A folder, a file or a glob (`*` within a name, `**` across folders) as a test on a repo path. */
export function matcher(patterns = []) {
	const res = patterns.map((p) => {
		const clean = p.replace(/^\.\//, '').replace(/\/+$/, '')
		if (!/[*?]/.test(clean)) return new RegExp(`^${clean.replace(/[.+^${}()|[\]\\]/g, '\\$&')}(?:/|$)`)
		const body = clean.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\/?/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]').replace(/\u0000/g, '(?:.*/)?')
		return new RegExp(`^${body}(?:/|$)`)
	})
	return (rel) => res.some((re) => re.test(rel))
}

/** A path with its symlinks followed (git reports the real one), or itself when it isn't there. */
const real = (p) => {
	try {
		return realpathSync(p)
	} catch {
		return resolve(p)
	}
}

const readJson = (path) => {
	try {
		return JSON.parse(readFileSync(path, 'utf8'))
	} catch (e) {
		if (e.code === 'ENOENT') return null
		throw new Error(`${path}: ${e.message}`)
	}
}

/** Does this repo build on the kit? Its package.json (or a workspace's) depends on @parasolui/ui. */
function usesKit(root) {
	const has = (pkg) => Boolean(pkg && (pkg.name === '@parasolui/ui' || ['dependencies', 'devDependencies', 'peerDependencies'].some((k) => pkg[k]?.['@parasolui/ui'])))
	if (has(readJson(join(root, 'package.json')))) return true
	for (const group of ['packages', 'apps']) {
		const dir = join(root, group)
		if (!existsSync(dir)) continue
		for (const name of readdirSync(dir)) if (has(readJson(join(dir, name, 'package.json')))) return true
	}
	return false
}

/** The settings for a repo: its parasol-check.json over the defaults. `source` says where they came from. */
export function loadConfig(root, { configPath, baselinePath } = {}) {
	root = real(root)
	const file = configPath ? resolve(configPath) : join(root, CONFIG_FILE)
	const given = readJson(file)
	if (configPath && !given) throw new Error(`${file} doesn't exist`)
	const known = new Set(['include', 'exclude', 'kit', 'app', 'tokens', 'lints', 'allow', 'baseline', 'contrast', '$schema'])
	for (const key of Object.keys(given ?? {})) if (!known.has(key)) throw new Error(`${file}: unknown setting "${key}" (settings: ${[...known].filter((k) => k !== '$schema').join(', ')})`)
	for (const id of [...Object.keys(given?.lints ?? {}), ...Object.keys(given?.allow ?? {})]) if (!lintById.has(id) && id !== 'contrast') throw new Error(`${file}: no lint "${id}" (run parasol-check lints)`)
	for (const [id, level] of Object.entries(given?.lints ?? {})) if (!['off', 'warn', 'error'].includes(level)) throw new Error(`${file}: lints.${id} is "${level}"; use off, warn or error`)
	// The config comes with the repo, and --update-baseline writes this file: it may only name one inside.
	const ownBaseline = join(root, given?.baseline ?? BASELINE_FILE)
	const outside = (path) => relative(root, path).split(sep)[0] === '..' || isAbsolute(relative(root, path))
	const linkedOut = (path) => outside(real(dirname(path))) || (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() && (!existsSync(path) || outside(real(path))))
	if (!baselinePath && (outside(ownBaseline) || linkedOut(ownBaseline))) throw new Error(`${file}: baseline "${given?.baseline ?? BASELINE_FILE}" is outside the repo (--baseline takes a file anywhere)`)
	const include = given?.include ?? USUAL.filter((d) => existsSync(join(root, d)))
	return {
		root,
		source: given ? relative(root, file) || file : 'defaults (no parasol-check.json)',
		include: include.length ? include : ['.'],
		exclude: given?.exclude ?? [],
		kit: given?.kit ?? usesKit(root),
		app: given?.app ?? null,
		tokens: given?.tokens ?? null,
		lints: given?.lints ?? {},
		allow: given?.allow ?? {},
		baselinePath: baselinePath ? resolve(baselinePath) : ownBaseline,
		contrast: given?.contrast ?? null,
	}
}

/** The code files under a folder. A link to a folder isn't followed: it can lead back up, or out of the repo. */
function* walk(root, dir) {
	let names
	try {
		names = readdirSync(dir)
	} catch {
		return
	}
	for (const name of names.sort()) {
		if (name.startsWith('.') && name !== '.') continue
		const path = join(dir, name)
		let stat
		try {
			stat = statSync(path)
		} catch {
			continue
		}
		if (stat.isDirectory()) {
			if (!ALWAYS_SKIP_DIR.has(name) && !lstatSync(path).isSymbolicLink()) yield* walk(root, path)
		} else if (EXT.test(name) && stat.size < 1_500_000) yield relative(root, path).split('\\').join('/')
	}
}

/** Is a repo path one the lints read, under these settings? */
export function inScope(config, rel) {
	if (!EXT.test(rel) || ALWAYS_SKIP_FILE.some((re) => re.test(rel)) || rel.split('/').some((seg) => ALWAYS_SKIP_DIR.has(seg) || (seg.startsWith('.') && seg.length > 1))) return false
	return (config.include.includes('.') || matcher(config.include)(rel)) && !matcher(config.exclude)(rel)
}

/** Every file the lints read. */
export function listFiles(config) {
	const seen = new Set()
	for (const inc of config.include) {
		const base = /[*?]/.test(inc) ? inc.split(/[*?]/)[0].replace(/[^/]*$/, '') || '.' : inc
		const abs = join(config.root, base)
		if (!existsSync(abs)) continue
		if (statSync(abs).isFile()) seen.add(relative(config.root, abs).split('\\').join('/'))
		else for (const rel of walk(config.root, abs)) seen.add(rel)
	}
	return [...seen].filter((rel) => inScope(config, rel)).sort()
}

const COLOUR_VALUE = /^\s*--[\w-]+\s*:\s*(?:#[0-9a-fA-F]{3,8}\b|(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\(|[\d.]+\s+[\d.]+%\s+[\d.]+%)/gm
/** A stylesheet that sets eight or more custom properties to colour literals is where colours are defined. */
export const looksLikeTokens = (rel, text) => /\.(css|scss)$/.test(rel) && (text.match(COLOUR_VALUE)?.length ?? 0) >= 8

/** How the lints see one repo: the options for analyze(), and which files define colours. */
function optionsFor(config, texts) {
	const isApp = config.app ? matcher(config.app) : () => true
	const named = config.tokens ? matcher(config.tokens) : null
	const found = named ? [] : [...texts].filter(([rel, text]) => looksLikeTokens(rel, text)).map(([rel]) => rel)
	const set = new Set(found)
	return { options: { kit: config.kit, isApp, isTokens: named ?? ((rel) => set.has(rel)) }, tokenFiles: named ? config.tokens : found }
}

const levelOf = (config, id) => config.lints[id] ?? lintById.get(id)?.level ?? 'error'

/** The findings in a set of file texts (`rel → text`), with levels applied, `off` and allowed files dropped. */
export function lintTexts(config, texts, options) {
	const allow = Object.fromEntries(Object.entries(config.allow).map(([id, globs]) => [id, matcher(globs)]))
	const findings = []
	for (const [rel, text] of texts) {
		for (const f of analyze(rel, text, options)) {
			const level = levelOf(config, f.lint)
			if (level === 'off' || allow[f.lint]?.(rel)) continue
			findings.push({ file: rel, line: f.line, lint: f.lint, rule: lintById.get(f.lint).rule, level, what: f.what })
		}
	}
	return findings
}

const readTexts = (config, rels) => new Map(rels.filter((rel) => existsSync(join(config.root, rel))).map((rel) => [rel, readFileSync(join(config.root, rel), 'utf8')]))

/** `{ counts: { lint: { file: n } }, contrast: [pair keys] }`, or empty when the repo has none. */
export function loadBaseline(config) {
	const data = readJson(config.baselinePath)
	return { exists: Boolean(data), counts: data?.counts ?? {}, contrast: data?.contrast ?? [] }
}

const countsOf = (findings) => {
	const counts = {}
	for (const f of findings) ((counts[f.lint] ??= {})[f.file] ??= 0), counts[f.lint][f.file]++
	return counts
}
export const pairKey = (f) => `${f.theme}|${f.text}|${f.on}`

const git = (root, args, input) => execFileSync('git', args, { cwd: root, maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'pipe'], input })

/** The files changed since a revision (committed, staged, unstaged and untracked), and each one's text there. */
function changedSince(config, ref) {
	const top = real(git(config.root, ['rev-parse', '--show-toplevel']).toString().trim())
	const prefix = relative(top, config.root).split('\\').join('/')
	const strip = (p) => (prefix ? (p.startsWith(prefix + '/') ? p.slice(prefix.length + 1) : null) : p)
	const tracked = git(config.root, ['diff', '--name-only', '-z', '--no-renames', ref]).toString().split('\0')
	const untracked = git(config.root, ['ls-files', '--others', '--exclude-standard', '-z', '--full-name']).toString().split('\0')
	const rels = [...new Set([...tracked, ...untracked].filter(Boolean).map(strip).filter(Boolean))].filter((rel) => inScope(config, rel))
	const before = new Map()
	for (const rel of rels) {
		try {
			before.set(rel, git(config.root, ['show', `${ref}:${prefix ? prefix + '/' : ''}${rel}`]).toString())
		} catch {
			// New since then: everything in it is new.
		}
	}
	return { rels, before }
}

/** What `now` has that `before` didn't: matched by lint and text, so a line that only moved isn't new. */
function added(before, now) {
	const seen = new Map()
	for (const f of before) seen.set(`${f.file}|${f.lint}|${f.what}`, (seen.get(`${f.file}|${f.lint}|${f.what}`) ?? 0) + 1)
	return now.filter((f) => {
		const k = `${f.file}|${f.lint}|${f.what}`
		if (!seen.get(k)) return true
		seen.set(k, seen.get(k) - 1)
		return false
	})
}

/**
 * Check a repo. Options:
 *   files: only these repo paths.  changed: only what is new since this revision.
 *   only: only these lint ids.     contrast: false to skip the colour pairs.
 * Returns the report (see `report` below for its shape).
 */
export function check(root, opts = {}) {
	const config = opts.config ?? loadConfig(root, opts)
	const all = listFiles(config)
	const subset = opts.files ? opts.files.map((p) => relative(config.root, real(isAbsolute(p) ? p : resolve(p))).split('\\').join('/')).filter((rel) => inScope(config, rel)) : null
	const diff = opts.changed ? changedSince(config, opts.changed) : null
	const rels = diff ? (subset ? diff.rels.filter((rel) => subset.includes(rel)) : diff.rels) : (subset ?? all)
	// Token files are found by looking at the whole tree, whatever subset is checked.
	const texts = readTexts(config, rels)
	const { options, tokenFiles } = optionsFor(config, subset || diff ? readTexts(config, all.filter((r) => /\.(css|scss)$/.test(r))) : texts)
	// Rule 13: does anything in the tree style the scrollbar? Read until one file does.
	options.scrollbarsStyled = [...texts.values()].some(stylesScrollbars) || all.some((rel) => !texts.has(rel) && stylesScrollbars(readFileSync(join(config.root, rel), 'utf8')))
	// Rule 77: does a base rule (or the kit's stylesheet) give every input its ellipsis?
	options.inputsEllipsis = [...texts].some(([rel, text]) => givesInputsEllipsis(rel, text)) || all.some((rel) => !texts.has(rel) && givesInputsEllipsis(rel, readFileSync(join(config.root, rel), 'utf8')))
	let findings = lintTexts(config, texts, options)
	if (opts.only) findings = findings.filter((f) => opts.only.includes(f.lint))
	if (!diff) findings = findings.filter((f) => !lintById.get(f.lint).diff)

	const baseline = loadBaseline(config)
	let failing
	let baselined = 0
	if (diff) {
		const old = lintTexts(config, diff.before, options)
		failing = added(old, findings)
	} else {
		const counts = countsOf(findings)
		failing = findings.filter((f) => counts[f.lint][f.file] > (baseline.counts[f.lint]?.[f.file] ?? 0))
		baselined = findings.length - failing.length
		// Over its count: say so on each, since which of them are the new ones isn't known.
		for (const f of failing) {
			const allowed = baseline.counts[f.lint]?.[f.file] ?? 0
			if (allowed) f.note = `${counts[f.lint][f.file]} in this file, the baseline allows ${allowed}`
		}
	}

	let contrast = null
	if (config.contrast && opts.contrast !== false && !opts.only?.length) {
		const css = [config.contrast.css ?? []].flat()
		if (!css.length) throw new Error(`${config.source}: contrast.css names no files`)
		const files = css.map((rel) => {
			if (!existsSync(join(config.root, rel))) throw new Error(`${config.source}: contrast.css names ${rel}, which doesn't exist`)
			return { rel, text: readFileSync(join(config.root, rel), 'utf8') }
		})
		const result = checkContrast(files, config.contrast)
		const known = new Set(baseline.contrast)
		const bad = result.findings.filter((f) => !f.pass)
		contrast = { themes: result.themes, checked: result.checked, failing: bad.filter((f) => !known.has(pairKey(f))), baselined: bad.filter((f) => known.has(pairKey(f))).length, all: result.findings }
	}

	const errors = failing.filter((f) => f.level === 'error')
	const warnings = failing.filter((f) => f.level === 'warn')
	return {
		root: config.root,
		config: config.source,
		kit: config.kit,
		mode: diff ? `new since ${opts.changed}` : subset ? 'the files named' : 'the whole tree',
		files: rels.length,
		tokenFiles,
		baseline: baseline.exists ? relative(config.root, config.baselinePath) : null,
		baselined,
		errors,
		warnings,
		contrast,
		ok: !errors.length && !(contrast?.failing.length ?? 0),
		// For --update-baseline.
		all: findings,
	}
}

/**
 * Write the baseline from today's findings. An existing one only goes down (a file under its
 * count gets the new count, a fixed file drops out); `raise` sets it to today's counts.
 */
export function updateBaseline(root, opts = {}) {
	const config = opts.config ?? loadConfig(root, opts)
	const report = check(root, { ...opts, config })
	const old = loadBaseline(config)
	const now = countsOf(report.all)
	const fresh = opts.raise || !old.exists
	const counts = {}
	for (const lint of LINTS.map((l) => l.id)) {
		const out = {}
		for (const [rel, n] of Object.entries(fresh ? (now[lint] ?? {}) : (old.counts[lint] ?? {}))) {
			const v = fresh ? n : Math.min(n, now[lint]?.[rel] ?? 0)
			if (v > 0) out[rel] = v
		}
		if (Object.keys(out).length) counts[lint] = Object.fromEntries(Object.entries(out).sort())
	}
	const failingPairs = (report.contrast?.all ?? []).filter((f) => !f.pass).map(pairKey)
	const contrast = fresh ? failingPairs : old.contrast.filter((k) => failingPairs.includes(k))
	const data = { $comment: 'What this repo had when parasol-check started: findings per lint, per file. Counts only go down (parasol-check --update-baseline).', counts, ...(contrast.length ? { contrast: contrast.sort() } : {}) }
	writeFileSync(config.baselinePath, JSON.stringify(data, null, '\t') + '\n')
	const total = Object.values(counts).reduce((a, files) => a + Object.values(files).reduce((x, y) => x + y, 0), 0)
	return { path: config.baselinePath, total, contrast: contrast.length, fresh }
}
