import { describe, expect, it } from 'vitest'
import type { Element, Root, RootContent } from 'hast'
import { codeLines, codeTokens, grammarFor, highlightCode, highlightNow } from './highlight'

const classes = (root: Root | null) => {
	const out = new Set<string>()
	const walk = (nodes: RootContent[]) =>
		nodes.forEach((n) => {
			if (n.type !== 'element') return
			for (const c of ((n as Element).properties.className as string[]) ?? []) out.add(c)
			walk((n as Element).children)
		})
	if (root) walk(root.children)
	return out
}
const text = (root: Root | null): string =>
	root ? root.children.map(function t(n: RootContent): string {
		return n.type === 'text' ? n.value : n.type === 'element' ? n.children.map(t).join('') : ''
	}).join('') : ''

describe('highlightCode', () => {
	it('maps fence names to grammars', () => {
		expect(grammarFor('ts')).toBe('typescript')
		expect(grammarFor('Svelte')).toBe('xml')
		expect(grammarFor('zsh')).toBe('bash')
		expect(grammarFor('brainfuck')).toBeNull()
	})

	it('highlights a named language and keeps the text exactly', async () => {
		const code = 'const n: number = 42 // the answer'
		const root = await highlightCode(code, 'ts')
		expect(text(root)).toBe(code)
		expect([...classes(root)]).toEqual(expect.arrayContaining(['hljs-keyword', 'hljs-number', 'hljs-comment']))
	})

	it('highlights the script inside a Svelte component', async () => {
		const root = await highlightCode('<script>\n\tlet count = $state(0)\n</script>\n<p>{count}</p>', 'svelte')
		expect([...classes(root)]).toEqual(expect.arrayContaining(['hljs-tag', 'hljs-keyword']))
	})

	it('leaves plain text, unknown languages and unsure guesses plain', async () => {
		expect(await highlightCode('npm ERR! missing script', 'text')).toBeNull()
		expect(await highlightCode('+++[>+<-]', 'brainfuck')).toBeNull()
		expect(await highlightCode('hello there', '')).toBeNull()
	})

	it('guesses an unlabelled block when it is sure', async () => {
		const root = await highlightCode('def greet(name):\n    """Say hi."""\n    return f"Hello, {name}"\n\nimport os\nprint(greet(os.getlogin()))', '')
		expect(root?.data?.language).toBe('python')
	})
})

describe('codeLines', () => {
	it('splits plain code into lines, without an empty last line', () => {
		expect(codeLines('a\n\nb\n', null)).toEqual([[{ text: 'a', cls: '' }], [], [{ text: 'b', cls: '' }]])
	})

	it('carries a span that crosses lines onto each line', async () => {
		const code = 'const a = 1 /* one\ntwo */'
		const lines = codeLines(code, await highlightCode(code, 'js'))
		expect(lines).toHaveLength(2)
		expect(lines[1]).toEqual([{ text: 'two */', cls: 'hljs-comment' }])
		expect(lines.map((l) => l.map((r) => r.text).join('')).join('\n')).toBe(code)
	})
})

describe('highlightNow', () => {
	it('is null for plain text, no language or one with no grammar, without guessing', () => {
		expect(highlightNow('const a = 1', '')).toBeNull()
		expect(highlightNow('const a = 1', 'text')).toBeNull()
		expect(highlightNow('x', 'brainfuck')).toBeNull()
	})

	it('waits for the grammar the first time, then answers at once', async () => {
		const first = highlightNow('fn main() {}', 'rs')
		if (first instanceof Promise) await first
		const tree = highlightNow('fn main() {}', 'rs')
		expect(tree).not.toBeInstanceOf(Promise)
		expect(classes(tree as Root)).toContain('hljs-keyword')
	})
})

describe('codeTokens', () => {
	it('covers the code in order, each stretch with its innermost classes', async () => {
		const code = 'const s = "hi" // note'
		const root = await highlightCode(code, 'js')
		const tokens = codeTokens(root!)
		expect(tokens.map((t) => code.slice(t.from, t.to)).join('')).toBe(code)
		expect(tokens.find((t) => code.slice(t.from, t.to) === 'const')?.cls).toBe('hljs-keyword')
		expect(tokens.find((t) => code.slice(t.from, t.to) === '"hi"')?.cls).toBe('hljs-string')
		for (let i = 1; i < tokens.length; i++) expect(tokens[i].from).toBe(tokens[i - 1].to)
	})
})
