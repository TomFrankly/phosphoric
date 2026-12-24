<!--
  A block of code (rule 109): the code surface with its
  language at the top, and a hover bar in its corner (the kit ActionBar) with Copy, Wrap / Unwrap
  lines and, for a block taller than COLLAPSE_HEIGHT, Collapse / Expand. It is expanded unless
  you ask for it collapsed (`collapsed`); a collapsed block shows its first lines over a fade with
  a Show all button. Lines wrap unless `wrap` is off, when long ones scroll sideways. The code is
  selectable (content, rule 107).

  Lines are numbered (`lineNumbers`, on; a one-line block shows none) in a gutter with no rule
  beside it, and the line under the pointer tints. The numbers are CSS, so selecting or copying
  the code never picks them up.

  The code is highlighted (`highlight`, on) by lowlight: the language's grammar loads the first
  time it is needed, and the result is drawn as elements, never as an HTML string. Colours are the
  theme's --parasol-code-syntax-* tokens. With no language a confident guess is highlighted, else the
  block stays plain; `language="text"` is always plain. Turn `highlight` off while the code is
  still arriving (a streaming answer), and on once it is whole. Search words: code, snippet, pre,
  source, syntax, highlighting, lowlight.

    <CodeBlock code={source} language="ts" />
    <CodeBlock code={log} language="text" collapsed wrap={false} />
-->
<script lang="ts" module>
	/** Past this height (px) a block offers Collapse. */
	export const COLLAPSE_HEIGHT = 252
</script>

<script lang="ts">
	import { ActionBar, type BarAction } from '../action-bar'
	import { Button } from '../button'
	import ParasolIcon from '../../icon.svelte'
	import { kitHost } from '../../host'
	import type { Root } from 'hast'
	import { codeLines, highlightCode } from './highlight'

	let {
		code,
		language = '',
		wrap = $bindable(true),
		collapsed = $bindable(false),
		label = 'Code',
		highlight = true,
		lineNumbers = true,
		class: cls = '',
	}: {
		/** The code to show, as plain text. */
		code: string
		/** Shown at the top ("ts", "bash"); empty shows `label`. */
		language?: string
		/** Long lines wrap; off, they scroll sideways. */
		wrap?: boolean
		/** Starts clipped to its first lines (only when it is tall enough to collapse). */
		collapsed?: boolean
		/** What the block is called when it has no language, and the bar's name. */
		label?: string
		/** Color the code by its language. Off while it is still streaming in. */
		highlight?: boolean
		/** Number the lines (a one-line block never shows its 1). */
		lineNumbers?: boolean
		/** Classes added to the block. */
		class?: string
	} = $props()

	/** The highlighted code, for exactly `code` (a stale tree never shows over new text). */
	let tree = $state<{ code: string; root: Root } | null>(null)
	$effect(() => {
		const source = code
		const lang = language
		if (!highlight) return
		let live = true
		void highlightCode(source, lang).then(
			(root) => {
				if (live) tree = root ? { code: source, root } : null
			},
			() => {
				if (live) tree = null
			},
		)
		return () => {
			live = false
		}
	})
	const shown = $derived(highlight && tree?.code === code ? tree.root : null)

	let root = $state<HTMLElement | null>(null)
	let pre = $state<HTMLElement | null>(null)
	/** Taller than COLLAPSE_HEIGHT, so Collapse / Expand is offered. */
	let tall = $state(false)
	let copied = $state(false)
	let timer: ReturnType<typeof setTimeout> | undefined
	$effect(() => () => clearTimeout(timer))

	$effect(() => {
		const el = pre
		if (!el) return
		const measure = () => (tall = el.scrollHeight > COLLAPSE_HEIGHT)
		measure()
		const watch = new ResizeObserver(measure)
		watch.observe(el)
		const code = el.firstElementChild
		if (code) watch.observe(code)
		return () => watch.disconnect()
	})

	const clipped = $derived(collapsed && tall)
	/** The code as lines of runs, highlighted when the tree is ready. */
	const rows = $derived(codeLines(code, shown))
	const lines = $derived(rows.length)
	const numbered = $derived(lineNumbers && lines > 1)
	const testid = 'code-block-actions'

	async function copy() {
		let ok = true
		try {
			await navigator.clipboard.writeText(code)
		} catch {
			ok = false
		}
		const button = root?.querySelector<HTMLElement>(`[data-testid="${testid}-copy"]`)
		if (ok && button) kitHost().confirmTooltip?.(button, 'Copied')
		copied = ok
		clearTimeout(timer)
		timer = setTimeout(() => (copied = false), 1500)
	}

	const actions = $derived.by((): BarAction[] => {
		const list: BarAction[] = [
			{ id: 'copy', label: 'Copy code', icon: copied ? 'lucide:check' : 'lucide:copy', run: copy },
			{
				id: 'wrap',
				label: 'Wrap lines',
				labelNow: () => (wrap ? 'Unwrap lines' : 'Wrap lines'),
				icon: 'lucide:text-wrap',
				run: () => (wrap = !wrap),
			},
		]
		if (tall)
			list.push({
				id: 'collapse',
				label: 'Collapse',
				labelNow: () => (collapsed ? 'Expand' : 'Collapse'),
				icon: collapsed ? 'lucide:chevron-down' : 'lucide:chevron-up',
				run: () => (collapsed = !collapsed),
			})
		return list
	})
