<!--
  Every keyboard shortcut in one sheet (flourish 113): the app's ActionRegistry read as a list, each
  action with keys under its group's heading, so the sheet, the palette, menus and tooltips can't
  drift. `?` is the usual way in; the app registers that action itself and binds `open`:

    { id: 'help.shortcuts', label: 'Keyboard shortcuts', group: 'Help', keys: ['?'], run: () => (sheet = true) }
    <ShortcutSheet bind:open={sheet} {actions} remember="app:shortcut-platform" />

  The search finds a shortcut by its name, its group or its keys as either platform writes them
  ("ctrl k" and "cmd k" both find ⌘K). Mac | Windows shows the keys the other platform's way,
  for writing docs or helping someone on another machine; it opens on this machine's platform and
  `remember` keeps a choice between visits. Each shortcut's keys are read out as words ("Command
  K"). Hidden actions are listed too: the palette leaves its own ⌘K out, the sheet shouldn't.
-->
<script lang="ts">
	import * as Dialog from '../components/dialog'
	import { Button } from '../components/button'
	import ShortcutKeys from '../ShortcutKeys.svelte'
	import { bindingKeys, keySearchText, keyWords, type ActionRegistry } from '../actions'
	import { search } from '../palette-search'
	import { isMacOs } from '../shortcut-keys'
	import { kitHost } from '../host'
	import { listFade } from '../list-fade'
	import SearchField from './SearchField.svelte'
	import SegmentedControl from './SegmentedControl.svelte'

	let {
		open = $bindable(false),
		actions,
		title = 'Keyboard shortcuts',
		remember,
	}: {
		/** The sheet is showing. Bindable: the app's `?` action sets it. */
		open?: boolean
		/** The app's ActionRegistry: every action with keys is listed under its group. */
		actions: ActionRegistry
		/** The sheet's title. Default: 'Keyboard shortcuts'. */
		title?: string
		/** The localStorage key the Mac | Windows choice is kept under; without it, it starts on this machine's every time. */
		remember?: string
	} = $props()

	type Platform = 'mac' | 'windows'
	const here: Platform = isMacOs(kitHost().os?.()) ? 'mac' : 'windows'
	function saved(): Platform {
		try {
			const got = remember ? globalThis.localStorage?.getItem(remember) : null
			return got === 'mac' || got === 'windows' ? got : here
		} catch {
			return here
		}
	}
	let platform = $state<Platform>(saved())
	function keep(next: Platform) {
		try {
			if (remember) globalThis.localStorage?.setItem(remember, next)
		} catch {
			// Storage is off: the choice lasts until the page reloads.
		}
	}
	const mac = $derived(platform === 'mac')

	let query = $state('')
	$effect(() => {
		if (!open) query = ''
	})

	const rows = $derived(
		open
			? actions
					.list()
					// Each platform's own keys, rebound ones included (ShortcutSettings).
					.map((a) => ({ a, keys: actions.keysOf(a, platform) }))
					.filter(({ keys }) => keys.length)
					.map(({ a, keys }) => ({ id: a.id, label: a.label, group: a.group ?? 'General', keys, also: keys.map(keySearchText).join(' ') }))
			: [],
	)
	const groups = $derived.by(() => {
		const out: { name: string; rows: (typeof rows)[number][] }[] = []
		// The search's ranking would scatter a group; keep the registry's order, filtered.
		const found = new Set(search(rows, query).map((f) => f.item.id))
		for (const r of rows) {
			if (!found.has(r.id)) continue
			let g = out.find((x) => x.name === r.group)
			if (!g) out.push((g = { name: r.group, rows: [] }))
			g.rows.push(r)
		}
		return out
	})
</script>

<Dialog.Root bind:open>
	<Dialog.Content look="surface" size="md" showCloseButton={false} aria-label={title} class="parasol-shortcut-sheet">
		<div class="parasol-shortcuts">
			<div class="parasol-shortcuts-bar">
				<Dialog.Title class="parasol-shortcuts-title">{title}</Dialog.Title>
				<Button variant="ghost" size="sm" aria-label="Close {title}" aria-keyshortcuts="Escape" onclick={() => (open = false)}>
					Close
					<ShortcutKeys keys="esc" aria-hidden="true" />
				</Button>
			</div>
			<div class="parasol-shortcuts-tools">
				<div class="parasol-shortcuts-search"><SearchField bind:value={query} placeholder="Search shortcuts" /></div>
				<SegmentedControl
					label="Show keys for"
					fit={false}
					bind:value={platform}
					onchange={keep}
					options={[
						{ value: 'mac', label: 'Mac' },
						{ value: 'windows', label: 'Windows' },
					]} />
			</div>
			<div class="parasol-shortcuts-body" {@attach listFade()}>
				{#each groups as g (g.name)}
					<section class="parasol-shortcuts-group">
						<h3>{g.name}</h3>
						<ul aria-label={g.name}>
							{#each g.rows as r (r.id)}
								<li data-action={r.id}>
									<span class="parasol-shortcuts-label">{r.label}</span>
									<span class="parasol-shortcuts-keys">
										{#each r.keys as k, i (k)}
											{#if i > 0}<span class="parasol-shortcuts-or">or</span>{/if}
											<ShortcutKeys keys={bindingKeys(k, mac)} aria-label={keyWords(k, mac)} />
										{/each}
									</span>
								</li>
							{/each}
						</ul>
					</section>
				{:else}
					<p class="parasol-shortcuts-none">{query.trim() ? `No shortcuts match “${query.trim()}”.` : 'No shortcuts yet.'}</p>
				{/each}
			</div>
		</div>
	</Dialog.Content>
</Dialog.Root>

<style>
	.parasol-shortcuts {
		display: flex;
		flex-direction: column;
		width: 100%;
		max-height: min(80vh, 40rem);
		min-height: 0;
	}
	.parasol-shortcuts-bar {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		flex: none;
		height: var(--parasol-bar-h-chrome);
		padding-inline: var(--parasol-space-4) var(--parasol-space-2);
		border-bottom: 1px solid var(--border-subtle);
		& :global(.parasol-shortcuts-title) {
			flex: 1;
			min-width: 0;
			margin: 0;
			font-size: var(--parasol-type-title);
			font-weight: 600;
		}
	}
	.parasol-shortcuts-tools {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		flex: none;
		padding: var(--parasol-space-2) var(--parasol-space-4);
	}
	.parasol-shortcuts-search {
		flex: 1;
		min-width: 0;
	}
	.parasol-shortcuts-body {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		overscroll-behavior-y: none;
		scrollbar-gutter: stable;
		padding: 0 var(--parasol-space-4) var(--parasol-space-4);
	}
	.parasol-shortcuts-group {
		& h3 {
			margin: var(--parasol-space-3) 0 var(--parasol-space-1);
			font-size: var(--parasol-type-caption);
			font-weight: 500;
			color: var(--subtle-foreground);
		}
		& ul {
			margin: 0;
			padding: 0;
			list-style: none;
		}
		& li {
			display: flex;
			align-items: center;
			gap: var(--parasol-space-3);
			min-height: var(--parasol-row-h);
			font-size: var(--parasol-type-body);
		}
	}
	.parasol-shortcuts-label {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.parasol-shortcuts-keys {
		display: inline-flex;
		align-items: center;
		gap: var(--parasol-space-1);
		flex: none;
	}
	.parasol-shortcuts-or {
		font-size: var(--parasol-type-caption);
		color: var(--muted-foreground);
	}
	.parasol-shortcuts-none {
		margin: 0;
		padding: var(--parasol-space-4) 0;
		color: var(--muted-foreground);
	}
</style>
