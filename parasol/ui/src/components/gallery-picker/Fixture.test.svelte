<!-- GalleryPicker and TilePicker over a few made-up looks (gallery-picker.test.ts). -->
<script lang="ts">
	import GalleryPicker from './gallery-picker.svelte'
	import TilePicker from '../tile-picker/tile-picker.svelte'

	type Look = { id: string; name: string; tags?: string[]; credit?: string; pro?: boolean }
	const groups: { id: string; label?: string; items: Look[] }[] = [
		{ id: 'plain', label: 'Plain', items: [{ id: 'paper', name: 'Paper' }, { id: 'slate', name: 'Slate', tags: ['grey'] }] },
		{ id: 'bold', label: 'Bold', items: [{ id: 'neon', name: 'Neon', credit: 'By Ada' }, { id: 'gold', name: 'Gold', pro: true }] },
	]

	let {
		tile = false,
		chosen = null,
		open = false,
		closeOnPick = false,
		onpick = () => {},
		onlocked,
		onback,
		thumbIcon,
	}: {
		tile?: boolean
		chosen?: string | null
		open?: boolean
		closeOnPick?: boolean
		onpick?: (id: string) => void
		onlocked?: (id: string) => void
		onback?: () => void
		thumbIcon?: (id: string) => string | undefined
	} = $props()
</script>

{#snippet preview(l: Look)}<span data-preview={l.id}>{l.name} picture</span>{/snippet}

{#if tile}
	<TilePicker
		label="Record look"
		{groups}
		value={chosen}
		bind:open
		{closeOnPick}
		key={(l) => l.id}
		name={(l) => l.name}
		locked={(l) => !!l.pro}
		onlocked={(l) => onlocked?.(l.id)}
		onpick={(l) => onpick(l.id)}
		thumbIcon={thumbIcon && ((l) => thumbIcon(l.id))}
		{preview} />
	<output data-testid="open">{open}</output>
{:else}
	<GalleryPicker
		label="Look"
		noun={['look', 'looks']}
		{groups}
		{chosen}
		{onback}
		key={(l) => l.id}
		name={(l) => l.name}
		keywords={(l) => l.tags}
		note={(l) => l.credit}
		locked={(l) => !!l.pro}
		onlocked={(l) => onlocked?.(l.id)}
		onpick={(l) => onpick(l.id)}
		{preview} />
{/if}
