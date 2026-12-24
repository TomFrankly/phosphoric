// @vitest-environment node
// This repo's own rules (AGENTS.md), checked over every tracked file: exact dependency pins with peer ranges, Svelte 5 syntax in TypeScript, tabs.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'svelte/compiler'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: REPO, maxBuffer: 1 << 26 }).toString().split('\0').filter(Boolean)
const read = (rel: string) => readFileSync(join(REPO, rel), 'utf8')
const lineAt = (text: string, offset: number) => text.slice(0, offset).split('\n').length
const parsed = new Map<string, ReturnType<typeof parse>>()
/** A component's AST, parsed once for every check that reads it. */
const parseOnce = (rel: string, text: string) => parsed.get(text) ?? parsed.set(text, parse(text, { modern: true, filename: rel })).get(text)!

type Pkg = Record<string, unknown> & { name?: string }

// ── Dependency pins ───────────────────────────────────────────────────────────────────────────

const EXACT = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/
const PINNED = ['dependencies', 'devDependencies', 'optionalDependencies']

/** Direct and dev dependencies are exact versions (a workspace package may be `*`); peer dependencies are ranges. */
function pinProblems(pkg: Pkg, workspaces: Set<string>): string[] {
	const out: string[] = []
	for (const field of PINNED)
		for (const [name, version] of Object.entries((pkg[field] ?? {}) as Record<string, string>))
			if (!EXACT.test(version) && !(workspaces.has(name) && version === '*')) out.push(`${field}: ${name} is "${version}", not an exact version`)
	for (const [name, version] of Object.entries((pkg.peerDependencies ?? {}) as Record<string, string>))
		if (EXACT.test(version)) out.push(`peerDependencies: ${name} is pinned to "${version}"; a peer is a range (^${version})`)
	return out
}

// ── Svelte 5 syntax, in TypeScript ────────────────────────────────────────────────────────────

type Finding = { line: number; what: string }
type Node = { type?: string; start: number; name?: string; [key: string]: unknown }

/** Every node in a Svelte AST or a script's ESTree, depth first. */
function* nodes(value: unknown): Generator<Node> {
	if (!value || typeof value !== 'object') return
	if (Array.isArray(value)) {
		for (const item of value) yield* nodes(item)
		return
	}
	const node = value as Node
	if (typeof node.type === 'string') yield node
	for (const key of Object.keys(node)) if (key !== 'parent' && key !== 'metadata') yield* nodes(node[key])
}

const DISPATCHER = 'createEventDispatcher'
const isDispatcher = (name: ts.Node | undefined) => !!name && (ts.isIdentifier(name) || ts.isStringLiteralLike(name)) && name.text === DISPATCHER

/** Where a script reaches `createEventDispatcher` from 'svelte': a named import or re-export (renamed or not), or a namespace import's property. Offsets count from `at`. */
function dispatcherUses(code: string, at: number): number[] {
	// Every form names it in full, so a script without the name needs no syntax tree.
	if (!code.includes(DISPATCHER)) return []
	const source = ts.createSourceFile('script.ts', code, ts.ScriptTarget.Latest, true)
	const namespaces = new Set<string>()
	const out: number[] = []
	for (const statement of source.statements) {
		const from = (ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement)) && statement.moduleSpecifier
		if (!from || !ts.isStringLiteral(from) || from.text !== 'svelte') continue
		const bindings = ts.isImportDeclaration(statement) ? statement.importClause?.namedBindings : statement.exportClause
		if (!bindings) continue
		if (ts.isNamespaceImport(bindings)) namespaces.add(bindings.name.text)
		else if (ts.isNamedImports(bindings) || ts.isNamedExports(bindings))
			for (const el of bindings.elements) if (isDispatcher(el.propertyName ?? el.name)) out.push(el.getStart(source))
	}
	const onNamespace = (node: ts.Expression | undefined) => !!node && ts.isIdentifier(node) && namespaces.has(node.text)
	const visit = (node: ts.Node): void => {
		if (ts.isPropertyAccessExpression(node) && onNamespace(node.expression) && isDispatcher(node.name)) out.push(node.getStart(source))
		if (ts.isElementAccessExpression(node) && onNamespace(node.expression) && isDispatcher(node.argumentExpression)) out.push(node.getStart(source))
		if (ts.isVariableDeclaration(node) && ts.isObjectBindingPattern(node.name) && onNamespace(node.initializer))
			for (const el of node.name.elements) if (isDispatcher(el.propertyName ?? el.name)) out.push(el.getStart(source))
		ts.forEachChild(node, visit)
	}
	if (namespaces.size) visit(source)
	return out.map((offset) => at + offset)
}

