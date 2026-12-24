<!--
  @component
  A video page's bar in the page editor (embed-bar.svelte.ts mounts it into the block when
  PageEditor's `pictureBar` is on): the kit's ActionBar in the top-right corner, shown on hover or
  focus, with **Caption** (while there is none) and **Open in YouTube** (or the page's own
  service), and a ⋯ menu that lists them again with **Copy link**, **Duplicate** and **Delete**.
  The caption is written under the player and kept as its title, `![video](href "caption")`.
  On a read-only page only Open and Copy link work.

  Built on the kit's ActionBar.
-->
<script lang="ts">
	import { ActionBar, type BarAction } from '@parasolui/ui/action-bar'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import { writeClipboard } from '../extensions/clipboard'
	import type { EmbedControl, EmbedLook } from '../extensions/media'
	import { safeHref } from '../extensions/link'
	import type { KeyboardCardItem } from './keyboard-host.svelte'

	let { look, control }: { look: EmbedLook; control: EmbedControl } = $props()

	/** Copy link just worked: its icon is a check for a moment. */
	let copied = $state(false)
	let copiedTimer: ReturnType<typeof setTimeout> | undefined

	const open = () => {
		const href = safeHref(look.href)
		if (href) window.open(href, '_blank', 'noopener,noreferrer')
	}
	async function copyLink() {
		if (!(await writeClipboard({ text: look.href }))) return
		copied = true
		clearTimeout(copiedTimer)
		copiedTimer = setTimeout(() => (copied = false), 1500)
	}

	const actions = $derived.by((): BarAction[] => {
		const list: BarAction[] = []
		if (!look.caption) list.push({ id: 'caption', label: 'Caption', icon: 'lucide:captions', enabled: () => look.editable, run: () => control.caption() })
		list.push({ id: 'open', label: look.provider ? `Open in ${look.provider}` : 'Open original', icon: 'lucide:external-link', enabled: () => !!safeHref(look.href), run: open })
		return list
	})
	const more = $derived<BarAction[]>([{ id: 'copy-link', label: copied ? 'Copied' : 'Copy link', icon: copied ? 'lucide:check' : 'lucide:link', run: () => void copyLink() }])

	/** The same, as rows for the menu a finger's hold opens (block-actions.ts); Duplicate, Insert and Delete are the block's. */
	export function rows(): KeyboardCardItem[] {
		return [...actions, ...more].map((a) => ({ id: a.id, label: a.label, icon: a.icon, group: 'video', disabled: a.enabled?.() === false }))
	}
	export function run(id: string): void {
		if (id === 'card:delete') return control.remove()
		;[...actions, ...more].find((a) => a.id === id)?.run()
	}
</script>

<ActionBar label="Video" {actions} {more} menuAll data-testid="embed-bar">
	{#snippet menuEnd()}
		<DropdownMenu.Item disabled={!look.editable} onSelect={() => control.duplicate()} data-testid="embed-bar-duplicate"><ParasolIcon name="lucide:copy-plus" />Duplicate</DropdownMenu.Item>
		<DropdownMenu.Item variant="destructive" disabled={!look.editable} onSelect={() => control.remove()} data-testid="embed-bar-delete"><ParasolIcon name="lucide:trash-2" />Delete</DropdownMenu.Item>
	{/snippet}
</ActionBar>
