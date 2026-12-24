<!--
  @component
  A picture's bar in the page editor (picture-bar.svelte.ts mounts it into the picture's
  frame when PageEditor's `pictureBar` is on): the kit's ActionBar in the top-right corner, shown on
  hover or focus, with **Caption** (while there is none), **Expand** (the lightbox), **Link**,
  **Copy image** and **Download**, and a ⋯ menu that lists them again with **Alt text**, **Open
  link** (when it has one), **Duplicate** and **Delete**, as Notion's picture menu does.

  - Alt text and Link each open a small flyout under the bar: a field saved with Enter or Done (one
    undo step), Escape leaves it as it was. Alt text goes into the Markdown as `![alt](src)`, a link
    around it as `[![alt](src)](href)`. A link is checked as the text's links are (`safeHref`):
    `example.com` is saved as `https://example.com`, and a `javascript:` address is refused.
  - Copy image and Download read the picture's bytes and keep them only as a picture
    (@parasolui/ui/picture: an HTML or script file never opens as a page).
  - Delete moves the picture's file to the app's trash too, when the app can (`MediaPaths.trash`);
    Backspace on the selected picture only takes it out of the page.
  - On a read-only page only Expand, Copy image, Download and Open link work.

  Built on the kit's ActionBar and Popover.
-->
<script lang="ts">
	import { ActionBar, type BarAction } from '@parasolui/ui/action-bar'
	import * as DropdownMenu from '@parasolui/ui/dropdown-menu'
	import { ParasolIcon } from '@parasolui/ui/icon'
	import * as Popover from '@parasolui/ui/popover'
	import { Textarea } from '@parasolui/ui/textarea'
	import { Input } from '@parasolui/ui/input'
	import { Button } from '@parasolui/ui/button'
	import { copyPicture, downloadPicture, pictureHost } from '@parasolui/ui/picture'
	import type { PictureControl, PictureLook } from '../extensions/media'
	import { safeHref } from '../extensions/link'
	import type { KeyboardCardItem } from './keyboard-host.svelte'
	import { viewPicture } from './view-picture'

	let { look, control, anchor }: { look: PictureLook; control: PictureControl; anchor: HTMLElement } = $props()
	const uid = $props.id()

	/** The open flyout. */
	let flyout = $state<'alt' | 'link' | null>(null)
	let draft = $state('')
	/** Escape closes without saving. */
	let cancelled = false
	/** The link typed can't be kept (a `javascript:` address): the field says so and stays open. */
	let invalid = $state(false)
	/** Copy image just worked: its icon is a check for a moment. */
	let copied = $state(false)
	let copiedTimer: ReturnType<typeof setTimeout> | undefined

	function openFlyout(which: 'alt' | 'link') {
		if (!control.look().editable) return
		draft = which === 'alt' ? look.alt : look.link
		cancelled = false
		invalid = false
		flyout = which
	}
	/** The link as it would be saved: '' for none, null for one that can't be kept. */
	const linkOf = (typed: string) => (typed.trim() ? safeHref(typed) : '')
	function save(which: 'alt' | 'link') {
		if (which === 'alt') {
			if (draft.replace(/\s+/g, ' ').trim() !== look.alt) control.setAlt(draft)
			return
		}
		const link = linkOf(draft)
		if (link !== null && link !== look.link) control.setLink(link || null)
	}
	/** Enter or Done saves; Escape doesn't. Either way it's closed once. */
	function close(keep: boolean) {
		if (keep && !cancelled && flyout) save(flyout)
		cancelled = true
		flyout = null
	}
	/** Enter or Done: a link that can't be kept leaves the flyout open, saying so. */
	function done(): void {
		if (flyout === 'link' && linkOf(draft) === null) {
			invalid = true
			return
		}
		close(true)
	}
	function removeLink() {
		cancelled = true
		invalid = false
		flyout = null
		control.setLink(null)
	}

	async function copy() {
		if (!(await copyPicture({ src: look.file, title: look.alt }))) return
		copied = true
		clearTimeout(copiedTimer)
		copiedTimer = setTimeout(() => (copied = false), 1500)
	}
	const openLink = () => {
		const href = safeHref(look.link)
		if (href) window.open(href, '_blank', 'noopener,noreferrer')
	}

	const actions = $derived.by((): BarAction[] => {
		const list: BarAction[] = []
		if (!look.caption) list.push({ id: 'caption', label: 'Caption', icon: 'lucide:captions', enabled: () => look.editable, run: () => control.caption() })
		list.push({ id: 'expand', label: 'Expand', icon: 'lucide:maximize-2', enabled: () => !!look.file, run: () => viewPicture(control.img(), look.file) })
		list.push({ id: 'link', label: look.link ? 'Edit link' : 'Add link', icon: 'lucide:link', enabled: () => look.editable, run: () => openFlyout('link') })
		list.push({ id: 'copy', label: copied ? 'Copied' : 'Copy image', icon: copied ? 'lucide:check' : 'lucide:copy', enabled: () => !!look.file, run: () => void copy() })
		list.push({ id: 'download', label: 'Download', icon: 'lucide:download', enabled: () => !!look.file, run: () => void downloadPicture({ src: look.file, title: look.alt }) })
		return list
	})
	const more = $derived.by((): BarAction[] => {
		const list: BarAction[] = [{ id: 'alt', label: look.alt ? 'Edit alt text' : 'Add alt text', icon: 'lucide:text-quote', enabled: () => look.editable, run: () => openFlyout('alt') }]
		if (look.link) list.push({ id: 'open-link', label: 'Open link', icon: 'lucide:external-link', run: openLink })
		return list
	})

	/** The same, as rows for the menu a finger's hold opens (block-actions.ts); Duplicate and Insert are the block's. */
	export function rows(): KeyboardCardItem[] {
		const now = control.look()
		const off = !now.editable
		return [
			{ id: 'expand', label: 'View', icon: 'lucide:maximize-2', group: 'picture', disabled: !now.file },
			{ id: 'caption', label: now.caption ? 'Edit caption' : 'Add caption', icon: 'lucide:captions', group: 'picture', disabled: off },
			{ id: 'alt', label: now.alt ? 'Edit alt text' : 'Add alt text', icon: 'lucide:text-quote', group: 'picture', disabled: off },
			{ id: 'link', label: now.link ? 'Edit link' : 'Add link', icon: 'lucide:link', group: 'picture', disabled: off },
			// A tap views the picture, so its side handles, which show while it is selected, are asked for.
			{ id: 'resize', label: 'Resize', icon: 'lucide:move-horizontal', group: 'picture', disabled: off },
			...(now.link ? [{ id: 'open-link', label: 'Open link', icon: 'lucide:external-link', group: 'picture' }] : []),
			{ id: 'copy', label: 'Copy image', icon: 'lucide:copy', group: 'file', disabled: !now.file },
			{ id: 'download', label: pictureHost() ? 'Share…' : 'Download', icon: pictureHost() ? 'lucide:share' : 'lucide:download', group: 'file', disabled: !now.file },
		]
	}
	export function run(id: string): void {
		if (id === 'card:delete') return void control.remove()
		if (id === 'alt' || id === 'link') return openFlyout(id)
		if (id === 'caption') return control.caption()
		if (id === 'open-link') return openLink()
		if (id === 'resize') return control.select()
		;[...actions, ...more].find((a) => a.id === id)?.run()
	}
