/**
 * The repo's Markdown names only what is in the repo. `docRefs(root)` reads every tracked `.md`
 * file and reports each reference that doesn't resolve:
 *
 *   link     a relative link or image reaches a file or folder, and its `#anchor` a heading there
 *   script   `npm run <name>` (and `npm test`, `npm start`) names a script in one of the repo's
 *            package.json files (the one `-w <workspace>` names, when it does)
 *   path     a repo path in a code mark (`docs/x.md`, `src/*.test.ts`) exists, read from the
 *            doc's folder, its package's folder, the package's `src` or the repo's root
 *   snippet  a code block under `<!-- snippet: src/guide/App.svelte#nav -->` is that file's
 *            region, as written (the lines between `#region nav` and `#endregion` comments, `//`
 *            or `<!-- -->`, less their common indent and any region comments in them; no `#name`:
 *            the whole file), so an example a doc shows is code that compiles and runs
 *
 * A path in a code mark counts when it has a `/` and its first folder is one of the repo's (at
 * the root, in the doc's package or beside the doc), or it ends in a file extension. Braces list
 * alternatives (`src/{a,b}/place.ts`), and each must exist. Only what git tracks exists, so an
 * untracked file fails here as it does in CI. A path git ignores counts when its folder is
 * tracked (`apps/bench/data`, local data that is never committed). Fenced code blocks are read
 * only for `npm run`. Files under a `fixtures/` folder are test data, not docs, and aren't read.
 *
 * A reference to another project's file (an app built on the kit, the extension the rules came
 * from) takes a `<!-- ref-ok: <reason> -->` comment. It covers only what can't be this repo's:
 * a path in a code mark, on its line or the three below, whose first folder isn't one at the
 * repo's root, and an `npm run` script on its own line. A link, and a path into `packages/`,
 * `apps/`, `docs/` or another root folder, is always checked, mark or not.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join, normalize, posix } from 'node:path'
import { withoutRefMarks } from './ref-marks.mjs'

const OK = /ref-ok:\s*\S/
const OK_REACH = 3
const EXTENSION = /\.[a-z][a-z0-9]{0,5}$/i

/** Tracked files, as repo paths. */
export function tracked(root) {
	return execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split('\0').filter(Boolean)
}

/** Whether git ignores a path: a place in the repo that is never committed (local data, build output). */
function ignored(root, rel) {
	try {
		execFileSync('git', ['check-ignore', '-q', '--no-index', rel], { cwd: root, stdio: 'ignore' })
		return true
	} catch {
		return false
	}
}

/** GitHub's id for a heading: its text lowercased, punctuation dropped, spaces as hyphens. */
export function slug(heading) {
	const text = heading
		.replace(/`([^`]*)`/g, '$1')
		.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/<[^>]+>/g, '')
		.replace(/(\*\*|__|\*|_)(\S(?:.*?\S)?)\1/g, '$2')
	return text
		.trim()
		.toLowerCase()
		.replace(/[^\p{L}\p{N}\p{M} _-]/gu, '')
		.replace(/ /g, '-')
}

/** The anchors a Markdown file has: its headings' ids (repeats get -1, -2, …) and any `id`/`name` in its HTML. */
export function anchorsOf(text) {
	const seen = new Map()
	const out = new Set()
	for (const line of withoutFences(text)) {
		const head = /^ {0,3}#{1,6}\s+(.*?)\s*#*\s*$/.exec(line)
		if (head) {
			const base = slug(head[1])
			const n = seen.get(base) ?? 0
			seen.set(base, n + 1)
			out.add(n ? `${base}-${n}` : base)
		}
		for (const m of line.matchAll(/<[a-z][^>]*\s(?:id|name)="([^"]+)"/gi)) out.add(m[1])
	}
	return out
}

/** The lines of a Markdown file with fenced code blocks blanked, so line numbers still count. */
function withoutFences(text, keep = false) {
	let fence = null
	return text.split('\n').map((line) => {
		const open = /^ {0,3}(`{3,}|~{3,})/.exec(line)
		if (fence) {
			if (open && open[1][0] === fence[0] && open[1].length >= fence.length && !line.slice(open[0].length).trim()) fence = null
			return keep ? line : ''
		}
		if (open) {
			fence = open[1]
			return keep ? line : ''
		}
		return keep ? '' : line
	})
}

