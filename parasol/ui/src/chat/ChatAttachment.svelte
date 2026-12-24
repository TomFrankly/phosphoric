<!--
  A file that goes with a message. Two looks:

  - `chip` (default): a row with its icon (or a thumbnail), its name, cut in the middle so the
    extension shows, and its size.
  - `tile`: a square card above the composer's text (or above a sent bubble). A picture shows
    whole inside it (double-click opens it large); any other file shows its name and its extension as a badge.
    With `excerpt` it is a piece of text instead of a file (a quote picked from a page): the text,
    cut after four lines, over its `name` ("From Sam").

  `busy` turns a spinner over it while it uploads. With `onremove` it has a remove button: at the
  end of a chip, and on a tile's corner, shown while the tile is pointed at or holds focus (always
  on a touch screen). In a sent message it has none.

    <ChatAttachment name="Q3 report.pdf" size={482113} onremove={() => remove(file)} />
    <ChatAttachment variant="tile" name="screenshot.png" thumbnail={url} onremove={() => remove(file)} />
-->
<script lang="ts">
	import { Button } from '../components/button'
	import ParasolIcon from '../icon.svelte'
	import type { IconName } from '../icons'
	import { shellTooltip } from '../desktop/shellTooltip.svelte'
	import { lightbox } from '../lightbox/attach'
	import { formatBytes } from '@parasolui/uploads/kinds'

	let {
		name,
		size,
		icon,
		thumbnail,
		excerpt,
		variant = 'chip',
		busy = false,
		onremove,
		class: cls = '',
	}: {
		/** The file's name, cut in the middle so its extension shows. With `excerpt`, where the text came from ("From Sam"). */
		name: string
		/** Bytes. */
		size?: number
		/** The icon in place of the one picked from the file's extension. */
		icon?: IconName
		/** A picture's URL, drawn in the icon's place (a chip) or filling the card (a tile). */
		thumbnail?: string
		/** A piece of text in place of a file: a tile shows it, with `name` under it as where it came from. */
		excerpt?: string
		/** `chip`: a row with the name and size. `tile`: a square card, for a composer or a sent message. */
		variant?: 'chip' | 'tile'
		/** It is still uploading: a spinner over it. */
		busy?: boolean
		/** Shows the remove button. */
		onremove?: () => void
		/** Classes added to the chip or tile. */
		class?: string
	} = $props()

	const ext = $derived(/\.([a-z0-9]{1,6})$/i.exec(name)?.[1]?.toLowerCase() ?? '')
	const stem = $derived(ext ? name.slice(0, -(ext.length + 1)) : name)
	const fileIcon = $derived<IconName>(
		icon ?? (excerpt !== undefined ? 'lucide:text-quote' : /^(png|jpe?g|gif|webp|svg|avif|heic)$/.test(ext) ? 'lucide:image' : 'lucide:file-text'),
	)

</script>

