<!--
  A file shown in place, the way a mail app or a notes app shows an attachment: a picture (a
  double-click opens it large), a PDF in the browser's own viewer, audio and video with their
  controls, a text file as its text, and anything else as its name and size with Download.

    <AttachmentViewer file={blob} name="Invoice.html" />

  How it shows is decided by what its bytes are (`showFile`, @parasolui/uploads/show), never by
  its name or the type it came with: an HTML page shows as its source, an SVG is cleaned first,
  and a program or an office file is a download only. Open in New Tab is there only for what the
  browser draws without running (`opensInTab`), and opens a blob typed for that, so a page in an
  attachment never runs with the app's access. Download saves the file's own bytes, typed so the
  browser saves them rather than opening them.

  For an app that shows files as pages of their own (a file opened in a tab):

  - `picture="viewer"`: a picture fills the box in the lightbox's viewer (wheel or pinch to zoom,
    drag to pan, its bar to fit, copy and download). Its code loads the first time one shows.
  - `actions="fallback"`: Download and Open in New Tab only under text and other files; a picture
    has the viewer's bar (or a double-click), a PDF the browser's toolbar, a clip its controls.
  - `label` and `icon` name a file that can't show ("Keynote deck", a slides icon).
  - `onfacts` hears a picture's or a video's size and a clip's length once they're read.
  - `keep`: that many PDFs stay open, hidden, after another file shows, so going back to one shows
    it at once where it was left. `key` tells files apart (default: the Blob, or `shown`'s URL).
  - `shown`: a file already shown by `showFileUrl` (./shown.ts), which an app caches per file so
    going back to it is instant. The viewer never revokes that URL; the app does when it drops it.
    Anything else in `shown` goes through `showFile` again, with a URL of the viewer's own.
  - `error`: the app couldn't read the file; the viewer says "Couldn't open {name}" with it.

    <AttachmentViewer shown={cached} name={a.name} picture="viewer" actions="fallback" keep={4} key={a.id} label="Keynote deck" icon="lucide:presentation" onfacts={(f) => (info = f)} />
-->
<script lang="ts" module>
	/** What a picture, a video or a clip measures: in pixels, and in seconds. */
	export type MediaFacts = { width?: number; height?: number; duration?: number }

	/** An id for a Blob given with no `key`: the same Blob is the same file. */
	const blobIds = new WeakMap<Blob, string>()
	let blobCount = 0
	const blobKey = (b: Blob) => {
		let id = blobIds.get(b)
		if (!id) blobIds.set(b, (id = `blob-${++blobCount}`))
		return id
	}
</script>

<script lang="ts">
	import { onDestroy, untrack } from 'svelte'
	import type { Attachment } from 'svelte/attachments'
	import type { HTMLAttributes } from 'svelte/elements'
	import { showFile, opensInTab, textPreview, TEXT_PREVIEW_BYTES, type ShowAs } from '@parasolui/uploads/show'
	import { formatBytes, extensionOf } from '@parasolui/uploads/kinds'
	import ParasolIcon from '../../icon.svelte'
	import { Button } from '../button/index'
	import { lightbox } from '../../lightbox/attach'
	import { lightboxCode } from '../../lightbox/open'
	import { scrollStop } from '../../desktop/scrollStop'
	import { cn } from '../../utils.js'
	import { isShownFile, type ShownFile } from './shown'

	let {
		file,
		shown: given,
		name,
		previewBytes = TEXT_PREVIEW_BYTES,
		picture = 'image',
		actions: actionsShown = 'always',
		label,
		icon = 'lucide:file',
		onfacts,
		keep = 0,
		key,
		error,
		class: className,
		...rest
	}: {
		/** The file's bytes, as they came (a Blob or File). Null shows nothing. With `shown` too, Download saves these. */
		file?: Blob | null
		/** The file already shown, from `showFileUrl`: drawn from its URL, which the viewer never revokes. Wins over `file` for showing. */
		shown?: ShownFile | null
		/** The file's name: shown, and the name Download saves it under. Never decides how it shows. */
		name: string
		/** The most of a text file shown before "Download it to see the rest". Default 256 KB. */
		previewBytes?: number
		/** 'image': a picture as it is, opening large on a double-click. 'viewer': the lightbox's viewer fills the box (zoom, pan, its bar). Default: 'image'. */
		picture?: 'image' | 'viewer'
		/** 'always': Download and Open in New Tab under every file. 'fallback': only under text and other files. Default: 'always'. */
		actions?: 'always' | 'fallback'
		/** What kind of file it is, before its size, for one that can't show ("Keynote deck"). Default: "{EXT} file". */
		label?: string
		/** The icon for a file that can't show. Default: 'lucide:file'. */
		icon?: string
		/** A picture's or a video's width and height, and a clip's duration, once read. */
		onfacts?: (facts: MediaFacts) => void
		/** How many PDFs stay open, hidden, once another file shows, so going back shows one at once where it was left. Default: 0. */
		keep?: number
		/** The file's id, which tells a kept PDF apart. Default: the Blob (or `shown`) itself. */
		key?: string
		/** Why the app couldn't read the file: shows "Couldn't open {name}" with it. */
		error?: string | null
		/** Classes for the viewer's box. */
		class?: string
	} & Omit<HTMLAttributes<HTMLDivElement>, 'class' | 'children'> = $props()

	/** How it shows, from its bytes, and the URL to draw it from. */
	let as = $state<ShowAs | null>(null)
	let src = $state<string | null>(null)
	let text = $state<{ text: string; more: boolean } | null>(null)
	/** Why it couldn't be shown ('' when there's no reason to give), or null. */
	let failed = $state<string | null>(null)
	/** The viewer's code didn't load: the picture shows as it is instead. */
	let viewerFailed = $state(false)

	/** The file this is, for the kept PDFs. */
	const id = $derived(key ?? (given ? (isShownFile(given) ? given.url : blobKey(given.blob)) : file ? blobKey(file) : null))

	type Kept = { id: string; name: string; src: string; own: boolean; used: number }
	/** PDFs kept open (`keep`), in the order they opened: never reordered, as a moved frame loads again. */
	let kept = $state<Kept[]>([])
	const shownKept = $derived(keep > 0 && as === 'pdf' && !failed ? kept.find((k) => k.id === id && k.src === src) : undefined)

	/** Adds the PDF showing now to the kept ones, and lets the least used go past `keep`. Returns whether it took the URL. */
	function keepPdf(kid: string, title: string, url: string, own: boolean): boolean {
		const now = performance.now()
		const at = kept.findIndex((k) => k.id === kid)
		if (at >= 0) {
			if (kept[at].src === url) {
				kept[at].used = now
				return false
			}
			if (kept[at].own) URL.revokeObjectURL(kept[at].src)
			kept[at] = { id: kid, name: title, src: url, own, used: now }
			return own
		}
		let next = [...kept, { id: kid, name: title, src: url, own, used: now }]
		while (next.length > Math.max(1, keep)) {
			const oldest = next.reduce((a, b) => (a.used <= b.used ? a : b))
			if (oldest.own) URL.revokeObjectURL(oldest.src)
			next = next.filter((k) => k !== oldest)
		}
		kept = next
		return own
	}
	onDestroy(() => {
		for (const k of kept) if (k.own) URL.revokeObjectURL(k.src)
	})

	$effect(() => {
		const raw = file
		const ready = given
		const max = previewBytes
		const reason = error
		const title = name
		const kid = id
		const keeping = keep > 0
		as = null
		src = null
		text = null
		failed = null
		viewerFailed = false
		if (reason) {
			failed = reason
			return
		}
		// A PDF kept open shows again at once.
		const hit = keeping && kid ? untrack(() => kept.find((k) => k.id === kid)) : undefined
		if (hit) {
			hit.used = performance.now()
			as = 'pdf'
			src = hit.src
			return
		}
		// A file shown by showFileUrl draws from its own URL; anything else is shown here first.
		const trusted = isShownFile(ready) ? ready : null
		const bytes = trusted ? null : (ready?.blob ?? raw)
		if (!trusted && !bytes) return
		let live = true
		let made: string | null = null
		const showing = trusted ? Promise.resolve(trusted) : showFile(bytes!, title)
		showing
			.then(async (s) => {
				const preview = s.as === 'text' ? await textPreview(s.blob, max) : null
				if (!live) return
				// link-ok: an object URL of showFile's blob (or showFileUrl's, made the same way), typed so the browser draws it and runs nothing.
				const url = trusted ? trusted.url : (made = URL.createObjectURL(s.blob))
				if (s.as === 'pdf' && keeping && kid && untrack(() => keepPdf(kid, title, url, !!made))) made = null
				text = preview
				as = s.as
				src = url
			})
			// A read that fails (the file went away under it) says why.
			.catch((e: unknown) => {
				if (live) failed = e instanceof Error ? e.message : ''
			})
		return () => {
			live = false
			if (made) URL.revokeObjectURL(made)
		}
	})

	/** The bytes Download saves: the file as it came, or else what was shown (an SVG cleaned). */
	const bytes = $derived(file ?? given?.blob ?? null)
	/** "HTML file · 2 KB": what it is (`label`, or by its name), and its size. */
	const facts = $derived(bytes ? `${label ?? (extensionOf(name) ? `${extensionOf(name).toUpperCase()} file` : 'File')} · ${formatBytes(bytes.size)}` : '')
	const withActions = $derived(actionsShown === 'always' || as === 'text' || as === 'file')

	/** Saves the file's own bytes under its name, typed so the browser saves rather than opens them. */
	function download() {
		if (!bytes) return
		const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }))
		const a = document.createElement('a')
		// link-ok: an object URL this function just made from the file's bytes, typed as a download.
		a.href = url
		a.download = name || 'file'
		a.click()
		setTimeout(() => URL.revokeObjectURL(url), 1000)
	}

	/**
	 * Opens the file in a tab of its own: only what the browser draws without running gets here
	 * (`opensInTab`), its blob typed for that by showFile. A click handler, not a link: Button keeps
	 * only web addresses in `href`.
	 */
	function openInTab() {
		// link-ok: an object URL of showFile's blob, typed so it runs nothing even in a tab of its own.
		if (src && as && opensInTab(as)) window.open(src, '_blank', 'noopener')
	}


	/** The lightbox's viewer in this box, filling it: its code comes the first time a picture shows. */
	function inlineViewer(url: string, alt: string): Attachment<HTMLElement> {
		return (box) => {
			let shownIn: { open(i: { src: string; alt?: string | null }): void; destroy(): void } | undefined
			let gone = false
			lightboxCode().then(
				({ createMediaLightbox }) => {
					if (gone) return
					shownIn = createMediaLightbox(document, box, { inline: true })
					shownIn.open({ src: url, alt })
				},
				() => {
					if (!gone) viewerFailed = true
				},
			)
			// Its size, read from the picture itself; not once another file shows.
			const img = new Image()
			img.onload = () => !gone && onfacts?.({ width: img.naturalWidth, height: img.naturalHeight })
			// link-ok: the object URL of showFile's blob, the picture already on show.
			if (onfacts) img.src = url
			return () => {
				gone = true
				img.onload = null
				shownIn?.destroy()
			}
		}
	}
