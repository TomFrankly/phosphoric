#!/usr/bin/env node
/**
 * Keeps the app's copy of the kit (parasol/) in step with a clone of the kit's repo.
 *
 *   node scripts/kit-sync.mjs <kit clone> [commit]   take the kit at `commit` (the clone's HEAD by default)
 *   node scripts/kit-sync.mjs <kit clone> --diff     print what the app changed in parasol/, as a patch for the kit
 *
 * A sync is a three-way merge of each file the kit changed between the commit in
 * parasol/kit-commit.txt and the new one: a file the app never changed is taken as the kit has it,
 * a file both changed is merged (git merge-file), and a conflict is left in the file with markers,
 * as git leaves one. Only the packages already in parasol/ are synced. Then the new commit goes in
 * kit-commit.txt.
 *
 * `--diff` compares every file in parasol/ with the kit at the recorded commit and prints the
 * differences with the kit's paths (packages/ui/…), so `git apply` in the kit's clone takes them.
 * Run it before a sync to see the app's own changes, and to send them to the kit.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const COPY = 'parasol'
const RECORD = join(COPY, 'kit-commit.txt')
const BUFFER = 1 << 28

const gitText = (cwd, args) => execFileSync('git', ['-C', cwd, ...args], { maxBuffer: BUFFER }).toString().trim()
/** A file at a commit of the kit, or null when it isn't there. */
function kitFile(kit, commit, path) {
	const out = spawnSync('git', ['-C', kit, 'show', `${commit}:${path}`], { maxBuffer: BUFFER })
	return out.status === 0 ? out.stdout : null
}
const readOrNull = (file) => (existsSync(file) ? readFileSync(file) : null)
const same = (a, b) => (a === null ? b === null : b !== null && a.equals(b))
function write(file, data) {
	mkdirSync(dirname(file), { recursive: true })
	writeFileSync(file, data)
}

/** The packages the app copied: each folder in parasol/. */
const packagesIn = (app) =>
	readdirSync(join(app, COPY), { withFileTypes: true })
		.filter((d) => d.isDirectory())
		.map((d) => d.name)

/** Every file under a folder, without node_modules. */
function filesUnder(dir) {
	const out = []
	for (const d of readdirSync(dir, { withFileTypes: true })) {
		if (d.name === 'node_modules') continue
		const full = join(dir, d.name)
		if (d.isDirectory()) out.push(...filesUnder(full))
		else out.push(full)
	}
	return out
}

/** Merges the kit's change from `base` to `theirs` into `mine`; `conflicts` is how many it couldn't. */
function merge(mine, base, theirs) {
	const dir = mkdtempSync(join(tmpdir(), 'kit-sync-'))
	try {
		const files = ['app', 'base', 'kit'].map((name, i) => {
			const file = join(dir, name)
			writeFileSync(file, [mine, base, theirs][i])
			return file
		})
		const out = spawnSync('git', ['merge-file', '-p', '-L', 'app', '-L', 'kit before', '-L', 'kit now', ...files], { maxBuffer: BUFFER })
		if (out.error || out.status === null || out.status < 0 || out.status > 127) throw new Error(`git merge-file failed: ${out.stderr}`)
		return { text: out.stdout, conflicts: out.status }
	} finally {
		rmSync(dir, { recursive: true, force: true })
	}
}

/**
 * Takes the kit at `to` into `app`/parasol. Returns what happened to each file the kit changed:
 * `taken` (the app hadn't changed it), `merged`, `conflict`, `kept` (the kit deleted or added a file
 * the app has its own version of, so the app's stays) and `same` (the app already had the kit's).
 */
