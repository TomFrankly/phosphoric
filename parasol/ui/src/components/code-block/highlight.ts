/**
 * Syntax highlighting for CodeBlock, on lowlight (highlight.js's grammars, handed back as a tree
 * of nodes rather than an HTML string, so CodeBlock draws it as Svelte elements and code never
 * goes through {@html}). lowlight itself and each language's grammar load the first time a block
 * asks for them, after the page's next paint (the code shows plain first), so a page that shows
 * no code ships none. A block with no language is guessed from a small common
 * set, and kept plain unless the guess is a confident one.
 */
import type { createLowlight } from 'lowlight'
import type { Root } from 'hast'
import type { LanguageFn } from 'highlight.js'

type Load = () => Promise<{ default: LanguageFn }>

/** The grammars on offer, by highlight.js name. Each is its own chunk. */
const GRAMMARS: Record<string, Load> = {
	bash: () => import('highlight.js/lib/languages/bash'),
	c: () => import('highlight.js/lib/languages/c'),
	cpp: () => import('highlight.js/lib/languages/cpp'),
	csharp: () => import('highlight.js/lib/languages/csharp'),
	css: () => import('highlight.js/lib/languages/css'),
	diff: () => import('highlight.js/lib/languages/diff'),
	dockerfile: () => import('highlight.js/lib/languages/dockerfile'),
	go: () => import('highlight.js/lib/languages/go'),
	graphql: () => import('highlight.js/lib/languages/graphql'),
	ini: () => import('highlight.js/lib/languages/ini'),
	java: () => import('highlight.js/lib/languages/java'),
	javascript: () => import('highlight.js/lib/languages/javascript'),
	json: () => import('highlight.js/lib/languages/json'),
	kotlin: () => import('highlight.js/lib/languages/kotlin'),
	lua: () => import('highlight.js/lib/languages/lua'),
	makefile: () => import('highlight.js/lib/languages/makefile'),
	markdown: () => import('highlight.js/lib/languages/markdown'),
	php: () => import('highlight.js/lib/languages/php'),
	python: () => import('highlight.js/lib/languages/python'),
	ruby: () => import('highlight.js/lib/languages/ruby'),
	rust: () => import('highlight.js/lib/languages/rust'),
	scss: () => import('highlight.js/lib/languages/scss'),
	shell: () => import('highlight.js/lib/languages/shell'),
	sql: () => import('highlight.js/lib/languages/sql'),
	swift: () => import('highlight.js/lib/languages/swift'),
	typescript: () => import('highlight.js/lib/languages/typescript'),
	xml: () => import('highlight.js/lib/languages/xml'),
	yaml: () => import('highlight.js/lib/languages/yaml'),
}

/** What a fence may say, to a grammar. Svelte, Vue and HTML are markup with script and style inside. */
const ALIASES: Record<string, string> = {
	js: 'javascript', jsx: 'javascript', mjs: 'javascript', cjs: 'javascript', node: 'javascript',
	ts: 'typescript', tsx: 'typescript', mts: 'typescript',
	html: 'xml', htm: 'xml', svg: 'xml', svelte: 'xml', vue: 'xml', astro: 'xml',
	sh: 'bash', zsh: 'bash', console: 'shell', 'shell-session': 'shell',
	py: 'python', rb: 'ruby', rs: 'rust', golang: 'go', kt: 'kotlin', cs: 'csharp', 'c#': 'csharp',
	'c++': 'cpp', h: 'c', hpp: 'cpp', yml: 'yaml', toml: 'ini', md: 'markdown', docker: 'dockerfile',
	gql: 'graphql', jsonc: 'json', json5: 'json', patch: 'diff', make: 'makefile', postgres: 'sql',
}

/** Grammars a grammar embeds (markup highlights its <script> and <style>). */
const EMBEDS: Record<string, string[]> = {
	xml: ['javascript', 'typescript', 'css'],
	markdown: ['xml'],
	php: ['xml'],
}

/** Fences that mean plain text: never highlighted, never guessed. */
const PLAIN = new Set(['', 'text', 'txt', 'plain', 'plaintext', 'log', 'output', 'none'])

/** What an unlabelled block is guessed from. */
const GUESS = ['javascript', 'typescript', 'python', 'bash', 'json', 'xml', 'css', 'sql', 'yaml', 'go', 'rust']
/** highlight.js's relevance a guess needs before it is shown (short snippets guess badly). */
const SURE = 6

type Lowlight = ReturnType<typeof createLowlight>

/** lowlight (and highlight.js's core under it), once the first grammar has asked for it. */
let lowlight: Lowlight | undefined
let core: Promise<Lowlight> | undefined
const engine = (): Promise<Lowlight> =>
	(core ??= import('./lowlight-core').then(
		(m) => (lowlight = m.createLowlight()),
		(err) => {
			core = undefined
			throw err
		},
	))
