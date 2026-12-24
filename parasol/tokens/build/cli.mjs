#!/usr/bin/env node
/**
 * npm run tokens (or tokens:build) [-- --in <dir>] [--out <dir>] [--check] [--report <theme>]
 *
 * First, each theme seed (<in>/themes/<id>.json) is generated into semantic/color.<id>.json and
 * elevation.<id>.json (build/theme; docs/authoring/adding-a-theme.md). --check counts those as
 * outputs too. --report <theme> also prints what the generator did for that seed: filled hues,
 * solver moves, overrides and every floor with the contrast it got (`npm run theme:report -- synthwave`).
 *
 * The thin Node entry around the generator (index.ts): reads <in>/resolver.json, the files it
 * names and <in>/aliases.json (and <in>/effects.json with the CSS it names), and writes the outputs
 * (index.ts OUTPUT_FILES, plus EFFECT_FILES when there is an effects.json, HUE_FILES for a hues.json and
 * VIEWPORT_FILES for a viewport.json) to <out>. --check writes nothing and
 * exits 1 when <out> is stale: `npm run tokens:check`, the first step of
 * `npm run check:design`, so candidate builds (e2e/candidate.mjs) refuse stale output.
 * Defaults: --in packages/tokens/tokens, --out packages/tokens/generated.
 *
 * The only file in packages/tokens allowed Node built-ins: boundary.test.ts (R1) names it. The
 * core is TS, so this bundles it with esbuild in memory rather than needing a TS loader.
 */
import { build } from 'esbuild'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const pkg = resolve(here, '..')

function args(argv) {
	const out = { in: join(pkg, 'tokens'), out: join(pkg, 'generated'), check: false, report: undefined }
	for (let i = 0; i < argv.length; i++) {
		const a = argv[i]
		if (a === '--check') out.check = true
		else if (a === '--report') out.report = argv[++i]
		else if (a === '--in' || a === '--out') out[a.slice(2)] = resolve(argv[++i] ?? '')
		else throw new Error(`unknown argument ${a} (use --in <dir>, --out <dir>, --check, --report <theme>)`)
	}
	return out
}