export function sync(app, kit, to = 'HEAD') {
	const from = readFileSync(join(app, RECORD), 'utf8').trim()
	const target = gitText(kit, ['rev-parse', '--verify', `${to}^{commit}`])
	if (spawnSync('git', ['-C', kit, 'cat-file', '-e', `${from}^{commit}`]).status !== 0) throw new Error(`The kit clone doesn't have ${from}, the commit in ${RECORD}. Fetch it first.`)
	const paths = packagesIn(app).map((p) => `packages/${p}`)
	const changed = gitText(kit, ['diff', '--name-only', '--no-renames', from, target, '--', ...paths]).split('\n').filter(Boolean)
	const result = { from, to: target, taken: [], merged: [], conflict: [], kept: [], same: [] }
	for (const path of changed) {
		const file = join(app, COPY, path.slice('packages/'.length))
		const rel = relative(app, file)
		const mine = readOrNull(file)
		const base = kitFile(kit, from, path)
		const theirs = kitFile(kit, target, path)
		if (same(mine, theirs)) result.same.push(rel)
		else if (same(mine, base)) {
			if (theirs === null) rmSync(file)
			else write(file, theirs)
			result.taken.push(rel)
		} else if (theirs === null || mine === null || base === null) result.kept.push(rel)
		else {
			const { text, conflicts } = merge(mine, base, theirs)
			write(file, text)
			;(conflicts ? result.conflict : result.merged).push(rel)
		}
	}
	writeFileSync(join(app, RECORD), `${target}\n`)
	return result
}

/** The app's own changes to its copy, as a patch with the kit's paths, against the recorded commit. */
export function diff(app, kit) {
	const from = readFileSync(join(app, RECORD), 'utf8').trim()
	const dir = mkdtempSync(join(tmpdir(), 'kit-diff-'))
	try {
		// The kit's version and the app's of each file that differs, side by side in a/ and b/.
		let any = false
		for (const pkg of packagesIn(app)) {
			const kitPaths = gitText(kit, ['ls-tree', '-r', '--name-only', from, '--', `packages/${pkg}`]).split('\n').filter(Boolean)
			const appPaths = filesUnder(join(app, COPY, pkg)).map((f) => `packages/${relative(join(app, COPY), f)}`)
			for (const path of new Set([...kitPaths, ...appPaths])) {
				const theirs = kitFile(kit, from, path)
				const mine = readOrNull(join(app, COPY, path.slice('packages/'.length)))
				if (same(mine, theirs)) continue
				any = true
				if (theirs) write(join(dir, 'a', path), theirs)
				if (mine) write(join(dir, 'b', path), mine)
			}
		}
		if (!any) return ''
		for (const side of ['a', 'b']) mkdirSync(join(dir, side), { recursive: true })
		const out = spawnSync('git', ['diff', '--no-index', '--no-renames', '--binary', 'a', 'b'], { cwd: dir, maxBuffer: BUFFER })
		// --no-index names the folders it compared (a/a/packages/…, b/b/packages/…): drop them from the headers.
		return out.stdout
			.toString()
			.split('\n')
			.map((line) => (/^(diff --git |--- |\+\+\+ )/.test(line) ? line.replace(/(^| )([ab])\/\2\//g, '$1$2/') : line))
			.join('\n')
	} finally {
		rmSync(dir, { recursive: true, force: true })
	}
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const [kit, arg] = process.argv.slice(2)
	if (!kit || !existsSync(join(kit, '.git'))) {
		console.error('Usage: node scripts/kit-sync.mjs <kit clone> [commit | --diff]')
		process.exit(2)
	}
	if (arg === '--diff') process.stdout.write(diff(process.cwd(), kit))
	else {
		const r = sync(process.cwd(), kit, arg)
		const list = (label, files) => files.length && console.log(`${label} (${files.length}):\n${files.map((f) => `  ${f}`).join('\n')}`)
		const total = r.taken.length + r.merged.length + r.conflict.length + r.kept.length + r.same.length
		console.log(`Kit ${r.from.slice(0, 8)} to ${r.to.slice(0, 8)}: ${total} files the kit changed.`)
		list('Taken as the kit has them', r.taken)
		list('Merged with the app’s changes', r.merged)
		list('Already the kit’s version', r.same)
		list('Kept as the app has them (the kit deleted or added them)', r.kept)
		list('Conflicts: settle the <<<<<<< markers', r.conflict)
		console.log(`${RECORD} now holds ${r.to}. Run npm install, then the checks.`)
		if (r.conflict.length) process.exit(1)
	}
}