</script>

<ActionBar label="Image" {actions} {more} menuAll data-testid="picture-bar">
	{#snippet menuEnd()}
		<DropdownMenu.Item disabled={!look.editable} onSelect={() => control.duplicate()} data-testid="picture-bar-duplicate"><ParasolIcon name="lucide:copy-plus" />Duplicate</DropdownMenu.Item>
		<DropdownMenu.Item variant="destructive" disabled={!look.editable} onSelect={() => void control.remove()} data-testid="picture-bar-delete"><ParasolIcon name="lucide:trash-2" />Delete</DropdownMenu.Item>
	{/snippet}
</ActionBar>

<Popover.Root
	bind:open={
		() => flyout !== null,
		(v) => {
			if (v) return
			// Closed by a click outside: what's typed is kept, as Notion's and Google Docs' alt fields do.
			close(true)
		}
	}
>
	<Popover.Content
		customAnchor={anchor}
		align="end"
		class="w-72"
		data-testid={flyout === 'link' ? 'picture-link' : 'picture-alt'}
		onCloseAutoFocus={(e) => {
			e.preventDefault()
			// On a phone the keyboard goes: the picture selected with it still up is one key from gone.
			if (!matchMedia('(hover: none) and (pointer: coarse)').matches) control.select()
			else if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
		}}
	>
		{#if flyout === 'link'}
			<label class="flex flex-col gap-1.5">
				<span class="text-label font-medium">Link</span>
				<Input
					bind:value={draft}
					type="url"
					placeholder="Paste a link"
					aria-invalid={invalid || undefined}
					aria-describedby={invalid ? `${uid}-link-error` : undefined}
					data-testid="picture-link-field"
					oninput={() => (invalid = false)}
					onkeydown={(e: KeyboardEvent) => {
						if (e.key === 'Enter' && !e.isComposing) {
							e.preventDefault()
							done()
						} else if (e.key === 'Escape') {
							e.preventDefault()
							close(false)
						}
					}}
				/>
			</label>
			{#if invalid}<p id="{uid}-link-error" class="text-label text-destructive" data-testid="picture-link-error">Enter a web or email address.</p>{/if}
			<div class="flex justify-end gap-2">
				{#if look.link}<Button size="sm" variant="ghost" onclick={removeLink} data-testid="picture-link-remove">Remove link</Button>{/if}
				<Button size="sm" onclick={done} data-testid="picture-link-done">Done</Button>
			</div>
		{:else}
			<label class="flex flex-col gap-1.5">
				<span class="text-label font-medium">Alt text</span>
				<Textarea
					bind:value={draft}
					rows={2}
					class="min-h-0"
					placeholder="Describe the image"
					data-testid="picture-alt-field"
					onkeydown={(e: KeyboardEvent) => {
						if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
							e.preventDefault()
							close(true)
						} else if (e.key === 'Escape') {
							e.preventDefault()
							close(false)
						}
					}}
				/>
			</label>
			<p class="text-label text-muted-foreground">Read out by screen readers, and shown when the image can't load.</p>
			<div class="flex justify-end">
				<Button size="sm" onclick={done} data-testid="picture-alt-done">Done</Button>
			</div>
		{/if}
	</Popover.Content>
</Popover.Root>
