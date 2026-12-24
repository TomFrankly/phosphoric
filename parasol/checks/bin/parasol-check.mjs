#!/usr/bin/env node
/**
 * parasol-check: Parasol UI's design rules, checked against any repo's source. Nothing is installed in
 * the repo being checked, and it needn't use the kit.
 *
 *   parasol-check [path]                 check the repo at path (default: here). Exit 1 when it fails.
 *     --json                           the report as JSON (for an agent or a script)
 *     --changed [ref]                  only what is new since a git revision (default HEAD)
 *     --files <path…>                  only these files
 *     --lint <id,id>                   only these lints
 *     --warnings                       list the warnings too
 *     --annotate                       also print each finding as a GitHub Actions annotation
 *     --no-contrast                    skip the colour pairs
 *     --config <file> --baseline <file>   use these instead of the repo's own
 *     --update-baseline [--allow-raise]   record today's findings as the starting point
 *   parasol-check init [path]            write parasol-check.json with what was detected
 *   parasol-check lints                  every lint: its rule, level and what it wants
 *   parasol-check rules [--review]       every design rule, and whether a script checks it
 *                                      (--review: only the ones a person or an agent must check by reading)
 *   parasol-check explain <lint|rule>    the rule in full (from rules.json, built from docs/design-rules.md)
 *
 * Settings: parasol-check.json in the repo (src/run.mjs lists the fields). Guide: docs/checking-a-repo.md.
 */
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { EXAMPLES } from '../src/examples.mjs'
import { CONFIG_FILE, LINTS, check, lintById, loadConfig, updateBaseline } from '../src/run.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const CATALOG = process.env.CATALOG_URL ?? 'http://localhost:5330'
const SELF = 'parasol-check'

function parse(argv) {
	const flags = {}
	const rest = []
	const takes = { '--files': 'many', '--lint': 'one', '--config': 'one', '--baseline': 'one', '--changed': 'maybe' }
	for (let i = 0; i < argv.length; i++) {
		const a = argv[i]
		if (!a.startsWith('--')) {
			rest.push(a)
			continue
		}
		const kind = takes[a]
		if (!kind) flags[a] = true
		else if (kind === 'many') {
			flags[a] = []
			while (argv[i + 1] && !argv[i + 1].startsWith('--')) flags[a].push(argv[++i])
		} else if (kind === 'maybe') flags[a] = argv[i + 1] && !argv[i + 1].startsWith('--') && !existsSync(argv[i + 1]) ? argv[++i] : 'HEAD'
		else flags[a] = argv[++i]
	}
	return { flags, rest }
}

/**
 * The rules: number → { title, body, depth?, tokenCheck? }. They're read from the package's own
 * rules.json (built from docs/design-rules.md by `npm run catalog:data`), so the checker works in a
 * copy of this package with no docs folder beside it.
 */
function rules() {
	const list = JSON.parse(readFileSync(join(here, '../rules.json'), 'utf8'))
	return new Map(list.map((r) => [r.number, r]))
}

const fixOf = (lint, kit) => (kit && lint.kitFix) || lint.fix

