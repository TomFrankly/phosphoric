<!--
  Keyboard shortcuts, rebindable: a SettingsDialog page with every action in the app's
  ActionRegistry as a table (Action, Shortcut, Conflicts), searchable by name, group, id or keys.

  - Click a row (or its shortcut) to record: press the new keys. Esc cancels; Tab or a click away
    leaves the shortcut as it was. ⌘, Ctrl or Alt is required, keys the browser keeps (⌘T, ⌘W…)
    and keys another action has are refused with the reason under the row (shortcut-record.ts).
    Letters and digits are recorded so another keyboard layout doesn't break them.
  - Mac and Windows shortcuts are set separately: the switch picks which (this machine's first).
  - Each row says where its shortcut comes from (Default, Shared default, Custom), and has Reset
    (back to the default) while it's custom and Clear (no shortcut) while it has one. Reset all
    puts back every default on the platform shown.
  - Conflicts: another action with the same keys, or a key Chrome on Windows uses.
  - A second shortcut shows after "or"; modifiers are key caps.

  The overrides go where the registry keeps them (`actions.useOverrides(store)`): only what was
  changed is kept, so a later default reaches everyone who never changed that shortcut.

    const shortcuts = persisted<KeyOverrides>('app:shortcuts', {}, { store: 'changes', sync: true })
    actions.useOverrides(shortcuts)
    {#if page.id === 'shortcuts'}<ShortcutSettings {actions} />{/if}
-->
<script lang="ts" module>
	import type { SettingsPage } from './SettingsDialog.svelte'

	/** The page for a SettingsDialog's list, found by the words on it. */
	export const SHORTCUT_SETTINGS_PAGE: SettingsPage = {
		id: 'shortcuts',
		label: 'Keyboard shortcuts',
		icon: 'lucide:keyboard',
		keywords: ['Shortcuts', 'Keys', 'Hotkeys', 'Rebind', 'Record', 'Conflicts', 'Mac', 'Windows', 'Reset'],
	}
</script>

<script lang="ts">
	import { tick } from 'svelte'
	import { Button } from '../components/button'
	import ParasolIcon from '../icon.svelte'
	import ShortcutKeys from '../ShortcutKeys.svelte'
	import { bindingKeys, hostPlatform, keySearchText, keyWords, labelOf, type ActionRegistry, type KeyOverrides, type KeySource, type Platform } from '../actions'
	import { keyWarning, recordKey, type ReservedKey } from '../shortcut-record'
	import { search } from '../palette-search'
	import { announce } from '../announce'
	import SearchField from './SearchField.svelte'
	import SegmentedControl from './SegmentedControl.svelte'
	import { shellTooltip } from './shellTooltip.svelte'

	let {
		actions,
		platform = $bindable(hostPlatform()),
		reserved,
		warn,
	}: {
		/** The app's ActionRegistry: every action is a row, and changed shortcuts are kept where it keeps its overrides. */
		actions: ActionRegistry
		/** Whose shortcuts are shown and set: this machine's to start with. */
		platform?: Platform
		/** Keys to refuse (shortcut-record's RESERVED_KEYS by default; an app in its own window may keep fewer). */
		reserved?: ReservedKey[]
		/** Keys to warn about in Conflicts (WARN_KEYS by default). */
		warn?: ReservedKey[]
	} = $props()

	// Without a store of the app's, changes last until the page reloads (and still work).
	const local = $state<{ current: KeyOverrides }>({ current: {} })
	$effect.pre(() => {
		if (!actions.keepsOverrides()) actions.useOverrides(local)
	})

	/** The machine the keys are pressed on: ⌘ is Mod on a Mac. */
	const machineMac = hostPlatform() === 'mac'
	const mac = $derived(platform === 'mac')

	const SOURCE: Record<KeySource, string> = { custom: 'Custom', default: 'Default', fallback: 'Shared default', none: 'No shortcut' }

	let query = $state('')
	/** The action whose keys are being recorded. */
	let recording = $state<string | null>(null)
	/** Why the last keys pressed for an action were refused. */
	let refused = $state<{ id: string; reason: string } | null>(null)
	let root = $state<HTMLElement | null>(null)
	/** Bumped on every change made here, for a registry whose store isn't reactive state. */
	let changes = $state(0)

	const rows = $derived.by(() => {
		void changes
		return actions.list().map((a) => {
			const keys = actions.keysOf(a, platform)
			return {
				id: a.id,
				label: labelOf(a),
				group: a.group ?? 'General',
				keys,
				source: actions.keySource(a, platform),
				fixed: !!a.browserKeys,
				also: [a.id, a.label, ...keys.map(keySearchText)].join(' '),
			}
		})
	})
	const anyCustom = $derived.by(() => {
		void changes
		return actions.hasOverrides(platform)
	})
	const groups = $derived.by(() => {
		const out: { name: string; rows: (typeof rows)[number][] }[] = []
		const found = query.trim() ? new Set(search(rows, query).map((f) => f.item.id)) : null
		for (const r of rows) {
			if (found && !found.has(r.id)) continue
			let g = out.find((x) => x.name === r.group)
			if (!g) out.push((g = { name: r.group, rows: [] }))
			g.rows.push(r)
		}
		return out
	})

	/** What a row's shortcut clashes with: other actions with the same keys, and keys to warn about. */
	function conflicts(id: string, keys: string[]): string[] {
		const out = actions.conflictsOf(id, platform).map((c) => `${keyWords(c.binding, mac)}: also ${c.actions.map((a) => labelOf(a)).join(', ')}`)
		for (const k of keys) {
			const w = keyWarning(k, platform, warn)
			if (w) out.push(`${keyWords(k, mac)}: ${w}`)
		}
		return out
	}

	async function focusKeys(id: string) {
		await tick()
		root?.querySelector<HTMLElement>(`[data-action="${CSS.escape(id)}"] [data-shortcut-edit]`)?.focus()
	}

	function start(id: string) {
		refused = null
		recording = id
	}
	function stop(refocus = true) {
		const id = recording
		recording = null
		if (id && refocus) void focusKeys(id)
	}

	// While recording, every key comes here first (capture), so the app's own shortcuts, the
	// dialog's Esc and the rows' arrows don't act on it.
	$effect(() => {
		const id = recording
		if (!id) return
		const label = actions.labelOf(id)
		const onkey = (e: KeyboardEvent) => {
			// Tab moves on, leaving the shortcut as it was.
			if (e.key === 'Tab' && !(e.metaKey || e.ctrlKey || e.altKey)) return stop(false)
			e.preventDefault()
			e.stopImmediatePropagation()
			const got = recordKey(e, {
				mac: machineMac,
				platform,
				reserved,
				taken: (binding) => {
					const other = actions.actionWithKeys(binding, platform, id)
					return other ? labelOf(other) : null
				},
			})
			if (got.kind === 'wait') return
			if (got.kind === 'cancel') {
				announce('Canceled')
				return stop()
			}
			if (got.kind === 'refused') {
				refused = { id, reason: got.reason }
				return announce(got.reason)
			}
			actions.setKeys(id, platform, [got.binding])
			changes++
			refused = null
			announce(`${label} is now ${keyWords(got.binding, mac)}`)
			stop()
		}
		// Keys let go are the recorder's too, so a ⌘ released doesn't reach the app.
		const swallow = (e: KeyboardEvent) => e.stopImmediatePropagation()
		window.addEventListener('keydown', onkey, true)
		window.addEventListener('keyup', swallow, true)
		return () => {
			window.removeEventListener('keydown', onkey, true)
			window.removeEventListener('keyup', swallow, true)
		}
	})

	function reset(id: string) {
		actions.resetKeys(id, platform)
		changes++
		refused = null
		announce(`${actions.labelOf(id)}: default shortcut`)
	}
	function clear(id: string) {
		actions.setKeys(id, platform, [])
		changes++
		refused = null
		announce(`${actions.labelOf(id)}: no shortcut`)
	}
	function resetAll() {
		actions.resetAllKeys(platform)
		changes++
		refused = null
		announce(`Every ${mac ? 'Mac' : 'Windows'} shortcut is back to its default`)
	}
</script>

<div class="parasol-shortcut-settings" bind:this={root}>
	<div class="parasol-ss-tools">
		<div class="parasol-ss-search"><SearchField bind:value={query} placeholder="Search shortcuts" /></div>
		<SegmentedControl
			label="Shortcuts for"
			fit={false}
			bind:value={platform}
			onchange={() => ((recording = null), (refused = null))}
			options={[
				{ value: 'mac', label: 'Mac' },
				{ value: 'windows', label: 'Windows' },
			]} />
		<Button variant="ghost" size="sm" class="parasol-ss-reset-all" disabled={!anyCustom} onclick={resetAll} aria-label="Reset all {mac ? 'Mac' : 'Windows'} shortcuts" {@attach shellTooltip({ text: `Reset all ${mac ? 'Mac' : 'Windows'} shortcuts` })}>
			<ParasolIcon name="lucide:rotate-ccw" />
			<span class="parasol-ss-reset-all-label">Reset all</span>
		</Button>
	</div>

	<div class="parasol-ss-table" role="table" aria-label="Keyboard shortcuts for {mac ? 'Mac' : 'Windows'}">
		<div class="parasol-ss-row parasol-ss-head" role="row">
			<span role="columnheader">Action</span>
			<span role="columnheader">Shortcut</span>
			<span role="columnheader" class="parasol-ss-conflicts-head">Conflicts</span>
			<span role="columnheader"><span class="sr-only">Reset or clear</span></span>
		</div>
		{#each groups as g (g.name)}
			<div class="parasol-ss-group" role="rowgroup" aria-label={g.name}>
				<div class="parasol-ss-group-name" role="row"><span role="rowheader">{g.name}</span></div>
				{#each g.rows as r (r.id)}
					{@const clash = conflicts(r.id, r.keys)}
					<!-- A click anywhere on the row records too; the shortcut button is the keyboard's way in. -->
					<!-- svelte-ignore a11y_click_events_have_key_events -->
					<div
						class="parasol-ss-row"
						role="row"
						tabindex="-1"
						data-action={r.id}
						data-recording={recording === r.id || undefined}
						data-conflict={clash.length ? '' : undefined}
						onclick={(e) => {
							if (r.fixed || (e.target as HTMLElement).closest('[data-row-button]')) return
							start(r.id)
						}}>
						<span class="parasol-ss-action" role="cell">
							<span class="parasol-ss-label">{r.label}</span>
							<span class="parasol-ss-source" data-source={r.source}>{r.fixed ? 'Set by the app' : SOURCE[r.source]}</span>
						</span>
						<span class="parasol-ss-keys" role="cell">
							{#if recording === r.id}
								<span class="parasol-ss-recorder" role="status" aria-live="polite">Press keys…</span>
							{:else}
								<button
									type="button"
									class="parasol-ss-edit"
									data-shortcut-edit
									disabled={r.fixed}
									aria-label="{r.label}: {r.keys.length ? r.keys.map((k) => keyWords(k, mac)).join(' or ') : 'no shortcut'}. Change shortcut"
									{@attach shellTooltip({ text: r.fixed ? 'Set by the app' : 'Change shortcut' })}
									onclick={(e) => (e.stopPropagation(), start(r.id))}>
									{#each r.keys as k, i (k)}
										{#if i > 0}<span class="parasol-ss-or">or</span>{/if}
										<ShortcutKeys keys={bindingKeys(k, mac)} aria-hidden="true" />
									{:else}
										<span class="parasol-ss-none">None</span>
									{/each}
								</button>
							{/if}
						</span>
						<span class="parasol-ss-conflicts" role="cell">
							{#each clash as c (c)}<span class="parasol-ss-clash"><ParasolIcon name="lucide:triangle-alert" class="parasol-ss-clash-icon" />{c}</span>{/each}
						</span>
						<span class="parasol-ss-buttons" role="cell">
							{#if r.source === 'custom'}
								<Button variant="ghost" size="icon-sm" data-row-button aria-label="Reset {r.label}" onclick={() => reset(r.id)} {@attach shellTooltip({ text: 'Reset to default' })}>
									<ParasolIcon name="lucide:rotate-ccw" />
								</Button>
							{/if}
							{#if r.keys.length && !r.fixed}
								<Button variant="ghost" size="icon-sm" data-row-button aria-label="Clear {r.label}" onclick={() => clear(r.id)} {@attach shellTooltip({ text: 'Clear shortcut' })}>
									<ParasolIcon name="lucide:x" />
								</Button>
							{/if}
						</span>
						{#if refused?.id === r.id}
							<span class="parasol-ss-refused" role="cell" data-refused>{refused.reason}</span>
						{/if}
					</div>
				{/each}
			</div>
		{:else}
			<p class="parasol-ss-empty">{query.trim() ? `No actions match “${query.trim()}”.` : 'No actions yet.'}</p>
		{/each}
	</div>
</div>

<style>
	.parasol-shortcut-settings {
		container: parasol-shortcut-settings / inline-size;
		display: flex;
		flex-direction: column;
		gap: var(--parasol-space-2);
		min-width: 0;
	}
	.parasol-ss-tools {
		display: flex;
		align-items: center;
		gap: var(--parasol-space-2);
		flex-wrap: nowrap;
	}
	.parasol-ss-search {
		flex: 1;
		min-width: 0;
	}
	.parasol-ss-row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 12rem minmax(0, 10rem) 3.75rem;
		grid-template-areas: 'action keys conflicts buttons' 'refused refused refused refused';
		align-items: center;
		column-gap: var(--parasol-space-3);
		min-height: var(--parasol-row-h);
		padding: var(--parasol-space-1) var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		font-size: var(--parasol-type-body);
		cursor: default;
		@media (hover: hover) {
			&:not(.parasol-ss-head):hover {
				background: var(--parasol-tint-hover);
			}
		}
		&[data-recording] {
			background: var(--parasol-tint-active);
		}
	}
	.parasol-ss-head {
		min-height: 0;
		padding-block: var(--parasol-space-1);
		border-bottom: 1px solid var(--border-subtle);
		border-radius: 0;
		font-size: var(--parasol-type-caption);
		font-weight: 500;
		color: var(--subtle-foreground);
	}
	.parasol-ss-group-name {
		padding: var(--parasol-space-3) var(--parasol-space-2) var(--parasol-space-1);
		font-size: var(--parasol-type-caption);
		font-weight: 500;
		color: var(--subtle-foreground);
	}
	.parasol-ss-action {
		grid-area: action;
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.parasol-ss-label {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.parasol-ss-source {
		font-size: var(--parasol-type-caption);
		color: var(--muted-foreground);
		&[data-source='custom'] {
			color: var(--foreground);
		}
	}
	.parasol-ss-keys {
		grid-area: keys;
		display: flex;
		align-items: center;
		min-width: 0;
	}
	.parasol-ss-edit {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		max-width: 100%;
		gap: var(--parasol-space-1);
		min-height: 1.75rem;
		padding: 0 var(--parasol-space-2);
		margin-left: calc(var(--parasol-space-2) * -1);
		border: 0;
		border-radius: var(--parasol-radius-6);
		background: transparent;
		color: inherit;
		font: inherit;
		@media (hover: hover) {
			&:not(:disabled):hover {
				background: var(--parasol-tint-hover);
			}
		}
		&:focus-visible {
			outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
			outline-offset: var(--parasol-focus-ring-offset);
		}
	}
	.parasol-ss-or,
	.parasol-ss-none {
		font-size: var(--parasol-type-caption);
		color: var(--muted-foreground);
	}
	.parasol-ss-recorder {
		display: inline-flex;
		align-items: center;
		min-height: 1.75rem;
		padding: 0 var(--parasol-space-2);
		margin-left: calc(var(--parasol-space-2) * -1);
		border-radius: var(--parasol-radius-6);
		outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
		color: var(--muted-foreground);
		font-size: var(--parasol-type-caption);
	}
	.parasol-ss-conflicts {
		grid-area: conflicts;
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
		font-size: var(--parasol-type-caption);
		color: var(--muted-foreground);
	}
	.parasol-ss-clash {
		display: flex;
		align-items: baseline;
		gap: var(--parasol-space-1);
		& :global(.parasol-ss-clash-icon) {
			flex: none;
			width: 0.75rem;
			height: 0.75rem;
			align-self: center;
			color: var(--parasol-status-warning, var(--warning, currentColor));
		}
	}
	.parasol-ss-buttons {
		grid-area: buttons;
		display: flex;
		justify-content: flex-end;
		gap: 2px;
	}
	.parasol-ss-refused {
		grid-area: refused;
		padding-top: var(--parasol-space-1);
		font-size: var(--parasol-type-caption);
		color: var(--destructive);
	}
	.parasol-ss-empty {
		margin: 0;
		padding: var(--parasol-space-4) var(--parasol-space-2);
		color: var(--muted-foreground);
	}
	/* Narrow: conflicts go under the action, and Reset all is its icon. */
	@container parasol-shortcut-settings (width < 30rem) {
		.parasol-ss-row {
			grid-template-columns: minmax(0, 1fr) auto 3.75rem;
			grid-template-areas: 'action keys buttons' 'conflicts conflicts conflicts' 'refused refused refused';
		}
		.parasol-ss-conflicts-head {
			display: none;
		}
		.parasol-ss-reset-all-label {
			display: none;
		}
	}
</style>