const FLAG = String.raw`(?:-w|--workspace)(?:=|\s+)[\w@/.-]+|--?[\w-]+(?:=\S+)?`
const NPM_RUN = new RegExp(String.raw`\bnpm((?:\s+(?:${FLAG}))*)\s+(run|run-script|test|start)\b((?:\s+(?:${FLAG}))*)(?:\s+([\w:.@/-]+))?`, 'g')

/** Every `npm run <script>` (or `npm test`) in a piece of text: the script and the workspace it names, if any. */
export function npmScripts(text) {
	const out = []
	for (const m of text.matchAll(NPM_RUN)) {
		const flags = `${m[1]} ${m[3]}`
		const script = m[2] === 'run' || m[2] === 'run-script' ? m[4] : m[2]
		if (!script) continue
		const ws = /(?:-w|--workspace)(?:=|\s+)([\w@/.-]+)/.exec(flags)
		out.push({ script, workspace: ws?.[1] ?? null })
	}
	return out
}

/** The text in each code mark on a line. */
export function codeSpans(line) {
	const out = []
	for (const m of line.matchAll(/(`+)(?!`)(.+?)(?<!`)\1(?!`)/g)) out.push(m[2].trim())
	return out
}

/** The targets of the links and images on a line: `[text](target)`, `[id]: target` and HTML `href`/`src`. */
function links(line) {
	const out = []
	const bare = line.replace(/(`+)(?!`).+?(?<!`)\1(?!`)/g, (s) => ' '.repeat(s.length))
	for (const m of bare.matchAll(/!?\[(?:[^\]\\]|\\.)*\]\(\s*<?([^)\s>]+)>?(?:\s+["'(][^)]*)?\)/g)) out.push(m[1])
	const def = /^ {0,3}\[[^\]]+\]:\s*<?(\S+?)>?(?:\s|$)/.exec(bare)
	if (def) out.push(def[1])
	for (const m of bare.matchAll(/<(?:a|img)\s[^>]*(?:href|src)="([^"]+)"/gi)) out.push(m[1])
	return out
}

const isExternal = (target) => /^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('//')

/** Whether a line, or one of the three above it, has a `ref-ok` mark. */
const markedOutside = (lines, i) => lines.slice(Math.max(0, i - OK_REACH), i + 1).some((l) => OK.test(l))

/** A path with `{a,b}` alternatives, as each path it names. */
function braces(ref) {
	const m = /\{([^{}]+)\}/.exec(ref)
	if (!m) return [ref]
	return m[1].split(',').flatMap((alt) => braces(ref.slice(0, m.index) + alt + ref.slice(m.index + m[0].length)))
}

/** A glob (`*` within a name, `**` across folders) as a test on a repo path. */
const globRe = (glob) =>
	new RegExp(`^${glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\/?/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]').replace(/\u0000/g, '(?:.*/)?')}(?:/|$)`)

/** Text without its blank lines at the start and its whitespace at the end. */
const edges = (text) => text.replace(/^(?:[ \t]*\n)+/, '').trimEnd()

const SNIPPET = /^\s*<!--\s*snippet:\s*(\S+?)\s*-->\s*$/
const REGION = /^\s*(?:\/\/|<!--)\s*#(region|endregion)\b\s*([\w-]*)/

/** A file's region (or the whole file, `name` null) with region comments dropped and its common indent taken off; null when it has no such region. */
export function regionOf(text, name) {
	const lines = text.replace(/\n$/, '').split('\n')
	let body = lines
	if (name) {
		const start = lines.findIndex((l) => REGION.exec(l)?.[1] === 'region' && REGION.exec(l)?.[2] === name)
		if (start < 0) return null
		let depth = 0
		let end = start + 1
		for (; end < lines.length; end++) {
			const m = REGION.exec(lines[end])
			if (m?.[1] === 'region') depth++
			else if (m?.[1] === 'endregion' && depth-- === 0) break
		}
		body = lines.slice(start + 1, end)
	}
	body = body.filter((l) => !REGION.test(l))
	const indent = Math.min(...body.filter((l) => l.trim()).map((l) => /^\s*/.exec(l)[0].length))
	return edges(body.map((l) => l.slice(Number.isFinite(indent) ? indent : 0)).join('\n'))
}

/** The code block a snippet mark stands over: the fence right after it, without blank lines between. */
function fenceAfter(lines, i) {
	const open = /^ {0,3}(`{3,}|~{3,})/.exec(lines[i + 1] ?? '')
	if (!open) return null
	const body = []
	for (let j = i + 2; j < lines.length; j++) {
		const close = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(lines[j])
		if (close && close[1][0] === open[1][0] && close[1].length >= open[1].length) return edges(body.join('\n'))
		body.push(lines[j])
	}
	return null
}

/** Check every tracked Markdown file under `root`. Returns findings `{ file, line, kind, ref, what }`. */
export function docRefs(root) {
	const all = tracked(root)
	const fileSet = new Set(all)
	const dirSet = new Set(all.flatMap((f) => f.split('/').slice(0, -1).map((_, i, parts) => parts.slice(0, i + 1).join('/'))))
	const present = (rel) => rel === '' || fileSet.has(rel) || dirSet.has(rel)
	const ignoredCache = new Map()
	const isIgnored = (rel) => {
		const parent = posix.dirname(rel)
		if (parent !== '.' && !dirSet.has(parent)) return false
		if (!ignoredCache.has(rel)) ignoredCache.set(rel, ignored(root, rel))
		return ignoredCache.get(rel)
	}
	const has = (rel) => present(rel) || isIgnored(rel)
	const matches = (glob) => {
		const re = globRe(glob)
		return all.some((f) => re.test(f))
	}

	const packages = new Map()
	for (const f of all.filter((f) => f === 'package.json' || f.endsWith('/package.json'))) {
		const pkg = JSON.parse(readFileSync(join(root, f), 'utf8'))
		const dir = posix.dirname(f) === '.' ? '' : posix.dirname(f)
		packages.set(dir, { name: pkg.name, scripts: new Set(Object.keys(pkg.scripts ?? {})) })
	}
	const packageOf = (rel) => {
		for (let dir = posix.dirname(rel); ; dir = posix.dirname(dir)) {
			const key = dir === '.' ? '' : dir
			if (key && packages.has(key)) return key
			if (dir === '.' || dir === '/') return ''
		}
	}
	const anyScript = (name) => [...packages.values()].some((p) => p.scripts.has(name))
	const workspaceScript = (ws, name) => {
		const pkg = [...packages.entries()].find(([dir, p]) => p.name === ws || dir === ws || dir === ws.replace(/^\.\//, '') || posix.basename(dir) === ws)
		return pkg ? pkg[1].scripts.has(name) : anyScript(name)
	}

	const topDirs = new Set([...dirSet].filter((d) => !d.includes('/')))

	const anchorCache = new Map()
	const anchors = (rel) => {
		if (!anchorCache.has(rel)) anchorCache.set(rel, anchorsOf(readFileSync(join(root, rel), 'utf8')))
		return anchorCache.get(rel)
	}

	const docs = all.filter((f) => f.endsWith('.md') && !/(?:^|\/)fixtures\//.test(f))
	const findings = []
	for (const doc of docs) {
		const text = readFileSync(join(root, doc), 'utf8')
		const lines = text.split('\n')
		const prose = withoutFences(text)
		const fenced = withoutFences(text, true)
		const here = posix.dirname(doc) === '.' ? '' : posix.dirname(doc)
		const pkgDir = packageOf(doc)
		const bases = [...new Set([here, pkgDir, ...(pkgDir ? [`${pkgDir}/src`] : []), ''])]
		const add = (i, kind, ref, what) => findings.push({ file: doc, line: i + 1, kind, ref, what })
		const firstDirs = new Set(bases.flatMap((base) => [...dirSet].filter((d) => posix.dirname(d) === (base || '.')).map((d) => posix.basename(d))))

		for (let i = 0; i < lines.length; i++) {
			const marked = markedOutside(lines, i)
			for (const { script, workspace } of npmScripts(prose[i] || fenced[i])) {
				const ok = workspace ? workspaceScript(workspace, script) : anyScript(script)
				if (!ok && !OK.test(lines[i])) add(i, 'script', `npm run ${script}`, `no package.json here has a "${script}" script${workspace ? ` (in workspace ${workspace})` : ''}`)
			}
			if (!prose[i]) continue

			const snippet = SNIPPET.exec(prose[i])
			if (snippet) {
				const [file, name = null] = snippet[1].split('#')
				const rel = bases.map((base) => normalize(join(base, file)).replace(/\\/g, '/')).find((r) => fileSet.has(r))
				const block = fenceAfter(lines, i)
				const region = rel ? regionOf(readFileSync(join(root, rel), 'utf8'), name) : null
				if (!rel) add(i, 'snippet', snippet[1], 'no such file in the repo')
				else if (block === null) add(i, 'snippet', snippet[1], 'no code block right under the mark')
				else if (region === null) add(i, 'snippet', snippet[1], `${rel} has no region "${name}"`)
				else if (region !== block) add(i, 'snippet', snippet[1], `the code block isn't ${name ? `the region "${name}" of ` : ''}${rel} as written`)
			}

			for (const target of links(prose[i])) {
				if (isExternal(target)) continue
				const [pathPart, anchor] = target.split('#')
				let path
				try {
					path = decodeURIComponent(pathPart.split('?')[0])
				} catch {
					path = pathPart
				}
				const rel = path ? normalize(path.startsWith('/') ? path.slice(1) : join(here, path)).replace(/\\/g, '/').replace(/\/$/, '') : doc
				const relClean = rel === '.' ? '' : rel
				if (relClean.startsWith('..')) {
					add(i, 'link', target, 'leads outside the repo')
					continue
				}
				if (!has(relClean)) {
					add(i, 'link', target, `${relClean} doesn't exist`)
					continue
				}
				if (anchor && relClean.endsWith('.md') && !anchors(relClean).has(decodeURIComponent(anchor).toLowerCase())) add(i, 'link', target, `${relClean} has no heading #${anchor}`)
			}

			for (const code of codeSpans(prose[i])) {
				const ref = code.replace(/:\d+(?::\d+)?$/, '').replace(/#.*$/, '')
				if (!/^(?:\.{1,2}\/)?[\w.*{-][\w./*@{},-]*$/.test(ref) || !ref.includes('/') || ref.includes('//')) continue
				if (/[{},]/.test(ref) && !/^[^{},]*(?:\{[^{},]+(?:,[^{},]+)+\}[^{},]*)+$/.test(ref)) continue
				if (/^\.?\/?\*\*?$/.test(ref)) continue
				const first = ref.replace(/^\.\//, '').split('/')[0]
				const relative = ref.startsWith('./') || ref.startsWith('../')
				const looksLikePath = relative || firstDirs.has(first) || (EXTENSION.test(ref) && !first.startsWith('.') && ref.split('/').length > 1 && /^[\w-]+$/.test(first) && !/^\d/.test(first))
				if (!looksLikePath) continue
				const glob = /[*?]/.test(ref)
				const candidates = relative ? [here] : bases
				const exists = (one) => {
					const rels = candidates.map((base) => normalize(join(base, one)).replace(/\\/g, '/').replace(/\/$/, '')).filter((rel) => !rel.startsWith('..')).map((rel) => (rel === '.' ? '' : rel))
					return glob ? rels.some(matches) : rels.some(present) || rels.some(isIgnored)
				}
				const found = braces(ref).every(exists)
				if (!found && !(marked && !topDirs.has(first))) add(i, 'path', code, `no ${glob ? 'file matches' : 'such file or folder'} in the repo (read from ${[...new Set(candidates.map((b) => b || 'the root'))].join(', ')})`)
			}
		}
	}
	return findings
}