function printReport(r, flags) {
	const say = console.log
	say(`${SELF}  ${r.root}`)
	say(`  ${r.files} files, ${r.mode}. Settings: ${r.config}. ${r.kit ? 'Builds on @parasolui/ui: every lint applies.' : 'Not a @parasolui/ui repo: the kit-only lints are off.'}`)
	if (r.tokenFiles.length) say(`  Colors are defined in: ${r.tokenFiles.join(', ')} (literals there aren't counted).`)
	const groups = [['error', r.errors]]
	if (flags['--warnings']) groups.push(['warn', r.warnings])
	const used = new Set()
	for (const [level, list] of groups) {
		const byFile = new Map()
		for (const f of list) byFile.set(f.file, [...(byFile.get(f.file) ?? []), f])
		for (const [file, items] of byFile) {
			say(`\n${file}`)
			for (const f of items) {
				used.add(f.lint)
				say(`  ${String(f.line).padStart(4)}  ${level === 'warn' ? 'warn  ' : ''}${f.lint} (rule ${f.rule})  ${f.what}${f.note ? `  [${f.note}]` : ''}`)
			}
		}
	}
	if (r.contrast) {
		const c = r.contrast
		if (c.failing.length) say(`\nContrast (themes: ${Object.keys(c.themes).join(', ')})`)
		for (const f of c.failing) say(`  ${f.theme}: ${f.text} on ${f.on}  ${f.detail}${f.file ? `  ${f.file}:${f.line}` : ''}`)
	}
	if (used.size) {
		say('\nWhat to do')
		for (const id of used) say(`  ${id}: ${fixOf(lintById.get(id), r.kit)}`)
		say(`  The rule in full: ${SELF} explain <lint>`)
	}
	const parts = [`${r.errors.length} error${r.errors.length === 1 ? '' : 's'}`, `${r.warnings.length} warning${r.warnings.length === 1 ? '' : 's'}${r.warnings.length && !flags['--warnings'] ? ' (--warnings lists them)' : ''}`]
	if (r.contrast) parts.push(`contrast: ${r.contrast.failing.length} of ${r.contrast.checked} pairs fail`)
	say(`\n${r.ok ? 'OK' : 'FAILED'}: ${parts.join(', ')}.${r.baselined || r.contrast?.baselined ? ` ${r.baselined + (r.contrast?.baselined ?? 0)} older findings are in the baseline (${r.baseline}).` : ''}`)
	if (!r.baseline && !r.ok && r.mode === 'the whole tree') say(`No baseline yet. To start from today and catch only what's new: ${SELF} --update-baseline`)
}

const jsonReport = (r) => ({
	ok: r.ok,
	root: r.root,
	config: r.config,
	kit: r.kit,
	mode: r.mode,
	files: r.files,
	tokenFiles: r.tokenFiles,
	baseline: r.baseline,
	baselined: r.baselined,
	errors: r.errors.map((f) => ({ ...f, fix: fixOf(lintById.get(f.lint), r.kit), about: `${CATALOG}/#/rule/rule:${f.rule}` })),
	warnings: r.warnings.map((f) => ({ ...f, fix: fixOf(lintById.get(f.lint), r.kit) })),
	contrast: r.contrast && { themes: r.contrast.themes, checked: r.contrast.checked, baselined: r.contrast.baselined, failing: r.contrast.failing },
})