/** The template's Svelte 4 nodes, each with what replaces it. */
const TEMPLATE: Record<string, (node: Node) => string | null> = {
	OnDirective: (node) => `on:${node.name}: use an on${node.name} attribute`,
	SlotElement: () => '<slot>: take a snippet prop and {@render} it',
	LetDirective: (node) => `let:${node.name}: take the value as a snippet parameter`,
	SvelteFragment: () => '<svelte:fragment>: write a {#snippet} block',
	SvelteComponent: () => '<svelte:component>: render the component variable as a tag',
}
/** Tags whose children fill its slots. Elsewhere `slot` is an ordinary attribute or prop. */
const SLOTTED = new Set(['Component', 'SvelteComponent', 'SvelteSelf'])

/** A `slot="…"` on a direct child of a component: the child fills one of the component's named slots. */
function* slotAttributes(fragment: unknown): Generator<Node> {
	for (const parent of nodes(fragment)) {
		if (!parent.type || !SLOTTED.has(parent.type)) continue
		for (const child of (parent.fragment as { nodes: Node[] }).nodes)
			for (const attribute of (child.attributes as Node[] | undefined) ?? []) if (attribute.type === 'Attribute' && attribute.name === 'slot') yield attribute
	}
}
/** The props objects runes replaced. */
const LEGACY_PROPS: Record<string, string> = {
	$$props: '$$props: read props with $props()',
	$$restProps: '$$restProps: take the rest with let { ...rest } = $props()',
}

/** Svelte 4 syntax (`export let`, `$:`, `$$props`, `$$restProps`, `on:`, `let:`, `<slot>`, `slot="…"`, `<svelte:fragment>`, `<svelte:component>`, `createEventDispatcher`) and a `<script>` that isn't TypeScript. */
function svelteProblems(rel: string, text: string): Finding[] {
	const out: Finding[] = []
	const dispatcher = (offset: number) => out.push({ line: lineAt(text, offset), what: 'createEventDispatcher: pass a callback prop' })
	if (!rel.endsWith('.svelte')) {
		dispatcherUses(text, 0).forEach(dispatcher)
		return out
	}
	const ast = parseOnce(rel, text)
	for (const script of [ast.instance, ast.module]) {
		if (!script) continue
		const lang = script.attributes.find((a) => a.name === 'lang')
		const value = lang && Array.isArray(lang.value) && lang.value[0]?.type === 'Text' ? lang.value[0].data : null
		if (value !== 'ts') out.push({ line: lineAt(text, script.start), what: '<script> without lang="ts"' })
		const { start, end } = script.content as unknown as { start: number; end: number }
		dispatcherUses(text.slice(start, end), start).forEach(dispatcher)
	}
	for (const node of nodes(ast.fragment)) {
		const what = node.type ? TEMPLATE[node.type]?.(node) : null
		if (what) out.push({ line: lineAt(text, node.start), what })
	}
	for (const node of slotAttributes(ast.fragment)) out.push({ line: lineAt(text, node.start), what: 'slot="…": pass a snippet prop' })
	for (const node of nodes([ast.fragment, ast.instance?.content, ast.module?.content]))
		if (node.type === 'Identifier' && node.name && Object.hasOwn(LEGACY_PROPS, node.name)) out.push({ line: lineAt(text, node.start), what: LEGACY_PROPS[node.name] })
	for (const node of nodes(ast.instance?.content)) {
		const declaration = node.declaration as Node | null | undefined
		if (node.type === 'ExportNamedDeclaration' && declaration?.type === 'VariableDeclaration' && declaration.kind === 'let') out.push({ line: lineAt(text, node.start), what: 'export let: read props with $props()' })
		if (node.type === 'LabeledStatement' && (node.label as Node).name === '$') out.push({ line: lineAt(text, node.start), what: '$: use $derived or $effect' })
	}
	return out.sort((a, b) => a.line - b.line)
}