</script>

<div class={cn('parasol-attachment', className)} data-show={failed === null ? (as ?? undefined) : undefined} data-picture={picture} {...rest}>
	{#if keep > 0 && kept.length}
		<!-- The kept PDFs: one frame each, in the place a PDF shows, hidden while another file does. -->
		<div class="parasol-attachment-frames" data-on={shownKept ? '' : undefined}>
			{#each kept as k (k.id)}
				{@const on = k === shownKept}
				<iframe class="parasol-attachment-frame" data-off={on ? undefined : ''} src={k.src} title={k.name} inert={!on} aria-hidden={on ? undefined : 'true'}></iframe>
			{/each}
		</div>
	{/if}
	{#if failed !== null}
		<div class="parasol-attachment-file">
			<ParasolIcon name="lucide:file-x" class="size-12 text-muted-foreground" />
			<span class="parasol-attachment-name">Couldn’t open {name}</span>
			{#if failed}<span class="parasol-attachment-meta" data-testid="attachment-error">{failed}</span>{/if}
		</div>
	{:else if !src || !as}
		<!-- Reading the file. -->
	{:else if (as === 'image' || as === 'svg') && picture === 'viewer' && !viewerFailed}
		{#key src}
			<div class="parasol-attachment-viewer" {@attach inlineViewer(src, name)}></div>
		{/key}
		{#if withActions}{@render actions()}{/if}
	{:else if as === 'image' || as === 'svg'}
		<div class="parasol-attachment-picture" {@attach lightbox()}>
			<img {src} alt={name} onload={(e) => { const i = e.currentTarget as HTMLImageElement; onfacts?.({ width: i.naturalWidth, height: i.naturalHeight }) }} />
		</div>
		{#if withActions}{@render actions()}{/if}
	{:else if as === 'pdf'}
		{#if !shownKept}<iframe class="parasol-attachment-frame" {src} title={name}></iframe>{/if}
		{#if withActions}{@render actions()}{/if}
	{:else if as === 'video'}
		<!-- svelte-ignore a11y_media_has_caption -->
		<video
			class="parasol-attachment-video"
			{src}
			controls
			aria-label={name}
			onloadedmetadata={(e) => onfacts?.({ width: e.currentTarget.videoWidth, height: e.currentTarget.videoHeight, duration: e.currentTarget.duration })}
		></video>
		{#if withActions}{@render actions()}{/if}
	{:else if as === 'audio'}
		<div class="parasol-attachment-file">
			<ParasolIcon name="lucide:audio-lines" class="size-12 text-muted-foreground" />
			<span class="parasol-attachment-name">{name}</span>
			<audio {src} controls aria-label={name} onloadedmetadata={(e) => onfacts?.({ duration: e.currentTarget.duration })}></audio>
		</div>
		{#if withActions}{@render actions()}{/if}
	{:else if as === 'text' && text}
		<pre class="parasol-attachment-text parasol-focus-inset" {@attach scrollStop()}>{text.text}</pre>
		{#if text.more}<p class="parasol-attachment-meta">Showing the start of the file. Download it to see the rest.</p>{/if}
		{@render actions()}
	{:else}
		<div class="parasol-attachment-file">
			<ParasolIcon name={icon} class="size-12 text-muted-foreground" />
			<span class="parasol-attachment-name">{name}</span>
			<span class="parasol-attachment-meta">{facts}</span>
		</div>
		{@render actions()}
	{/if}
</div>

{#snippet actions()}
	<div class="parasol-attachment-actions">
		{#if bytes}<Button size="sm" onclick={download}><ParasolIcon name="lucide:download" class="size-4" />Download</Button>{/if}
		{#if as && opensInTab(as)}
			<Button size="sm" variant="outline" onclick={openInTab}><ParasolIcon name="lucide:external-link" class="size-4" />Open in New Tab</Button>
		{/if}
	</div>
{/snippet}

<style>
	.parasol-attachment {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--parasol-space-3);
		box-sizing: border-box;
		min-width: 0;
		min-height: 0;
		height: 100%;
	}
	.parasol-attachment[data-show='text'],
	.parasol-attachment[data-show='pdf'] {
		align-items: stretch;
	}
	.parasol-attachment-picture {
		display: flex;
		align-items: center;
		justify-content: center;
		flex: 1 1 auto;
		min-height: 0;
		width: 100%;
	}
	.parasol-attachment-picture img {
		max-width: 100%;
		max-height: 100%;
		object-fit: contain;
	}
	/* The lightbox's viewer fills this box (it keeps its own margin round the picture). */
	.parasol-attachment-viewer {
		position: relative;
		flex: 1 1 auto;
		min-height: 0;
		width: 100%;
		align-self: stretch;
	}
	.parasol-attachment-frame {
		flex: 1 1 auto;
		min-height: 0;
		width: 100%;
		border: 0;
		border-radius: var(--parasol-radius-md);
	}
	/* The kept PDFs sit over the whole box, unseen, while another file shows: drawn at its size, so
	   each stays where it was. While one of them shows, they take a PDF's place in the column. */
	.parasol-attachment-frames {
		position: absolute;
		inset: 0;
		visibility: hidden;
		pointer-events: none;
	}
	.parasol-attachment-frames[data-on] {
		position: relative;
		inset: auto;
		flex: 1 1 auto;
		min-height: 0;
		width: 100%;
		/* As the box around them: a viewer hidden by its container (visibility: hidden, or
		   pointer-events: none) keeps its frames hidden and out of the pointer's way too. */
		visibility: inherit;
		pointer-events: inherit;
	}
	.parasol-attachment-frames .parasol-attachment-frame {
		position: absolute;
		inset: 0;
		height: 100%;
	}
	.parasol-attachment-frames .parasol-attachment-frame[data-off] {
		visibility: hidden;
		pointer-events: none;
	}
	.parasol-attachment-video {
		max-width: 100%;
		max-height: 100%;
		min-height: 0;
	}
	.parasol-attachment-text {
		flex: 1 1 auto;
		min-height: 0;
		margin: 0;
		overflow: auto;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		font-family: var(--parasol-font-mono);
		font-size: var(--parasol-type-caption);
		line-height: var(--parasol-leading-caption);
		color: var(--foreground);
	}
	.parasol-attachment-file {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--parasol-space-2);
		text-align: center;
	}
	.parasol-attachment-name {
		font-size: var(--parasol-type-title);
		line-height: var(--parasol-leading-title);
		font-weight: var(--parasol-font-weight-semibold);
		color: var(--foreground-strong);
		overflow-wrap: anywhere;
	}
	.parasol-attachment-meta {
		margin: 0;
		font-size: var(--parasol-type-caption);
		line-height: var(--parasol-leading-caption);
		color: var(--muted-foreground);
	}
	.parasol-attachment-actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--parasol-space-2);
	}
</style>
