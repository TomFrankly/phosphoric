<!--
  A chat answer's Markdown, drawn as reading text: room between
  paragraphs, a small heading scale, quiet inline code, tables (the kit ContentTable, with Copy as
  Markdown), quotes and code blocks (the kit
  CodeBlock: Copy, Wrap, Collapse on hover, expanded unless `collapseCode`). The text is escaped before any markup is added (markdown.ts), and a link opens in a new
  tab only when it is http(s) or mailto. The text is selectable (content, rule 107).

    <ChatMarkdown text={answer} />
-->
<script lang="ts">
	import { CodeBlock } from '../components/code-block'
	import { ContentTable } from '../components/content-table'
	import { parseMarkdown, type ChatBlock, type ChatList } from './markdown'
	import { FreshClock, freshHtml, htmlText } from './fresh-text'

	let {
		text,
		collapseCode = false,
		fade = false,
		class: cls = '',
	}: {
		/** The Markdown to draw. It is escaped before any markup is added. */
		text: string
		/** Tall code blocks start collapsed (they start expanded: code asked for is code to read). */
		collapseCode?: boolean
		/** New words fade in as `text` grows (ChatAnswer sets it while an answer streams). */
		fade?: boolean
		/** Classes added to the text's wrapper. */
		class?: string
	} = $props()

	/** Each inline HTML string in reading order (the order they're drawn), replaced by `fn`'s. */
	function mapInline(list: ChatBlock[], fn: (html: string) => string): ChatBlock[] {
		const mapList = (l: ChatList): ChatList => ({
			...l,
			items: l.items.map((item) => ({ html: fn(item.html), children: item.children && mapList(item.children) })),
		})
		return list.map((b): ChatBlock => {
			switch (b.type) {
				case 'p':
				case 'h':
					return { ...b, html: fn(b.html) }
				case 'list':
					return { ...b, list: mapList(b.list) }
				case 'quote':
					return { ...b, blocks: mapInline(b.blocks, fn) }
				case 'table':
					return { ...b, head: b.head.map(fn), rows: b.rows.map((row) => row.map(fn)) }
				default:
					return b
			}
		})
	}

	// The fade (fresh-text.ts): age the text against the last render's, then wrap the young words.
	const clock = new FreshClock()
	const blocks = $derived.by(() => {
		const parsed = parseMarkdown(text)
		if (!fade) return parsed
		let all = ''
		mapInline(parsed, (html) => ((all += htmlText(html)), html))
		clock.update(all)
		let offset = 0
		return mapInline(parsed, (html) => {
			const fresh = freshHtml(html, offset, clock)
			offset += fresh.length
			return fresh.html
		})
	})
</script>