const loading = new Map<string, Promise<void>>()

/**
 * Settles once the page has painted the frame it's drawing, so the code shows plain first and its
 * colors' code doesn't compete with the page's first frame. At once where nothing paints (a
 * server, a hidden tab, a test without frames).
 */
let painted: Promise<void> | undefined
const afterPaint = (): Promise<void> =>
	(painted ??=
		typeof requestAnimationFrame !== 'function' || typeof document === 'undefined' || document.hidden
			? Promise.resolve()
			: new Promise<void>((done) => requestAnimationFrame(() => setTimeout(done))))

/** The grammar a fence names ("ts", "Svelte"), or null when there is none for it. */
export function grammarFor(language: string): string | null {
	const key = language.trim().toLowerCase()
	const name = ALIASES[key] ?? key
	return name in GRAMMARS ? name : null
}

function load(name: string): Promise<void> {
	let pending: Promise<void> | undefined = loading.get(name)
	if (!pending) {
		pending = Promise.all([
			afterPaint()
				.then(() => Promise.all([engine(), GRAMMARS[name]()]))
				.then(([ll, mod]): void => {
					if (!ll.registered(name)) ll.register(name, mod.default)
				}),
			...(EMBEDS[name] ?? []).map((embed): Promise<void> => load(embed)),
		]).then((): void => undefined)
		loading.set(name, pending)
	}
	return pending
}

/**
 * The code as a tree of highlighted spans (`hljs-keyword`, `hljs-string`, …), or null to show it
 * plain: a plain-text fence, a language with no grammar, or an unlabelled block no guess is sure of.
 */
export async function highlightCode(code: string, language: string): Promise<Root | null> {
	const key = language.trim().toLowerCase()
	if (PLAIN.has(key) && key !== '') return null
	if (key === '') {
		await Promise.all(GUESS.map(load))
		const tree = lowlight!.highlightAuto(code, { subset: GUESS })
		return (tree.data?.relevance ?? 0) >= SURE ? tree : null
	}
	const name = grammarFor(key)
	if (!name) return null
	await load(name)
	return lowlight!.highlight(name, code)
}

/**
 * For a caller that can't wait (an editor colouring code as it is typed): the tree now, null when
 * the code stays plain (a plain-text fence, no fence, a language with no grammar), or a promise
 * while the language's grammar loads (ask again once it settles). Nothing is guessed: an
 * unlabelled block is plain, since a guess would change its colours from one keystroke to the next.
 */
export function highlightNow(code: string, language: string): Root | null | Promise<void> {
	const name = grammarFor(language)
	if (!name) return null
	const pending = load(name)
	const ll = lowlight
	if (!ll || !ll.registered(name) || (EMBEDS[name] ?? []).some((e) => !ll.registered(e))) return pending
	return ll.highlight(name, code)
}

/** A stretch of the code (offsets into it) with the token classes it is drawn with ('' when plain). */
export type CodeToken = { from: number; to: number; cls: string }

/**
 * The highlighted tree as stretches of the code, in order and covering all of it: each takes its
 * innermost span's classes (as nested spans' colours would show), plus hljs-meta from an ancestor,
 * which themes read as a context (`.hljs-meta.hljs-keyword`).
 */
export function codeTokens(root: Root): CodeToken[] {
	const out: CodeToken[] = []
	let at = 0
	const walk = (nodes: Root['children'], cls: string[], meta: boolean) => {
		for (const node of nodes) {
			if (node.type === 'text') {
				const to = at + node.value.length
				if (to > at) out.push({ from: at, to, cls: [...(meta && !cls.includes('hljs-meta') ? ['hljs-meta'] : []), ...cls].join(' ') })
				at = to
			} else if (node.type === 'element') {
				const own = (node.properties.className as string[] | undefined) ?? []
				walk(node.children as Root['children'], own.length ? own : cls, meta || own.includes('hljs-meta'))
			}
		}
	}
	walk(root.children, [], false)
	return out
}

/** A run of text in one line, with the token classes of every span around it ('' when plain). */
export type CodeRun = { text: string; cls: string }

/**
 * The code as lines of runs, for numbered lines: a highlighted tree is flattened so a span that
 * crosses lines (a block comment, a template string) carries its classes onto each line. A final
 * newline adds no empty last line.
 */
export function codeLines(code: string, root: Root | null): CodeRun[][] {
	const lines: CodeRun[][] = [[]]
	const push = (text: string, cls: string) => {
		const parts = text.split('\n')
		parts.forEach((part, i) => {
			if (i > 0) lines.push([])
			if (part) lines[lines.length - 1].push({ text: part, cls })
		})
	}
	if (!root) push(code, '')
	else for (const t of codeTokens(root)) push(code.slice(t.from, t.to), t.cls)
	if (lines.length > 1 && lines[lines.length - 1].length === 0) lines.pop()
	return lines
}