// ── Menu surfaces ─────────────────────────────────────────────────────────────────────────────

/** The menu tokens (kit.css) are declared on `[data-slot][data-parasol-menu]`: a surface marked as a menu without a data-slot gets no corners, edge or shadow. */
function menuSlotProblems(rel: string, text: string): Finding[] {
	if (!rel.endsWith('.svelte')) return []
	const ast = parseOnce(rel, text)
	const out: Finding[] = []
	for (const node of nodes(ast.fragment)) {
		const attributes = node.attributes as Node[] | undefined
		if (!attributes || !attributes.some((a) => a.name === 'data-parasol-menu')) continue
		if (!attributes.some((a) => a.name === 'data-slot' || a.type === 'SpreadAttribute')) out.push({ line: lineAt(text, node.start), what: 'data-parasol-menu without data-slot: the menu tokens never reach it' })
	}
	return out
}

// ── Tabs ──────────────────────────────────────────────────────────────────────────────────────

/** Indented with tabs. package-lock.json is npm's to write. */
const TABBED = /\.(?:ts|js|mjs|svelte|css|json|html)$/
const LEFT_TO_NPM = /(?:^|\/)package-lock\.json$/

const K = ts.SyntaxKind
/** Tokens whose text is the file's content, not its layout: a line inside one keeps its own spaces. */
const CONTENT = new Set([K.MultiLineCommentTrivia, K.StringLiteral, K.NoSubstitutionTemplateLiteral, K.TemplateHead, K.TemplateMiddle, K.TemplateTail, K.RegularExpressionLiteral])
/** After one of these a `/` divides; after anything else it starts a regular expression. */
const ENDS_VALUE = new Set([K.Identifier, K.NumericLiteral, K.BigIntLiteral, K.StringLiteral, K.NoSubstitutionTemplateLiteral, K.TemplateTail, K.CloseParenToken, K.CloseBracketToken, K.CloseBraceToken, K.ThisKeyword, K.SuperKeyword, K.TrueKeyword, K.FalseKeyword, K.NullKeyword, K.PlusPlusToken, K.MinusMinusToken])

/** The comments, strings and template literals in a script, as [start, end) offsets from `at`. */
function scriptContent(code: string, at: number): [number, number][] {
	const out: [number, number][] = []
	const scanner = ts.createScanner(ts.ScriptTarget.Latest, false, ts.LanguageVariant.Standard, code)
	// The brace depth at each open `${`, so its `}` goes back into the template.
	const templates: number[] = []
	let depth = 0
	let last: ts.SyntaxKind = K.Unknown
	for (let kind = scanner.scan(); kind !== K.EndOfFileToken; kind = scanner.scan()) {
		if (kind === K.OpenBraceToken) depth++
		else if (kind === K.CloseBraceToken) {
			if (templates.at(-1) === depth) {
				kind = scanner.reScanTemplateToken(false)
				if (kind === K.TemplateTail) templates.pop()
			} else depth--
		} else if ((kind === K.SlashToken || kind === K.SlashEqualsToken) && !ENDS_VALUE.has(last)) kind = scanner.reScanSlashToken()
		if (kind === K.TemplateHead) templates.push(depth)
		if (CONTENT.has(kind)) out.push([at + scanner.getTokenStart(), at + scanner.getTokenEnd()])
		if (kind !== K.WhitespaceTrivia && kind !== K.NewLineTrivia && kind !== K.SingleLineCommentTrivia && kind !== K.MultiLineCommentTrivia) last = kind
	}
	return out
}

