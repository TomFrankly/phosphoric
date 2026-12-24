<!--
  @component
  A page's Markdown as plain text to edit: the source mode beside the rich page (Obsidian's Source
  mode, Typora's Source Code Mode). CodeMirror 6 with the Markdown language, raw HTML in it
  (comments, embeds, `<details>`) highlighted as HTML, ⌘F to find and replace, long lines wrapped.

  CodeMirror loads only when this first shows (`import()`, its own chunk), so an app that has the
  part but never shows it never loads it. Until it has loaded (a moment), the text shows as it will
  be, in the same font and lines, so nothing jumps.

  - `value` is the Markdown; `onchange` gets the whole text after each change. A new `value` from
    outside (another version came in) comes in as what it changes, keeping what was typed since; the
    parent handing back what it was given, late or not, changes nothing. Another file's text replaces
    the text and its undo: give each file its own editor (`{#key id}`) so nothing of one reaches another.
    Lines end as the file's do (Windows line endings stay).
  - `shared`: the same text is edited in another editor too (a second pane). Its edits come in as
    just what changed: this editor's caret, selection, scroll and undo stay put.
  - `language` edits another language in place of Markdown (a code file): a CodeMirror language such
    as `javascript()`, colored with the theme's code syntax tokens unless it brings its own colors;
    `[]` is plain text. `extensions` adds the app's own CodeMirror extensions (line numbers, a
    minimap). A new value of either swaps in place, keeping the text, caret, scroll and undo.
  - Colours are the kit's tokens (the page's text and background, the code syntax colours), in
    every theme. The size and line spacing follow the app's text settings for the page
    (`--parasol-editor-scale`, `--parasol-editor-line`), and the column is the host's (PageShell's text
    width). `font`: `'mono'` (default, as GitHub and Typora show source) or `'text'`, the page's font.
  - Keyboard: Tab indents; Escape then Tab leaves the editor (CodeMirror's way out), so the editor
    never traps focus. `label` is its accessible name.
  - `onready` hands over the editor (MarkdownSourceHandle): `find()`, `focus()`, `lineAtY(y)` /
    `lineBox(line)` to keep a place when switching to and from the rich page, `select(line)`.
  - Should CodeMirror fail to load (offline, a deploy replaced the chunk), the text is a plain text
    field instead, still editable.
-->
<script lang="ts">
	import { onDestroy, untrack } from 'svelte'
	import type { Extension } from '@codemirror/state'
	import type { MarkdownSourceHandle } from './types'

	let {
		value,
		label,
		onchange,
		onready,
		wrap = true,
		spellcheck = true,
		readOnly = false,
		placeholder,
		font = 'mono',
		shared = false,
		language,
		extensions,
		class: className = '',
		...rest
	}: {
		/** The Markdown text. A new value from outside (another version came in) merges in, keeping what was typed since; another file's replaces the text. Use `{#key id}` around it for each file. */
		value: string
		/** The editor's accessible name. */
		label: string
		/** Gets the whole text after each change. */
		onchange?: (text: string) => void
		/** Gets the editor's handle once it has loaded: `find()`, `focus()`, `lineAtY(y)`, `lineBox(line)` and `select(line)`. */
		onready?: (handle: MarkdownSourceHandle) => void
		/** Wraps long lines. Default: true. */
		wrap?: boolean
		/** Turns on the browser's spell check, and on a touch screen the keyboard's autocorrect and capitals too. Default: true. */
		spellcheck?: boolean
		/** The text can be read, selected and copied, not changed. */
		readOnly?: boolean
		/** Shown while the text is empty. */
		placeholder?: string
		/** Monospaced (default) or the page's own font. */
		font?: 'mono' | 'text'
		/** The text is edited in another editor too: a new value merges in, keeping this one's caret, scroll and undo. */
		shared?: boolean
		/** The language in place of Markdown, to edit a code file: a CodeMirror language (`javascript()`), colored with the theme's code syntax tokens unless it brings its own; `[]` for plain text. Default: Markdown. A new one swaps in place. */
		language?: Extension
		/** The app's own CodeMirror extensions, after the editor's (line numbers, a minimap). A new list swaps in place, keeping the text, caret, scroll and undo. */
		extensions?: Extension
		/** Classes added to the root element. */
		class?: string
		[attr: `data-${string}`]: unknown
	} = $props()

	let host = $state<HTMLDivElement>()
	let made: { setText(text: string): void; setLanguage(language: Extension | undefined): void; setExtensions(extensions: Extension | undefined): void; destroy(): void } | null = null
	let failed = $state(false)
	let ready = $state(false)
	let gone = false

	/** The options read when the editor is made (and again for a new text): always the current props. */
	const options = {
		get value() {
			return value
		},
		get label() {
			return label
		},
		get wrap() {
			return wrap
		},
		get spellcheck() {
			return spellcheck
		},
		get readOnly() {
			return readOnly
		},
		get placeholder() {
			return placeholder
		},
		get shared() {
			return shared
		},
		get language() {
			return language
		},
		get extensions() {
			return extensions
		},
		onchange: (text: string) => onchange?.(text),
	}

	$effect(() => {
		const el = host
		if (!el || made || failed) return
		untrack(() => {
			import('./source-view').then(
				(m) => {
					if (gone) return
					const v = m.createSourceView(el, options)
					made = v
					ready = true
					onready?.(v.handle)
				},
				() => {
					if (!gone) failed = true
				},
			)
		})
	})

	// A new text from outside (another version came in) reaches the editor's.
	$effect(() => {
		const text = value
		if (ready) untrack(() => made?.setText(text))
	})

	// A new language or new extensions from the app swap in place (the same ones change nothing).
	$effect(() => {
		const next = language
		if (ready) untrack(() => made?.setLanguage(next))
	})
	$effect(() => {
		const next = extensions
		if (ready) untrack(() => made?.setExtensions(next))
	})

	onDestroy(() => {
		gone = true
		made?.destroy()
		made = null
	})
</script>

<div class="parasol-source {className}" class:parasol-source-text={font === 'text'} aria-busy={!ready && !failed} data-ready={ready || undefined} {...rest}>
	{#if failed}
		<textarea class="parasol-source-fallback" aria-label={label} {spellcheck} readonly={readOnly} {placeholder} {value} oninput={(e) => onchange?.(e.currentTarget.value)}></textarea>
	{:else}
		<div bind:this={host} class="parasol-source-host"></div>
		{#if !ready}
			<!-- The text as it will show, while CodeMirror loads: no jump when it comes. -->
			<pre class="parasol-source-wait">{value}</pre>
		{/if}
	{/if}
</div>

<style>
	.parasol-source {
		--parasol-source-font: var(--parasol-font-mono, ui-monospace, monospace);
		--parasol-source-line: var(--parasol-editor-line, calc(var(--parasol-leading-page-body, 26px) * var(--parasol-editor-scale, 1)));
		min-width: 0;
		color: var(--foreground);
		font-size: calc(var(--parasol-type-page-body, 16px) * var(--parasol-editor-scale, 1) * 0.9);
	}
	.parasol-source-text {
		--parasol-source-font: var(--parasol-editor-font, inherit);
	}
	.parasol-source-wait,
	.parasol-source-fallback {
		display: block;
		width: 100%;
		margin: 0;
		padding: 0;
		font-family: var(--parasol-source-font);
		font-size: inherit;
		line-height: var(--parasol-source-line);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		color: inherit;
		background: transparent;
	}
	.parasol-source-fallback {
		min-height: 60vh;
		border: none;
		resize: vertical;
		field-sizing: content;
	}
</style>