function main(argv) {
	const { flags, rest } = parse(argv)
	const cmd = ['init', 'lints', 'rules', 'explain', 'help'].includes(rest[0]) ? rest.shift() : 'check'
	if (cmd === 'help' || flags['--help']) {
		console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(2, 23).map((l) => l.replace(/^ \* ?/, '')).join('\n'))
		return 0
	}
	if (cmd === 'lints') {
		if (flags['--json']) console.log(JSON.stringify(LINTS, null, 2))
		else for (const l of LINTS) console.log(`${l.id.padEnd(22)} rule ${String(l.rule).padEnd(3)} ${l.level.padEnd(5)} ${l.kit ? 'kit only' : 'any repo'}  ${l.title}`)
		return 0
	}
	if (cmd === 'rules') {
		const byRule = Map.groupBy(LINTS, (l) => l.rule)
		const list = [...rules()].map(([number, r]) => ({ number, title: r.title, lints: (byRule.get(number) ?? []).map((l) => l.id), tokenCheck: r.tokenCheck ?? null }))
		const shown = flags['--review'] ? list.filter((r) => !r.lints.length && !r.tokenCheck) : list
		if (flags['--json']) console.log(JSON.stringify(shown, null, 2))
		else {
			for (const r of shown) console.log(`${String(r.number).padStart(3)}. ${r.title}${r.lints.length ? `  [${r.lints.join(', ')}]` : ''}${r.tokenCheck ? `  [tokens: ${r.tokenCheck}]` : ''}`)
			console.log(`\n${shown.length} rules${flags['--review'] ? ' no script checks here: read them and check your work against them' : `, ${list.filter((r) => r.lints.length || r.tokenCheck).length} with a check in brackets`}. One in full: ${SELF} explain <number>`)
		}
		return 0
	}
	if (cmd === 'explain') {
		const want = rest[0]
		const lint = lintById.get(want)
		const n = lint ? lint.rule : Number(want)
		const rule = rules().get(n)
		if (!rule) {
			console.error(`${SELF}: no lint or rule "${want}". Lints: ${SELF} lints`)
			return 2
		}
		const mine = LINTS.filter((l) => l.rule === n)
		console.log(`Rule ${n}. ${rule.title}\n\n${rule.body}\n`)
		if (rule.depth) console.log(`In depth\n\n${rule.depth}\n`)
		if (mine.length) console.log(`Checked by: ${mine.map((l) => `${l.id} (${l.level}${l.kit ? ', kit only' : ''})`).join(', ')}`)
		const indent = (code) => code.split('\n').map((line) => `      ${line}`).join('\n')
		for (const l of mine) {
			console.log(`  ${l.id}: ${l.fix}`)
			const ex = EXAMPLES[l.id]
			if (ex && (lint ? l === lint : true)) console.log(`    flagged (${ex.file}):\n${indent(ex.bad)}\n    passes:\n${indent(ex.good)}`)
		}
		console.log(`In the catalog: ${CATALOG}/#/rule/rule:${n}`)
		return 0
	}
	const root = realpathSync(resolve(rest[0] ?? '.'))
	const opts = { configPath: flags['--config'], baselinePath: flags['--baseline'] }
	if (cmd === 'init') {
		const file = join(root, CONFIG_FILE)
		if (existsSync(file)) {
			console.error(`${SELF}: ${file} is already there.`)
			return 2
		}
		const config = loadConfig(root)
		const r = check(root, { config, contrast: false })
		const out = { include: config.include, kit: config.kit, ...(r.tokenFiles.length ? { tokens: r.tokenFiles } : {}) }
		writeFileSync(file, JSON.stringify(out, null, '\t') + '\n')
		console.log(`Wrote ${file}\n${JSON.stringify(out, null, '\t')}\n\nToday: ${r.errors.length} errors, ${r.warnings.length} warnings in ${r.files} files.\nTo start from today and catch only what's new: ${SELF} --update-baseline\nColour pairs: add a "contrast" block (see docs/checking-a-repo.md).`)
		return 0
	}
	if (flags['--update-baseline']) {
		if (flags['--files'] || flags['--changed'] || flags['--lint']) {
			console.error(`${SELF}: --update-baseline needs the whole tree; run it without --files, --changed or --lint.`)
			return 2
		}
		const b = updateBaseline(root, { ...opts, raise: Boolean(flags['--allow-raise']) })
		console.log(`${b.fresh ? 'Baseline written' : 'Baseline lowered (counts only go down; --allow-raise sets it to today)'}: ${b.path}\n${b.total} findings${b.contrast ? ` and ${b.contrast} contrast pairs` : ''} recorded. From here a run fails only on what's new.`)
		return 0
	}
	const only = flags['--lint']?.split(',').filter(Boolean)
	for (const id of only ?? []) {
		if (!lintById.has(id)) {
			console.error(`${SELF}: no lint "${id}". Lints: ${SELF} lints`)
			return 2
		}
	}
	const report = check(root, { ...opts, files: flags['--files'], changed: flags['--changed'], only, contrast: !flags['--no-contrast'] })
	if (flags['--json']) console.log(JSON.stringify(jsonReport(report), null, 2))
	else printReport(report, flags)
	if (flags['--annotate']) for (const f of [...report.errors, ...report.warnings]) console.log(`::${f.level === 'warn' ? 'warning' : 'error'} file=${f.file},line=${f.line},title=${f.lint} (rule ${f.rule})::${f.what.replace(/[\r\n%]/g, ' ')}. ${fixOf(lintById.get(f.lint), report.kit)}`)
	return report.ok ? 0 : 1
}

try {
	process.exitCode = main(process.argv.slice(2))
} catch (e) {
	console.error(`${SELF}: ${e.message}`)
	process.exitCode = 2
}
