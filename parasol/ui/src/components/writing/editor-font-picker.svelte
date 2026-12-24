<!--
  The editor's font: a dropdown whose trigger shows the chosen font
  in its own face, opening a list with a search row where every font is drawn in its own face, a
  check on the chosen one, and fades at the clipped ends instead of scroll arrows (the kit's
  Combobox). A name too long for its row ends in an ellipsis, the whole name a hover away.

    <EditorFontPicker bind:value={writingSetting.text.font} />

  `fonts` defaults to editorFonts() (labels follow the platform: System (SF Pro) on a Mac).
-->
<script lang="ts">
	import ParasolIcon from '../../icon.svelte'
	import { Button } from '../button'
	import { Combobox } from '../combobox'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'
	import { editorFont, editorFonts, type EditorFont } from './text'

	let {
		value = $bindable('default'),
		fonts = editorFonts(),
		label = 'Font',
		onchange,
		'data-testid': testid = 'editor-font-picker',
	}: {
		/** The chosen font's id ('default' is the app's own). */
		value?: string
		/** The fonts to choose from. Default: editorFonts(), labeled for the platform. */
		fonts?: EditorFont[]
		/** The control's accessible name. */
		label?: string
		/** Called with the chosen font's id. */
		onchange?: (id: string) => void
		/** Test id on the trigger. Default: 'editor-font-picker'. */
		'data-testid'?: string
	} = $props()

	let query = $state('')
	const shown = $derived.by(() => {
		const q = query.trim().toLowerCase()
		return q ? fonts.filter((f) => f.label.toLowerCase().includes(q)) : fonts
	})
	const chosen = $derived(fonts.find((f) => f.id === value) ?? editorFont(value))

	function pick(f: EditorFont) {
		value = f.id
		onchange?.(f.id)
	}
</script>

<Combobox
	bind:query
	search
	searchPlaceholder="Search fonts"
	emptyText="No font by that name"
	listLabel="Fonts"
	items={shown}
	key={(f) => f.id}
	label={(f) => f.label}
	selected={(f) => f.id === value}
	onSelect={pick}
	align="end"
>
	{#snippet trigger({ props })}
		<Button {...props} variant="outline" size="sm" class="parasol-font-trigger" aria-label="{label}: {chosen.label}" data-testid={testid}>
			<span class="parasol-font-name" style:font-family={chosen.stack || undefined} {@attach shellTooltip({ text: chosen.label, truncated: true })}>{chosen.label}</span>
			<ParasolIcon name="lucide:chevron-down" class="text-muted-foreground size-4" />
		</Button>
	{/snippet}
	{#snippet item(f)}
		<span class="parasol-font-name" style:font-family={f.stack || undefined} data-testid="editor-font-{f.id}" {@attach shellTooltip({ text: f.label, truncated: true })}>{f.label}</span>
	{/snippet}
</Combobox>

<style>
	:global(.parasol-font-trigger) {
		/* As wide as its font's name, like a Select's trigger beside it, up to a long name's room. */
		justify-content: space-between;
		gap: var(--parasol-space-1-5);
		width: fit-content;
		max-width: calc(var(--parasol-space-12) * 4);
	}
	.parasol-font-name {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
