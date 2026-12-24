<!--
  A picture's details, as a menu beside what opened it: one row
  per detail, its name on the left and its value on the right. Choosing a row copies its value and
  the value reads "Copied" for a moment; the menu stays open. Rows with nothing to say are left
  out (`infoRows` in @parasolui/ui/picture). When the picture has a page at its source, the last item
  opens it.

  Mounted while open; `onclose` when it closes (Escape, a press outside). `anchor` is the button
  that opened it (a cover bar's ⋯): it sits under it, right-aligned.

    {#if info}<PictureInfo picture={cover} anchor={moreButton} onclose={() => (info = false)} />{/if}
-->
<script lang="ts">
	import * as DropdownMenu from '../dropdown-menu'
	import ParasolIcon from '../../icon.svelte'
	import { infoRows, type Picture } from '../../picture/picture'
	import { openPicturePage, pageLabel } from '../../picture/actions'

	let {
		picture,
		anchor,
		measured,
		onclose,
		side = 'bottom',
		align = 'end',
		'data-testid': testid = 'picture-info',
	}: {
		/** The picture whose details it lists. */
		picture: Picture
		/** The element the menu opens beside (the button that opened it). */
		anchor: HTMLElement | null
		/** The picture's size as it loaded, when the picture doesn't say. */
		measured?: { width: number; height: number }
		/** Called when the menu closes (Escape, a press outside); unmount it then. */
		onclose: () => void
		/** Which side of the anchor the menu opens on. Default: 'bottom'. */
		side?: 'top' | 'bottom'
		/** Which edge of the anchor the menu lines up with. Default: 'end'. */
		align?: 'start' | 'end'
		/** Test id on the menu; each row gets it with `-` and the row's name after it. Default: 'picture-info'. */
		'data-testid'?: string
	} = $props()

	const rows = $derived(infoRows(picture, measured))
	let copied = $state<string | null>(null)
	let timer: ReturnType<typeof setTimeout> | undefined

	async function copy(label: string, value: string) {
		try {
			await navigator.clipboard.writeText(value)
		} catch {
			return
		}
		copied = label
		clearTimeout(timer)
		timer = setTimeout(() => (copied = null), 900)
	}
</script>

<DropdownMenu.Root open={true} onOpenChange={(open) => !open && onclose()}>
	<DropdownMenu.Content customAnchor={anchor} {side} {align} preventScroll={false} wide aria-label="Image details" class="w-max" data-testid={testid}>
		{#each rows as row (row.label)}
			<DropdownMenu.Item closeOnSelect={false} onSelect={() => copy(row.label, row.value)} class="items-start" data-testid="{testid}-{row.label.toLowerCase()}">
				<span class="w-[5.5rem] shrink-0 text-subtle-foreground">{row.label}</span>
				<span class="min-w-0 text-foreground [overflow-wrap:anywhere]">{copied === row.label ? 'Copied' : row.value}</span>
				<!-- Its name is what it shows (axe: the visible text is in the name), then what choosing it does. -->
				<span class="sr-only">, copy</span>
			</DropdownMenu.Item>
		{/each}
		{#if picture.page}
			<DropdownMenu.Separator />
			<DropdownMenu.Item onSelect={() => openPicturePage(picture)} data-testid="{testid}-page">
				<ParasolIcon name="lucide:external-link" /><DropdownMenu.ItemText text={pageLabel(picture)} />
			</DropdownMenu.Item>
		{/if}
	</DropdownMenu.Content>
</DropdownMenu.Root>