async function loadGenerator() {
	const result = await build({ entryPoints: [join(here, 'index.ts')], bundle: true, write: false, format: 'esm', platform: 'neutral', logLevel: 'silent' })
	return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`)
}

const readJson = (path) => {
	try {
		return JSON.parse(readFileSync(path, 'utf8'))
	} catch (e) {
		throw new Error(`${relative(process.cwd(), path)}: ${e.message}`)
	}
}

async function main() {
	const opts = args(process.argv.slice(2))
	const show = (p) => relative(process.cwd(), p) || '.'
	const resolverPath = join(opts.in, 'resolver.json')
	if (!existsSync(resolverPath)) throw new Error(`${show(resolverPath)} doesn't exist: the token sources need a resolver (see packages/tokens/build/README.md)`)

	const gen = await loadGenerator()
	const resolver = readJson(resolverPath)
	// Seeded themes first: their generated files are what the resolver reads.
	const themesDir = join(opts.in, 'themes')
	const seeds = existsSync(themesDir)
		? Object.fromEntries(readdirSync(themesDir).filter((f) => f.endsWith('.json')).sort().map((f) => [`themes/${f}`, readJson(join(themesDir, f))]))
		: {}
	const seeded = gen.generateSeededThemes(seeds, (ref) => readJson(join(opts.in, ref)), resolver)
	const stale = []
	for (const [ref, text] of Object.entries(seeded.files)) {
		const path = join(opts.in, ref)
		if ((existsSync(path) ? readFileSync(path, 'utf8') : undefined) === text) continue
		stale.push(show(path))
		if (!opts.check) writeFileSync(path, text)
	}
	if (opts.report) {
		const theme = seeded.themes[opts.report]
		if (!theme) throw new Error(`--report ${opts.report}: no seed themes/${opts.report}.json (seeded: ${Object.keys(seeded.themes).join(', ') || 'none'})`)
		printReport(theme.report)
	}
	const files = Object.fromEntries(gen.resolverFiles(resolver).map((ref) => [ref, seeded.files[ref] !== undefined ? JSON.parse(seeded.files[ref]) : readJson(join(opts.in, ref))]))
	const aliasesPath = join(opts.in, 'aliases.json')
	const aliases = existsSync(aliasesPath) ? readJson(aliasesPath) : undefined
	const { set, files: tokenOutputs, themeFiles } = gen.buildTokens({ resolver, files, aliases })
	// Theme effects (effects.ts): the registry, the CSS files it names and the themes' offers.
	const effectsPath = join(opts.in, 'effects.json')
	let outputs = { ...tokenOutputs, ...themeFiles }
	let effectCount = 0
	if (existsSync(effectsPath)) {
		const doc = readJson(effectsPath)
		const css = Object.fromEntries(gen.effectCssFiles(doc).map((ref) => [ref, readFileSync(join(opts.in, ref), 'utf8')]))
		const built = gen.buildEffects({ resolver, effects: doc, css })
		outputs = { ...outputs, ...built.files }
		effectCount = built.set.effects.length
	}
	// Categorical hues and the viewport size classes (hues.ts).
	const huesPath = join(opts.in, 'hues.json')
	if (existsSync(huesPath)) {
		const hues = readJson(huesPath)
		outputs = { ...outputs, ...gen.buildHues(hues, resolver) }
		// Each per-theme file carries its theme's hues after its tokens (base.css the base themes').
		for (const [name, css] of Object.entries(gen.emitHuesThemeParts(hues, resolver))) outputs[name] = `${outputs[name]}\n${css}`
	}
	const viewportPath = join(opts.in, 'viewport.json')
	if (existsSync(viewportPath)) outputs = { ...outputs, 'viewport.ts': gen.emitViewportTs(readJson(viewportPath)) }

	for (const [name, text] of Object.entries(outputs)) {
		const path = join(opts.out, name)
		const current = existsSync(path) ? readFileSync(path, 'utf8') : undefined
		if (current === text) continue
		stale.push(show(path))
		if (!opts.check) {
			mkdirSync(dirname(path), { recursive: true })
			writeFileSync(path, text)
		}
	}
	// A theme file the build no longer writes (a theme now in base.css, or one removed) would still load: take it out.
	const sheetsDir = join(opts.out, 'themes')
	for (const f of existsSync(sheetsDir) ? readdirSync(sheetsDir) : []) {
		if (!f.endsWith('.css') || `themes/${f}` in outputs) continue
		stale.push(show(join(sheetsDir, f)))
		if (!opts.check) rmSync(join(sheetsDir, f))
	}
	const seededCount = Object.keys(seeded.themes).length
	const summary = `${set.tokens.length} tokens, ${set.themes.length} themes (${set.themes.join(', ')}${seededCount ? `; ${seededCount} from seeds` : ''})${effectCount ? `, ${effectCount} effects` : ''}`
	if (opts.check) {
		if (stale.length) {
			console.error(`tokens: stale output: ${show(opts.out)} doesn't match ${show(opts.in)}. Run npm run tokens:build (or npm run tokens) and commit the result.\n  ${stale.join('\n  ')}`)
			process.exit(1)
		}
		console.log(`tokens: ${show(opts.out)} is up to date (${summary})`)
	} else {
		console.log(`tokens: ${summary} → ${show(opts.out)}${stale.length ? `\n  wrote ${stale.join('\n  wrote ')}` : ' (unchanged)'}`)
	}
}

function printReport(r) {
	const lines = [`theme ${r.id} (${r.scheme})`]
	const filled = Object.entries(r.filled)
	if (filled.length) lines.push('  filled hues:', ...filled.map(([hue, from]) => `    ${hue} ← ${from}`))
	if (r.overrides.length) lines.push('  overrides:', ...r.overrides.map((o) => `    ${o.path} = ${JSON.stringify(o.value)}${o.why ? `  (${o.why})` : ''}`))
	if (r.notes.length) lines.push('  generator notes:', ...r.notes.map((n) => `    ${n.path}: ${n.note}`))
	const failing = r.floors.filter((f) => f.got < f.min)
	lines.push(`  floors: ${r.floors.length} checked, ${failing.length} failing`)
	for (const f of [...failing, ...r.floors.filter((f) => f.got >= f.min).sort((a, b) => a.got / a.min - b.got / b.min).slice(0, 12)]) {
		lines.push(`    ${f.got < f.min ? 'FAIL' : 'ok  '} ${f.path} ${f.got.toFixed(2)}:1 (floor ${f.min}) on ${f.on}`)
	}
	console.log(lines.join('\n'))
}

main().catch((e) => {
	console.error(`tokens: ${e.message}`)
	process.exit(1)
})