</script>

<div
	bind:this={root}
	class="parasol-code-block {cls}"
	data-wrap={wrap || undefined}
	data-collapsed={clipped || undefined}
	data-language={language}
	data-highlighted={shown ? '' : undefined}
	data-numbered={numbered ? '' : undefined}
	style:--code-digits={String(lines).length}
	data-code-block="">
	<div class="parasol-code-block-head">{language || label}</div>
	<pre
		bind:this={pre}
		data-selectable=""><code
			>{#each rows as row, n (n)}<span
					class="parasol-code-line"
					data-line={n + 1}
					>{#each row as run, r (r)}{#if run.cls}<span class={run.cls}>{run.text}</span>{:else}{run.text}{/if}{/each}</span
				>{/each}</code
		></pre>
	{#if clipped}
		<div class="parasol-code-block-fade">
			<Button
				variant="outline"
				size="sm"
				class="shadow-parasol-sm"
				data-code-show-all=""
				onclick={() => (collapsed = false)}>
				<ParasolIcon name="lucide:chevron-down" />Show all {lines} lines
			</Button>
		</div>
	{/if}
	<ActionBar
		label={language ? `${language} code` : label}
		{actions}
		data-testid={testid} />
</div>

<style>
	.parasol-code-block {
		position: relative;
		border-radius: var(--radius-lg);
		background: var(--parasol-code-bg);
		color: var(--parasol-code-fg, var(--foreground));
	}
	/* The edge is drawn over the code, so a line scrolled sideways or clipped by Collapse never
	   paints across it. */
	.parasol-code-block::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		box-shadow: inset 0 0 0 1px var(--parasol-code-edge);
		pointer-events: none;
	}
	.parasol-code-block-head {
		display: flex;
		align-items: center;
		height: 2rem;
		padding: 0 var(--parasol-inset);
		font-size: var(--parasol-type-caption);
		color: var(--muted-foreground);
		user-select: none;
	}
	.parasol-code-block pre {
		margin: 0;
		padding: 0 var(--parasol-inset) var(--parasol-inset);
		overflow-x: auto;
		overscroll-behavior-x: none;
		font-family: var(--parasol-font-mono);
		font-size: var(--parasol-type-label);
		line-height: 1.5;
		tab-size: 2;
		white-space: pre;
		user-select: text; /* select-ok: code is content to read and copy (rule 107) */
	}
	.parasol-code-block[data-wrap] pre {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.parasol-code-block pre code {
		font: inherit;
		background: none;
		padding: 0;
		box-shadow: none;
	}
	/* Lines: each its own row, so the pointer's line can tint across the block and a line that
	   wraps stays beside its number. The rows reach into the block's side padding, and with Wrap
	   off they stretch to the longest line, so the tint spans a scrolled line too. */
	.parasol-code-block pre code {
		display: grid;
		min-width: 100%;
		margin-inline: calc(-1 * var(--parasol-inset));
		width: calc(100% + 2 * var(--parasol-inset));
	}
	.parasol-code-block:not([data-wrap]) pre code {
		width: max-content;
		min-width: calc(100% + 2 * var(--parasol-inset));
	}
	.parasol-code-block :global(.parasol-code-line) {
		position: relative;
		display: block;
		min-height: 1lh;
		padding-inline: var(--parasol-inset);
	}
	@media (hover: hover) {
		.parasol-code-block :global(.parasol-code-line:hover) {
			background: var(--parasol-tint-hover);
		}
	}
	/* Numbers: drawn by CSS, so selecting or copying the code never picks them up. No rule between
	   them and the code: the gap and their muted colour set them apart. */
	.parasol-code-block[data-numbered] {
		--code-gutter: calc(var(--code-digits) * 1ch + 1.25rem);
	}
	.parasol-code-block[data-numbered] :global(.parasol-code-line) {
		padding-inline-start: calc(var(--parasol-inset) + var(--code-gutter));
	}
	.parasol-code-block[data-numbered] :global(.parasol-code-line::before) {
		content: attr(data-line);
		position: absolute;
		inset-inline-start: var(--parasol-inset);
		width: calc(var(--code-digits) * 1ch);
		text-align: end;
		color: var(--muted-foreground);
		opacity: 0.6;
		user-select: none;
	}
	/* focus-ok: a pointer aid that hides nothing (the number is always shown); lines aren't focusable. */
	.parasol-code-block[data-numbered] :global(.parasol-code-line:hover::before) {
		color: var(--foreground);
		opacity: 1;
	}
	/* Highlighting: highlight.js's token classes on the theme's syntax tokens. */
	.parasol-code-block :global(:is(.hljs-keyword, .hljs-built_in, .hljs-literal, .hljs-selector-tag, .hljs-meta.hljs-keyword, .hljs-doctag, .hljs-type)) {
		color: var(--parasol-code-syntax-keyword);
	}
	.parasol-code-block :global(:is(.hljs-string, .hljs-regexp, .hljs-template-tag, .hljs-addition, .hljs-meta.hljs-string, .hljs-symbol, .hljs-bullet)) {
		color: var(--parasol-code-syntax-string);
	}
	.parasol-code-block :global(:is(.hljs-number, .hljs-variable.constant_, .hljs-selector-id, .hljs-selector-class, .hljs-link)) {
		color: var(--parasol-code-syntax-number);
	}
	.parasol-code-block :global(:is(.hljs-comment, .hljs-quote, .hljs-meta, .hljs-deletion)) {
		color: var(--parasol-code-syntax-comment);
	}
	.parasol-code-block :global(.hljs-comment) {
		font-style: italic;
	}
	.parasol-code-block :global(:is(.hljs-title, .hljs-section, .hljs-name, .hljs-title.function_, .hljs-title.class_)) {
		color: var(--parasol-code-syntax-title);
	}
	.parasol-code-block :global(:is(.hljs-attr, .hljs-attribute, .hljs-property, .hljs-params, .hljs-selector-attr, .hljs-selector-pseudo, .hljs-template-variable, .hljs-variable)) {
		color: var(--parasol-code-syntax-attr);
	}
	.parasol-code-block :global(.hljs-emphasis) {
		font-style: italic;
	}
	.parasol-code-block :global(.hljs-strong) {
		font-weight: 600;
	}
	/* Collapsed: its first lines, fading into the block, with Show all on the fade. */
	/* The clip is the pre's content edge, not its padding edge, so no part of the next line shows
	   in the padding under the fade. */
	.parasol-code-block[data-collapsed] pre {
		max-height: calc(240px - 2rem);
		overflow-y: hidden;
		clip-path: inset(0 0 var(--parasol-inset) 0);
	}
	.parasol-code-block-fade {
		position: absolute;
		inset: auto 0 0;
		display: flex;
		align-items: flex-end;
		justify-content: center;
		height: 4.5rem;
		padding-bottom: var(--parasol-gap);
		border-radius: 0 0 var(--radius-lg) var(--radius-lg);
		background: linear-gradient(to bottom, transparent, var(--parasol-code-bg) 70%);
	}
</style>