/** The parts of a file whose lines keep their own spaces: comments, strings and template literals. */
function contentRanges(rel: string, text: string): [number, number][] {
	const blocks = (re: RegExp) => [...text.matchAll(re)].map((m): [number, number] => [m.index, m.index + m[0].length])
	if (/\.(?:ts|js|mjs)$/.test(rel)) return scriptContent(text, 0)
	if (rel.endsWith('.css')) return blocks(/\/\*[\s\S]*?\*\//g)
	if (/\.(?:svelte|html)$/.test(rel)) {
		const out = [...blocks(/<!--[\s\S]*?-->/g), ...blocks(/\/\*[\s\S]*?\*\//g)]
		for (const m of text.matchAll(/(<script\b[^>]*>)([\s\S]*?)<\/script>/g)) out.push(...scriptContent(m[2], m.index + m[1].length))
		return out
	}
	return []
}

/** Lines indented with a space (alignment after the tabs is fine), outside comments and strings. */
function spaceIndented(rel: string, text: string): number[] {
	const content = contentRanges(rel, text)
	const out: number[] = []
	let offset = 0
	text.split('\n').forEach((line, i) => {
		const first = line.search(/\S/)
		if (line.startsWith(' ') && first >= 0 && !content.some(([start, end]) => offset + first >= start && offset + first < end)) out.push(i + 1)
		offset += line.length + 1
	})
	return out
}

// ── The tests ─────────────────────────────────────────────────────────────────────────────────

describe('dependency pins', () => {
	const workspaces = new Set(['@parasolui/ui'])

	it('finds a range in dependencies or devDependencies, and an exact peer', () => {
		const pkg = { dependencies: { clsx: '^2.1.1', '@parasolui/ui': '*' }, devDependencies: { vite: '~6.4.6', other: '*' }, peerDependencies: { 'bits-ui': '2.19.5' } }
		expect(pinProblems(pkg, workspaces)).toEqual([
			'dependencies: clsx is "^2.1.1", not an exact version',
			'devDependencies: vite is "~6.4.6", not an exact version',
			'devDependencies: other is "*", not an exact version',
			'peerDependencies: bits-ui is pinned to "2.19.5"; a peer is a range (^2.19.5)',
		])
	})

	it('passes exact pins, a workspace package at *, and peer ranges', () => {
		const pkg = { dependencies: { clsx: '2.1.1', '@parasolui/ui': '*' }, devDependencies: { vite: '6.4.6', next: '1.0.0-beta.2' }, peerDependencies: { svelte: '^5.33.0', '@parasolui/ui': '*' } }
		expect(pinProblems(pkg, workspaces)).toEqual([])
	})

	it('holds in every package.json', () => {
		const files = tracked.filter((rel) => /(?:^|\/)package\.json$/.test(rel))
		const pkgs = files.map((rel) => [rel, JSON.parse(read(rel)) as Pkg] as const)
		const names = new Set(pkgs.map(([, pkg]) => pkg.name).filter((name): name is string => Boolean(name)))
		const problems = pkgs.flatMap(([rel, pkg]) => pinProblems(pkg, names).map((p) => `${rel}  ${p}`))
		expect(problems, 'pin direct and dev dependencies to the version package-lock.json has; give a peer a range').toEqual([])
	})
})

// ── The starter, copied out of the repo ─────────────────────────────────────────────────────────

type Deps = Record<string, string>
const depsOf = (pkg: Pkg): Deps => ({ ...((pkg.dependencies ?? {}) as Deps), ...((pkg.devDependencies ?? {}) as Deps) })

/**
 * What a copy of the starter would lack: a peer of one of its kit packages it doesn't list, or a
 * library at another version than the one the kit is tested with (the root's).
 */
function starterProblems(starter: Pkg, root: Pkg, kit: Map<string, Pkg>): string[] {
	const own = depsOf(starter)
	const tested = depsOf(root)
	const out: string[] = []
	for (const name of Object.keys(own).filter((n) => kit.has(n)))
		for (const peer of Object.keys((kit.get(name)!.peerDependencies ?? {}) as Deps))
			if (!(peer in own)) out.push(`${name} needs ${peer}, which the starter doesn't list`)
	for (const [name, version] of Object.entries(own))
		if (!kit.has(name) && name in tested && tested[name] !== version) out.push(`${name} is ${version}; the kit is tested with ${tested[name]}`)
	return out
}

describe('the starter, copied out of the repo', () => {
	it('finds a missing peer and a version that differs from the root', () => {
		const kit = new Map<string, Pkg>([['@parasolui/ui', { peerDependencies: { '@parasolui/tokens': '*', 'bits-ui': '^2.0.0' } }]])
		const root = { dependencies: { 'bits-ui': '2.19.5' }, devDependencies: { vite: '6.4.6' } }
		expect(starterProblems({ dependencies: { '@parasolui/ui': '*' }, devDependencies: { vite: '6.4.5' } }, root, kit)).toEqual([
			"@parasolui/ui needs @parasolui/tokens, which the starter doesn't list",
			"@parasolui/ui needs bits-ui, which the starter doesn't list",
			'vite is 6.4.5; the kit is tested with 6.4.6',
		])
		expect(starterProblems({ dependencies: { '@parasolui/ui': '*', '@parasolui/tokens': '*', 'bits-ui': '2.19.5' }, devDependencies: { vite: '6.4.6' } }, root, kit)).toEqual([])
	})

	it('holds for apps/starter', () => {
		const kit = new Map(tracked.filter((rel) => /^packages\/[^/]+\/package\.json$/.test(rel)).map((rel) => JSON.parse(read(rel)) as Pkg).map((pkg) => [pkg.name!, pkg]))
		expect(starterProblems(JSON.parse(read('apps/starter/package.json')), JSON.parse(read('package.json')), kit)).toEqual([])
	})
})

describe('Svelte 5 syntax, in TypeScript', () => {
	it('finds export let, $:, on:event, <slot>, createEventDispatcher and a script without lang="ts"', () => {
		const svelte = `<script lang="ts">
	import { createEventDispatcher } from 'svelte'
	export let count = 0
	$: double = count * 2
</script>
<script module>
	export const x = 1
</script>
<button on:click={() => count++}>{double}</button>
<slot />`
		expect(svelteProblems('src/A.svelte', svelte).map((f) => `${f.line} ${f.what.split(':')[0]}`)).toEqual([
			'2 createEventDispatcher',
			'3 export let',
			'4 $',
			'6 <script> without lang="ts"',
			'9 on',
			'10 <slot>',
		])
		expect(svelteProblems('src/a.ts', `import { createEventDispatcher, tick } from 'svelte'`)).toHaveLength(1)
	})

	it('finds $$props, $$restProps, let:, slot="…", <svelte:fragment> and <svelte:component>', () => {
		const svelte = `<script lang="ts">
	const all = $$props
	const { a, ...rest } = $$restProps
</script>
<List items={all.items} let:item>
	<p slot="header">Head</p>
	<svelte:fragment slot="footer">{item}</svelte:fragment>
</List>
<svelte:component this={a} {...$$restProps} />`
		expect(svelteProblems('src/A.svelte', svelte).map((f) => `${f.line} ${f.what.split(':')[0]}`)).toEqual([
			'2 $$props',
			'3 $$restProps',
			'5 let',
			'6 slot="…"',
			'7 <svelte',
			'7 slot="…"',
			'9 <svelte',
			'9 $$restProps',
		])
	})

	it('finds createEventDispatcher renamed, re-exported or through a namespace import', () => {
		const svelte = `<script lang="ts">
	import * as svelte from 'svelte'
	const dispatch = svelte.createEventDispatcher()
	const other = svelte['createEventDispatcher']
	const { createEventDispatcher: make } = svelte
</script>`
		expect(svelteProblems('src/A.svelte', svelte).map((f) => f.line)).toEqual([3, 4, 5])
		expect(svelteProblems('src/a.ts', `import { createEventDispatcher as make } from 'svelte'`)).toHaveLength(1)
		expect(svelteProblems('src/a.ts', `export { createEventDispatcher } from 'svelte'`)).toHaveLength(1)
	})

	it('passes createEventDispatcher in a string, a comment or another module', () => {
		const code = `import { tick } from 'svelte'
import { createEventDispatcher } from './events'
// import { createEventDispatcher } from 'svelte'
const note = "import { createEventDispatcher } from 'svelte'"`
		expect(svelteProblems('src/a.ts', code)).toEqual([])
		expect(svelteProblems('src/A.svelte', `<script lang="ts">\n${code}\n</script>`)).toEqual([])
	})

	it('passes runes, event attributes, snippets, a slot prop outside a component, and the words in text or strings', () => {
		const svelte = `<script lang="ts">
	import type { Snippet } from 'svelte'
	let { count = 0, children }: { count?: number; children?: Snippet } = $props()
	const double = $derived(count * 2)
	const note = 'export let and $: are Svelte 4; so are on:click and <slot>'
</script>
<script module lang="ts">
	export const x = 1
</script>
<button onclick={() => count++}>{double}</button>
<p>Write on:click as onclick.</p>
<ul><Row slot={double} /></ul>
{@render children?.()}`
		expect(svelteProblems('src/A.svelte', svelte)).toEqual([])
	})

	it('holds in every component and script', () => {
		// A test's fixtures may quote Svelte 4 on purpose; a .test.svelte component is still checked.
		const problems = tracked
			.filter((rel) => rel.endsWith('.svelte') || (/\.(?:ts|js|mjs)$/.test(rel) && !/\.(?:test|spec)\.[tj]s$/.test(rel)))
			.flatMap((rel) => svelteProblems(rel, read(rel)).map((f) => `${rel}:${f.line}  ${f.what}`))
		expect(problems).toEqual([])
	}, 30_000) // parses every component and script in the repo, which grows with it
})

describe('menu surfaces', () => {
	it('finds a surface marked as a menu with no data-slot, and passes one with a slot or spread props', () => {
		const svelte = `<script lang="ts">
	let { ...rest } = $props()
</script>
<div data-parasol-menu=""></div>
<div data-slot="list" data-parasol-menu=""></div>
<div {...rest} data-parasol-menu=""></div>`
		expect(menuSlotProblems('src/A.svelte', svelte).map((f) => f.line)).toEqual([4])
	})

	it('holds in every component', () => {
		const problems = tracked.filter((rel) => rel.endsWith('.svelte')).flatMap((rel) => menuSlotProblems(rel, read(rel)).map((f) => `${rel}:${f.line}  ${f.what}`))
		expect(problems).toEqual([])
	})
})

describe('tabs', () => {
	it('finds a line indented with spaces, or with a space before its tab', () => {
		const code = 'function f() {\n\treturn 1\n}\nclass A {\n  x = 1\n \ty = 2\n}\n'
		expect(spaceIndented('src/a.ts', code)).toEqual([5, 6])
		expect(spaceIndented('src/A.svelte', '<div>\n  <p>x</p>\n</div>\n<style>\n  p { color: red }\n</style>')).toEqual([2, 5])
		expect(spaceIndented('src/a.css', 'p {\n  color: red;\n}')).toEqual([2])
		expect(spaceIndented('a.json', '{\n  "a": 1\n}')).toEqual([2])
	})

	it('leaves comments, strings, template literals and alignment after the tabs alone', () => {
		const code = `/**
 * A doc comment.
 */
const md = \`---
title: x
author:
  name: Tom
\${'nested ' + \`
  inner\`}
  after
\`
const re = /\`/g
const s = 'a \\
  b'
const sum = 1 +
\t\t  2
`
		expect(spaceIndented('src/a.ts', code)).toEqual([])
		expect(spaceIndented('src/A.svelte', `<!--\n  A comment.\n-->\n<script lang="ts">\n\tconst t = \`\n  kept\n\`\n</script>\n<style>\n\t/*\n\t  note\n\t*/\n</style>`)).toEqual([])
	})

	it('holds in every file that is indented with tabs', () => {
		const problems = tracked.filter((rel) => TABBED.test(rel) && !LEFT_TO_NPM.test(rel)).flatMap((rel) => {
			const lines = spaceIndented(rel, read(rel))
			return lines.length ? [`${rel}: line${lines.length > 1 ? 's' : ''} ${lines.slice(0, 5).join(', ')}${lines.length > 5 ? ` and ${lines.length - 5} more` : ''}`] : []
		})
		expect(problems, 'indent with tabs').toEqual([])
	})
})

// ── What a website or a dependency could reach ────────────────────────────────────────────────

describe('dev server endpoints', () => {
	// A plugin's middleware runs before Vite's host check, so each one brings its own (@parasolui/ui/dev-guard).
	it('go through guarded()', () => {
		const open = tracked
			.filter((rel) => /\.(?:mjs|js|ts)$/.test(rel) && !/\.test\.\w+$/.test(rel))
			.flatMap((rel) => {
				const text = read(rel)
				return [...text.matchAll(/\bmiddlewares\.use\((?!(?:[^\n]*,\s*)?guarded\()[^\n]*/g)].map((m) => `${rel}:${lineAt(text, m.index)}  ${m[0]}`)
			})
		expect(open).toEqual([])
	})
})

describe('workflows', () => {
	const files = tracked.filter((rel) => /^\.github\/(?:workflows|actions)\/.*\.ya?ml$/.test(rel))
	/** Each job's text, by `<file> <job>`. */
	const jobs = files.flatMap((rel) => {
		const [, body = ''] = read(rel).split(/^jobs:\n/m)
		return body.split(/^(?= {2}[\w-]+:\n)/m).filter((job) => /^ {2}[\w-]+:\n/.test(job)).map((job) => ({ name: `${rel} ${job.trim().split(':')[0]}`, steps: job.split(/^(?= {6}- )/m).slice(1), text: job }))
	})
	const privileged = jobs.filter((job) => /^\s+environment:|id-token: write/m.test(job.text))

	it('never run the repo’s dependencies in a job that can publish or deploy', () => {
		expect(privileged.map((job) => job.name)).toEqual(['.github/workflows/deploy-bench.yml deploy', '.github/workflows/release.yml publish'])
		for (const job of privileged)
			for (const step of job.steps) if (/\bnpm (?:ci|install|i|test|run|exec)\b|\bnpx\b|\bvitest\b/.test(step)) expect(step, job.name).toContain('working-directory: apps/bench/deploy')
	})

	it('take only the site’s files from the build that isn’t trusted with the deploy’s token', () => {
		const text = read('.github/workflows/deploy-bench.yml')
		expect([...text.matchAll(/name: bench-site\n\s+path: (\S+)/g)].map((m) => m[1])).toEqual(['apps/bench/deploy/out/public', 'apps/bench/deploy/out/public'])
		const deploy = privileged[0].text
		expect(deploy.indexOf('run: node config.mjs')).toBeGreaterThan(deploy.indexOf('download-artifact'))
		expect(deploy.indexOf('wrangler deploy')).toBeGreaterThan(deploy.indexOf('run: node config.mjs'))
		// The script Wrangler uploads is one the repo has, not one a build could have written.
		expect(tracked).toContain('apps/bench/deploy/worker/missing.mjs')
	})

	it('never run with the repo’s rights on a fork’s code, or put a title or branch name in a command', () => {
		for (const rel of files) {
			const text = read(rel)
			expect(text, rel).not.toMatch(/^\s*(?:pull_request_target|workflow_run)\b/m)
			// A value goes in `env:` and is read as "$NAME": written into a command it would run as code.
			for (const [run] of text.matchAll(/^([ ]{6,})(?:- )?run:.*(?:\n\1[ ]{2,}.*)*/gm)) expect(run, rel).not.toMatch(/\$\{\{\s*(?:github\.(?:event|head_ref|ref_name)|inputs)\b/)
		}
	})

	it('give the private names to one step that runs no package', () => {
		const steps = jobs.flatMap((job) => job.steps).filter((step) => /secrets\.PRIVATE_WORDS/.test(step))
		expect(steps).toHaveLength(1)
		expect(steps[0]).toMatch(/run: node packages\/checks\/bin\/private-words\.mjs\n/)
	})
})
