<!--
  Paper mode's desk, picked in the picture picker (Cover's): Colors and Paintings first, then the
  app's own picture sources (setSources: a museum, Commons; Gradients are left out, being pictures
  made on the device too big to keep in a setting). A pick hands back the desk: a color, a painting's
  id or a web picture's address. Uploads last when the app keeps them (setPaperUploader); an
  upload's pick is the background the app added for it. Content only: put it in a host with a height (a Popover).

    <PaperBackgroundPicker desk={{ color, image }} onpick={(d) => ((color = d.color), (image = d.image))} />

  `columns` is how many pictures to a row (default 2; a wide dialog can take 3).
-->
<script lang="ts">
	import { onMount, untrack } from 'svelte'
	import { picturePicker } from '../picture-picker/picker-code.svelte'
	import { pictureSources } from '../../picture/sources'
	import { paperBackground, paperUploader } from './backgrounds.svelte'
	import { chosenOf, deskOf, hasPaperUploads, paperColors, paperPaintings, paperUploads, type Desk } from './paper-sources'

	let {
		desk,
		onpick,
		columns = 2,
		'data-testid': testid = 'paper-background-picker',
	}: {
		/** The desk now: marked as chosen. */
		desk: Desk
		/** Called with the picked desk. */
		onpick: (desk: Desk) => void
		/** How many pictures to a row. Default: 2. */
		columns?: number
		/** The picture picker's test id. */
		'data-testid'?: string
	} = $props()

	const sources = $derived([paperColors, paperPaintings, ...(hasPaperUploads() ? [paperUploads] : []), ...pictureSources().filter((s) => s.id !== 'gradients')])
	// Opens on what the desk is now: Colors for a color, Uploads for an upload, Paintings for a picture.
	let source = $state(untrack(() => (!desk.image ? 'paper-colors' : paperBackground(desk.image)?.uploaded ? paperUploads.id : 'paper-paintings')))
	const Picker = $derived(picturePicker.current)
	/** An upload keeps its file (the app's uploader), then picks the background made for it. */
	function upload(file: File): void {
		void paperUploader()?.(file).then((b) => {
			if (b?.uploaded) source = paperUploads.id
			if (b) onpick({ color: desk.color, image: b.id })
		})
	}
	const onupload = $derived(paperUploader() ? upload : undefined)
	onMount((): void => void picturePicker.preload())
</script>

{#if Picker}
	<Picker {sources} bind:source {columns} remember="parasol:paper-picker-view" label="Paper Background" chosen={chosenOf(desk)} {onupload} onpick={(p) => onpick(deskOf(p, desk.color))} data-testid={testid} />
{:else}
	<p class="parasol-paper-picker-wait" aria-busy="true">Loading…</p>
{/if}

<style>
	.parasol-paper-picker-wait {
		margin: 0;
		padding: var(--parasol-space-4);
		font-size: var(--parasol-type-body);
		color: var(--muted-foreground);
	}
</style>
