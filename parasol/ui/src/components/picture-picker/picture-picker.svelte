<!--
  Choose an image (a cover, an image property). A rail down the left lists where images come
  from: each source, then Upload, and "Add a source…" when the app can add more (the
  cover gallery's Source rail; a chip in the search took too much of the field). Below 26rem the
  rail shows icons only, named in tooltips. A source is searched in the gallery beside the rail.
  Sources are plugins from
  @parasolui/sources: the app's sources that give pictures (`setSources` at its root), else Gradients and
  Wikimedia Commons. A source that needs a key it doesn't have shows how to get one and a
  field for it; the key is tested, then kept by the app's key store (on the device). Picking a card
  hands it to its source's `use` first (`usePicture`): Gradients paints the full size, and a
  source that counts downloads counts one.

  Built on SourceBrowser (@parasolui/ui/source-browser): the pictures are in `columns` columns (default 2), pictures only (their
  names are read out and live in each card's menu), drawn only while in view, and the next page
  loads as you near the end. Right-click a card, or its ⋯, or press ⇧F10, for its menu: Look closer
  (Space; it opens the lightbox over the picker, which stays open), Select, Copy image, Copy image
  URL, Copy attribution (its credit and licence, with links), Download, Open image in new tab, and
  Open on its source. Credits and licences aren't on the cards; the picture keeps them, and its
  Info menu shows them once it's chosen (Cover's ⋯ → Info). A source whose terms ask for a credit
  wherever its pictures show (`credits: 'cards'`) gets a line under each card instead:
  the photographer and the source, linked ("Name on Source"); screen readers hear it as the
  card's description.

  Content only: put it in a host with a height (a Popover, as Cover does).

    <PicturePicker chosen={cover?.src} onpick={(p) => (cover = p)} />

  Upload takes a file dragged in, chosen or pasted, and hands it to `onupload` (the app stores it
  and sets the image); without one the image is kept in the document as a data URL, so it takes
  only a raster picture (JPG, PNG, WebP, GIF) of at most 1 MB, never an SVG. A URL pasted there works too: any https image, or a Commons file page (its image and credit).
-->
<script lang="ts">
	import ParasolIcon from '../../icon.svelte'
	import { Button } from '../button'
	import SourceBrowser from '../source-browser/source-browser.svelte'
	import { openLightbox } from '../../lightbox/open'
	import { announce } from '../../announce'
	import type { Picture } from '../../picture/picture'
	import { KeyError, saveSourceKey } from '@parasolui/sources'
	import { webHref } from '../value/fit'
	import { browsePictures, pictureFromLink, pictureSources, usePicture, type PictureBrowseSource, type Source } from '../../picture/sources'
	import { copyPicture, copyPictureAddress, downloadPicture, openPicture } from '../../picture/actions'
	import type { BrowseSource, BrowseView } from '../../source-browser/model'
	import { persisted } from '../../persisted.svelte'
	import { untrack } from 'svelte'
	import { PICTURE_VIEWS } from './views'
	import type { MetadataLevel } from '@parasolui/uploads'
	import { pictureUpload } from '../../source-browser/upload'
	import type { ItemAction } from '../../source-browser/actions'

	let {
		sources = pictureSources(),
		source = $bindable(sources[0]?.id ?? ''),
		tab = $bindable('pictures'),
		chosen = null,
		onpick,
		onupload,
		metadata,
		onaddsource,
		label = 'Image',
		columns = 2,
		views = PICTURE_VIEWS,
		remember = 'parasol:picture-picker-view',
		'data-testid': testid = 'picture-picker',
	}: {
		/** Where Pictures searches, in the rail's order. */
		sources?: Source[]
		/** The source Pictures searches now (its id). */
		source?: string
		/** Which rail item is open: a source's pictures, or Upload. Bindable. Default: 'pictures'. */
		tab?: 'pictures' | 'upload'
		/** The picture in use (its address): marked as chosen. */
		chosen?: string | null
		/** Called with the picked picture, made ready by its source (full size, its use reported). */
		onpick: (picture: Picture) => void
		/** A file from Upload (or pasted): the app stores it. Without it the picture is kept in the document as a data URL, so only a raster picture of at most 1 MB is taken (no SVG). */
		onupload?: (file: File) => void
		/** What a photo says about itself that goes when it's uploaded: where it was taken ('location'), everything but what drawing it needs ('all'), or nothing ('keep'). Default: 'location'. */
		metadata?: MetadataLevel
		/** "Add a source…" under the rail: the app's own sources list. Without it there's no such item. */
		onaddsource?: () => void
		/** What is being picked ("Cover"): the grid's name. */
		label?: string
		/** How many pictures to a row. Default: 2. */
		columns?: number
		/** The layouts in its View Options menu (right of the search), the first the default: card shapes, and Masonry (each picture at its own shape). Default: PICTURE_VIEWS. */
		views?: readonly BrowseView[]
		/** Where the layout picked is kept on this device. Default: 'parasol:picture-picker-view'. */
		remember?: string
		/** Test id on the picker's root; its parts get it with a suffix (`-key`). Default: 'picture-picker'. */
		'data-testid'?: string
	} = $props()

	const browsable = $derived(sources.map(browsePictures))
	const viewKept = untrack(() => persisted<string>(remember, ''))
	/** A picture's width over its height, for Masonry: its file's, when its source says. */
	const shapeOf = (p: Picture) => (p.width && p.height ? p.width / p.height : undefined)
	const fromOf = (s: BrowseSource<Picture>) => (s as PictureBrowseSource).from
	const current = $derived(sources.find((s) => s.id === source) ?? sources[0])
	/** The rail's choice: a source's id, or Upload. */
	function railGet(): string {
		return tab === 'pictures' ? (current?.id ?? '') : tab
	}
	function railSet(v: string): void {
		if (v === 'upload') {
			tab = v
			return
		}
		if (v !== source) {
			source = v
			keyText = ''
			keyError = null
		}
		tab = 'pictures'
	}

	/** A card was picked: the picture as its source makes it ready (full size, its use reported). */
	async function pick(p: Picture): Promise<void> {
		onpick(await usePicture(p))
	}
	const nameOf = (p: Picture) => p.title || 'Image'

	/** Look closer: the lightbox over the picker, which stays open. */
	function look(p: Picture, tile: HTMLElement | null) {
		const img = tile?.querySelector('img')
		openLightbox({ src: p.src, alt: p.title ?? '', fallbackSrc: p.thumb, referrerPolicy: 'no-referrer', sourceRect: img?.getBoundingClientRect() ?? null })
	}

	/** A card's menu, beside Look closer, Select, "Open on <source>" and Copy attribution (SourceBrowser's). */
	const actions: ItemAction<Picture>[] = [
		{ id: 'picture.copy', label: 'Copy image', icon: 'lucide:copy', section: 'copy', run: async (p, c) => c.say((await copyPicture(p)) ? 'Image copied' : 'This image can’t be copied') },
		{ id: 'picture.copyUrl', label: 'Copy image URL', icon: 'lucide:link', section: 'copy', when: (p) => !!webHref(p.src), run: async (p, c) => void ((await copyPictureAddress(p)) && c.say('Image URL copied')) },
		{ id: 'picture.download', label: 'Download', icon: 'lucide:download', section: 'save', run: (p) => downloadPicture(p) },
		{ id: 'picture.open', label: 'Open image in new tab', icon: 'lucide:external-link', section: 'open', when: (p) => !!webHref(p.src), run: (p) => openPicture(p) },
	]

	// A source's key
	let keyText = $state('')
	let keyError = $state<string | null>(null)
	let keyTesting = $state(false)
	async function saveKey(src: Source, retry: () => void): Promise<void> {
		const key = keyText.trim()
		if (!src.key || !key) return
		if (src.key.format && !src.key.format.pattern.test(key)) return void (keyError = src.key.format.hint)
		keyError = null
		keyTesting = true
		try {
			await src.key.test(key)
			await saveSourceKey(src.id, key)
			keyText = ''
			retry()
			announce(`${src.name} key saved`)
		} catch (e) {
			keyError = e instanceof KeyError ? `${src.name} didn’t accept that key.` : e instanceof Error ? e.message : 'That key didn’t work.'
		} finally {
			keyTesting = false
		}
	}

	// Without onupload, kept in the document as a data URL (a small raster picture only): source-browser/upload.ts.
	const upload = $derived(pictureUpload(onupload, (src, file) => onpick({ src, title: file.name, type: file.type, size: file.size }), metadata))
	const link = {
		use: async (address: string) => onpick(await pictureFromLink(address)),
	}
</script>

<div class="parasol-picture-picker">
	<SourceBrowser
		sources={browsable}
		bind:source={railGet, railSet}
		names="auto"
		railLabel="Where the image comes from"
		{upload}
		{link}
		{onaddsource}
		key={(p) => p.src}
		name={nameOf}
		chosen={chosen ?? null}
		onpick={(p) => void pick(p)}
		{columns}
		caption={current?.credits === 'cards' ? cardCredit : undefined}
		aspect={4 / 3}
		{views}
		bind:view={viewKept.current}
		itemAspect={shapeOf}
		gap={4}
		pad={8}
		tooltips={false}
		{label}
		noun={['image', 'images']}
		{actions}
		moreButton
		onlook={look}
		data-testid={testid}>
		{#snippet tile(p)}
			<img class="parasol-picture-thumb" src={p.thumb ?? p.src} alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" draggable="false" />
		{/snippet}
		{#snippet failure(error, s, retry)}
			{@const src = fromOf(s)}
			{#if error instanceof KeyError && src.key}
				<form
					class="parasol-picture-key"
					data-testid="{testid}-key"
					onsubmit={(e) => {
						e.preventDefault()
						void saveKey(src, retry)
					}}>
					<p>{error.message}</p>
					<ol>
						{#each src.key.steps as step, i (i)}
							{@const href = step.link && webHref(step.link.url)}
							<li>{step.text}{#if step.link && href}{' '}<a {href} target="_blank" rel="noopener noreferrer">{step.link.label}</a>{/if}</li>
						{/each}
					</ol>
					<div class="parasol-picture-key-row">
						<!-- focus-ok: the field's own border shows focus -->
						<input class="parasol-picture-key-field" bind:value={keyText} type="password" placeholder="Paste your {src.name} key" aria-label="{src.name} key" autocomplete="off" spellcheck="false" data-testid="{testid}-key-field" />
						<Button type="submit" size="sm" disabled={!keyText.trim() || keyTesting}>{keyTesting ? 'Checking…' : 'Save'}</Button>
					</div>
					{#if keyError}<p class="text-destructive-text" role="alert">{keyError}</p>{/if}
					<p class="parasol-picture-about">The key is kept on this device only, and sent only to {src.name}.</p>
				</form>
			{:else}
				<span class="text-destructive-text" role="alert">{error.message}</span>
				<Button variant="outline" size="sm" onclick={retry}>Try again</Button>
			{/if}
		{/snippet}
	</SourceBrowser>
</div>

<!-- A card's credit, for a source whose terms ask for one on each card (`credits: 'cards'`). -->
{#snippet cardCredit(p: Picture)}
	{@const who = p.credit?.text !== current?.name ? p.credit?.text : undefined}
	{@const whoHref = webHref(p.credit?.url)}
	{@const home = current?.home && webHref(current.home)}
	<!-- The name is cut short when it's long; "on Source" always shows (under it in a narrow card). -->
	{#if who}<span class="parasol-picture-credit-who">{#if whoHref}<a href={whoHref} target="_blank" rel="noopener noreferrer" tabindex="-1">{who}</a>{:else}{who}{/if}{' '}</span>{/if}<span class="parasol-picture-credit-source" class:on={!!who}>{#if who}{'on '}{/if}{#if home}<a href={home} target="_blank" rel="noopener noreferrer" tabindex="-1">{current?.name}</a>{:else}{current?.name}{/if}</span>
{/snippet}

<style>
	.parasol-picture-picker {
		display: flex;
		flex-direction: column;
		min-height: 0;
		height: 100%;
		width: 100%;
	}
	/* A card: the picture inset in its own fill, as GalleryPicker's cards were. */
	.parasol-picture-picker :global(.parasol-source-tile) {
		padding: var(--parasol-space-1);
		border-radius: var(--parasol-radius-8);
	}
	.parasol-picture-thumb {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		border-radius: var(--parasol-radius-6);
		background: var(--muted);
	}
	.parasol-picture-credit-who {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.parasol-picture-credit-source {
		flex-shrink: 0;
		&.on {
			margin-inline-start: 0.25em;
		}
	}
	:global(.parasol-source-caption.two) .parasol-picture-credit-source {
		margin-inline-start: 0;
	}
	.parasol-picture-key {
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
		width: 100%;
		text-align: start;
		color: var(--foreground);
		ol {
			margin: 0;
			padding-inline-start: 1.25rem;
			list-style: decimal;
			color: var(--muted-foreground);
		}
		a {
			color: var(--foreground);
			text-decoration: underline;
		}
	}
	.parasol-picture-key-row {
		display: flex;
		gap: var(--parasol-space-2);
	}
	.parasol-picture-key-field {
		flex: 1;
		min-width: 0;
		height: 1.75rem;
		padding: 0 var(--parasol-space-2);
		border: 1px solid var(--border-subtle);
		border-radius: var(--parasol-radius-6);
		background: transparent;
		font-size: var(--parasol-type-body);
		outline: none;
		@media (hover: hover) {
			&:hover {
				border-color: var(--input-hover);
			}
		}
		&:focus {
			border-color: var(--input-focus);
			box-shadow: inset 0 0 0 1px var(--input-focus);
		}
	}
	.parasol-picture-about {
		margin: 0;
		color: var(--muted-foreground);
		font-size: var(--parasol-type-label);
	}
</style>
