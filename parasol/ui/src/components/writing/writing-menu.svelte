<!--
  The writing modes in a page's ⋯ menu: a Writing submenu with Focus Mode,
  Hemingway Mode and Paper Mode (each ticked when on), Teleprompter…, and Writing settings….
  Focus mode is the window's (writingModes.focus); Paper and Hemingway are the page's, so the app
  binds them (writingModes.on(id, …) remembers them per page). Place it inside a
  DropdownMenu.Content.

    <WritingMenu bind:paper bind:hemingway onteleprompter={() => (prompter = true)} onsettings={() => openSettings('writing')} />

  `shortcuts` puts each one's keys at the row's end ("mod+shift+p"), as the app binds them.

  While Paper Mode is on, Paper Color and Paper Background (PaperMenu) sit under it. Every row has
  an icon, so all the names start at one edge.
-->
<script lang="ts">
	import ParasolIcon from '../../icon.svelte'
	import * as DropdownMenu from '../dropdown-menu'
	import { bindingKeys } from '../../actions'
	import { isMacOs } from '../../shortcut-keys'
	import { writingModes } from './setting.svelte'
	import PaperMenu from './paper-menu.svelte'

	type Mode = 'focus' | 'hemingway' | 'paper' | 'teleprompter'

	let {
		open = $bindable(false),
		paper = $bindable(false),
		hemingway = $bindable(false),
		onteleprompter,
		onsettings,
		shortcuts = {},
	}: {
		/** The submenu is open. */
		open?: boolean
		/** Paper mode is on for this page. */
		paper?: boolean
		/** Hemingway mode is on for this page. */
		hemingway?: boolean
		/** Opens the Teleprompter on this page; without it the row is left out. */
		onteleprompter?: () => void
		/** Opens the writing settings; without it the row is left out. */
		onsettings?: () => void
		/** Each mode's shortcut, as the app binds it ("mod+shift+m"). */
		shortcuts?: Partial<Record<Mode, string>>
	} = $props()

	const mac = isMacOs()
	const keys = (m: Mode) => (shortcuts[m] ? bindingKeys(shortcuts[m]!, mac) : undefined)
</script>

<DropdownMenu.Sub bind:open>
	<DropdownMenu.SubTrigger data-testid="writing-menu"><ParasolIcon name="lucide:pen-line" />Writing</DropdownMenu.SubTrigger>
	<DropdownMenu.SubContent class="min-w-72">
		<DropdownMenu.CheckboxItem bind:checked={() => writingModes.focus, (v) => (writingModes.focus = v)} data-testid="writing-focus">
			<ParasolIcon name="lucide:scan" />Focus Mode
			{#if keys('focus')}<DropdownMenu.Shortcut keys={keys('focus')} />{/if}
		</DropdownMenu.CheckboxItem>
		<DropdownMenu.CheckboxItem bind:checked={hemingway} data-testid="writing-hemingway">
			<ParasolIcon name="lucide:feather" />Hemingway Mode
			{#if keys('hemingway')}<DropdownMenu.Shortcut keys={keys('hemingway')} />{/if}
		</DropdownMenu.CheckboxItem>
		<DropdownMenu.CheckboxItem bind:checked={paper} data-testid="writing-paper">
			<ParasolIcon name="lucide:file-text" />Paper Mode
			{#if keys('paper')}<DropdownMenu.Shortcut keys={keys('paper')} />{/if}
		</DropdownMenu.CheckboxItem>
		{#if paper}<PaperMenu />{/if}
		{#if onteleprompter}
			<DropdownMenu.Separator />
			<DropdownMenu.Item onSelect={onteleprompter} data-testid="writing-teleprompter">
				<ParasolIcon name="lucide:presentation" />Teleprompter
				{#if keys('teleprompter')}<DropdownMenu.Shortcut keys={keys('teleprompter')} />{/if}
			</DropdownMenu.Item>
		{/if}
		{#if onsettings}
			<DropdownMenu.Separator />
			<DropdownMenu.Item onSelect={onsettings} data-testid="writing-settings"><ParasolIcon name="lucide:settings-2" />Writing settings…</DropdownMenu.Item>
		{/if}
	</DropdownMenu.SubContent>
</DropdownMenu.Sub>