{#if variant === 'tile'}
	<div
		class="chat-tile {cls}"
		data-chat-attachment={name}
		data-variant="tile"
		data-busy={busy || undefined}
		aria-busy={busy || undefined}>
		{#if excerpt !== undefined}
			<div class="chat-tile-file">
				<span class="chat-tile-excerpt">{excerpt}</span>
				<span class="chat-tile-from">
					<ParasolIcon
						name="lucide:text-quote"
						class="size-3 shrink-0" />
					<span class="truncate">{name}</span>
				</span>
			</div>
		{:else if thumbnail}
			<img
				class="chat-tile-picture"
				src={thumbnail}
				alt={name}
				draggable="false"
				{@attach lightbox()} />
		{:else}
			<div class="chat-tile-file">
				<span class="chat-tile-name">{name}</span>
				<span class="chat-tile-ext">{ext ? ext.toUpperCase() : 'FILE'}</span>
			</div>
		{/if}
		{#if busy}
			<span class="chat-tile-busy">
				<ParasolIcon
					name="lucide:loader-circle"
					class="chat-attachment-spin size-4" />
				<span class="sr-only">Uploading</span>
			</span>
		{/if}
		{#if onremove}
			<button
				type="button"
				class="chat-tile-remove"
				aria-label="Remove {name}"
				data-chat-attachment-remove=""
				{@attach shellTooltip('Remove')}
				onclick={onremove}>
				<ParasolIcon
					name="lucide:x"
					class="size-3" />
			</button>
		{/if}
	</div>
{:else}
	<div
		class="chat-file {cls}"
		data-chat-attachment={name}
		data-busy={busy || undefined}
		aria-busy={busy || undefined}>
		{#if busy}
			<ParasolIcon
				name="lucide:loader-circle"
				class="chat-attachment-spin size-4 shrink-0 text-muted-foreground" />
		{:else if thumbnail}
			<img
				class="chat-file-thumb"
				src={thumbnail}
				alt="" />
		{:else}
			<ParasolIcon
				name={fileIcon}
				class="size-4 shrink-0 text-muted-foreground" />
		{/if}
		{#if excerpt !== undefined}
			<span class="chat-file-name"><span class="chat-file-stem">{name}</span></span>
		{:else}
			<span class="chat-file-name"><span class="chat-file-stem">{stem}</span>{#if ext}<span>.{ext}</span>{/if}</span>
		{/if}
		{#if size !== undefined}<span class="chat-file-size">{formatBytes(size)}</span>{/if}
		{#if onremove}
			<Button
				variant="ghost"
				size="icon-xs"
				class="-mr-1 text-muted-foreground"
				aria-label="Remove {name}"
				data-chat-attachment-remove=""
				{@attach shellTooltip('Remove')}
				onclick={onremove}>
				<ParasolIcon name="lucide:x" />
			</Button>
		{/if}
	</div>
{/if}

<style>
	.chat-file {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		max-width: 16rem;
		height: var(--parasol-control-h-md);
		padding: 0 6px 0 8px;
		border-radius: var(--radius-lg);
		box-shadow: inset 0 0 0 1px var(--border);
		font-size: var(--parasol-type-label);
		color: var(--foreground);
	}
	.chat-file-thumb {
		width: 1.25rem;
		height: 1.25rem;
		border-radius: var(--radius-sm);
		object-fit: cover;
	}
	.chat-file-name {
		display: flex;
		min-width: 0;
		white-space: nowrap;
	}
	.chat-file-stem {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.chat-file-size {
		flex: none;
		color: var(--muted-foreground);
		font-variant-numeric: tabular-nums;
	}

	/* The tile: a square card, --chat-tile-size across (a sent message can make it smaller). */
	.chat-tile {
		position: relative;
		flex: none;
		width: var(--chat-tile-size, 6.5rem);
		height: var(--chat-tile-size, 6.5rem);
		border-radius: var(--radius-lg);
		background: var(--color-parasol-bg-0, var(--background));
	}
	/* The edge sits over the picture, so a white screenshot still shows its card's outline. */
	.chat-tile::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: inherit;
		box-shadow: inset 0 0 0 1px var(--border);
		pointer-events: none;
	}
	.chat-tile-picture {
		display: block;
		width: 100%;
		height: 100%;
		border-radius: inherit;
		/* The whole picture, as a screenshot is read: nothing cut off its sides. */
		object-fit: contain;
	}
	.chat-tile-file {
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		align-items: flex-start;
		gap: 4px;
		height: 100%;
		padding: 8px;
	}
	.chat-tile-name {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		overflow: hidden;
		font-size: var(--parasol-type-label);
		line-height: 1.3;
		color: var(--foreground);
		overflow-wrap: anywhere;
	}
	.chat-tile-excerpt {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 4;
		line-clamp: 4;
		overflow: hidden;
		font-size: var(--parasol-type-caption);
		line-height: 1.35;
		color: var(--foreground);
		overflow-wrap: anywhere;
		white-space: pre-line;
	}
	.chat-tile-from {
		display: flex;
		align-items: center;
		gap: 4px;
		max-width: 100%;
		font-size: var(--parasol-type-caption);
		color: var(--muted-foreground);
	}
	.chat-tile-ext {
		padding: 1px 6px;
		border-radius: var(--radius-sm);
		background: var(--muted);
		font-size: var(--parasol-type-label);
		font-weight: 500;
		color: var(--muted-foreground);
	}
	.chat-tile-busy {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		border-radius: inherit;
		background: color-mix(in srgb, var(--color-parasol-bg-0, var(--background)) 60%, transparent);
		color: var(--foreground);
	}
	/* A spinner keeps turning under reduced motion (rule 74: a frozen spinner reads as a hang). */
	:global(.chat-attachment-spin) {
		animation: chat-attachment-spin 0.9s linear infinite;
	}
	@keyframes chat-attachment-spin {
		to {
			rotate: 360deg;
		}
	}
	/* Remove: a round button on the tile's top-start corner, half outside it. */
	.chat-tile-remove {
		position: absolute;
		top: -6px;
		inset-inline-start: -6px;
		z-index: 1;
		display: grid;
		place-items: center;
		width: 1.25rem;
		height: 1.25rem;
		padding: 0;
		border: 0;
		border-radius: 999px;
		background: var(--color-parasol-bg-0, var(--background));
		box-shadow:
			inset 0 0 0 1px var(--input-hover, var(--border)),
			var(--parasol-shadow-part-float-bar, none);
		color: var(--foreground);
		cursor: pointer;
		opacity: 0;
		transition: opacity var(--parasol-duration-fast) var(--parasol-ease-standard);
	}
	@media (hover: hover) {
		.chat-tile-remove:hover {
			background: var(--muted);
		}
	}
	.chat-tile:hover .chat-tile-remove,
	.chat-tile:focus-within .chat-tile-remove {
		opacity: 1;
	}
	@media (hover: none) {
		.chat-tile-remove {
			opacity: 1;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.chat-tile-remove {
			transition: none;
		}
	}
</style>