{#snippet list(l: ChatList)}
	{#if l.ordered}
		<ol start={l.start === 1 ? undefined : l.start}>
			{#each l.items as item, i (i)}
				<li>{@html item.html}{#if item.children}{@render list(item.children)}{/if}</li>
			{/each}
		</ol>
	{:else}
		<ul>
			{#each l.items as item, i (i)}
				<li>{@html item.html}{#if item.children}{@render list(item.children)}{/if}</li>
			{/each}
		</ul>
	{/if}
{/snippet}

{#snippet render(blocks: ChatBlock[])}
	{#each blocks as block, i (i)}
		{#if block.type === 'p'}
			<p>{@html block.html}</p>
		{:else if block.type === 'h'}
			<svelte:element this={`h${block.level + 1}`} data-level={block.level}>{@html block.html}</svelte:element>
		{:else if block.type === 'list'}
			{@render list(block.list)}
		{:else if block.type === 'quote'}
			<blockquote>{@render render(block.blocks)}</blockquote>
		{:else if block.type === 'hr'}
			<hr />
		{:else if block.type === 'table'}
			<ContentTable class="chat-md-table">
				<table>
					<thead>
						<tr>
							{#each block.head as cell, c (c)}<th style:text-align={block.align[c]}>{@html cell}</th>{/each}
						</tr>
					</thead>
					<tbody>
						{#each block.rows as row, r (r)}
							<tr>
								{#each row as cell, c (c)}<td style:text-align={block.align[c]}>{@html cell}</td>{/each}
							</tr>
						{/each}
					</tbody>
				</table>
			</ContentTable>
		{:else if block.type === 'code'}
			<CodeBlock
				code={block.text}
				language={block.lang}
				collapsed={collapseCode}
				highlight={!block.open}
				class="chat-md-code" />
		{/if}
	{/each}
{/snippet}

<div
	class="chat-md {cls}"
	data-selectable=""
	data-chat-markdown="">
	{@render render(blocks)}
</div>

<style>
	.chat-md {
		font-size: var(--parasol-type-body);
		line-height: 1.6;
		color: var(--foreground);
		overflow-wrap: anywhere;
		user-select: text; /* select-ok: an answer is content to read and copy from (rule 107) */
	}
	.chat-md :global(:is(p, ul, ol, blockquote, .chat-md-table, .chat-md-code)) {
		margin: 0 0 0.85em;
		text-wrap: pretty;
	}
	/* A table stands a little apart from the text around it, its Copy tab inside that room. */
	.chat-md :global(.chat-md-table) {
		margin: 1.1em 0 1.3em;
	}
	.chat-md :global(:is(ul, ol)) {
		padding-left: 1.4em;
	}
	.chat-md :global(ul) {
		list-style: disc;
	}
	.chat-md :global(ol) {
		list-style: decimal;
	}
	.chat-md :global(li) {
		margin: 0 0 0.3em;
	}
	.chat-md :global(li > :is(ul, ol)) {
		margin: 0.3em 0 0;
	}
	.chat-md :global(:is(h2, h3, h4, h5)) {
		margin: 1.4em 0 0.45em;
		font-weight: 600;
		letter-spacing: -0.01em;
		line-height: 1.3;
		text-wrap: balance;
	}
	.chat-md :global([data-level='1']) {
		font-size: 1.3em;
	}
	.chat-md :global([data-level='2']) {
		font-size: 1.15em;
	}
	.chat-md :global(:is([data-level='3'], [data-level='4'])) {
		font-size: 1em;
	}
	/* A new word fades in, from the age fresh-text.ts gives it (its animation-delay): its colour,
	   from transparent to the one it inherits, so a link or code keeps its own. Colour, not
	   opacity: an opacity animation runs on the compositor, which started a just-made span late, so
	   a word at the start of a new line showed at full strength for a few frames. */
	.chat-md :global(.chat-fresh) {
		animation: chat-fresh 500ms ease-out both;
	}
	@keyframes -global-chat-fresh {
		from {
			color: transparent;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.chat-md :global(.chat-fresh) {
			animation: none;
		}
	}
	.chat-md > :global(:first-child) {
		margin-top: 0;
	}
	.chat-md > :global(:last-child) {
		margin-bottom: 0;
	}
	.chat-md :global(strong) {
		font-weight: 600;
	}
	.chat-md :global(blockquote) {
		padding-left: 0.85em;
		box-shadow: inset 2px 0 0 var(--border);
		color: var(--muted-foreground);
	}
	.chat-md :global(blockquote > :last-child) {
		margin-bottom: 0;
	}
	.chat-md :global(:not(pre) > code) {
		padding: 0.1em 0.35em;
		border-radius: var(--parasol-radius-6);
		background: var(--parasol-code-well);
		box-shadow: inset 0 0 0 1px var(--parasol-code-inline-edge);
		font-family: var(--parasol-font-mono);
		font-size: 0.88em;
	}
	.chat-md :global(a) {
		color: var(--foreground);
		text-decoration: underline;
		text-decoration-thickness: 1px;
		text-decoration-color: color-mix(in oklch, currentColor 40%, transparent);
		text-underline-offset: 0.18em;
	}
	@media (hover: hover) {
		.chat-md :global(a:hover) {
			text-decoration-color: currentColor;
		}
	}
	.chat-md :global(hr) {
		margin: 1.2em 0;
		border: 0;
		border-top: 1px solid var(--border);
	}
</style>
