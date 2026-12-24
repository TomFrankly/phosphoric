<!--
  Whether the app's changes are saved: one small pill for a PageHeader's
  actions or a PaneFoot, over a SyncTracker (`@parasolui/ui/sync`). It says, plainly:

    Editing · Saving… · Saved · just now · Offline · 3 queued · Couldn't save  Retry

  Nothing before the first save. Saved keeps its time ("2 min ago"; the exact time in its tooltip),
  Offline says what waits, and a failure keeps a Retry button in the pill. With the `sync-pill`
  flourish (on) each state's words fade in over the last while the tint crosses over; the width
  steps (rule 12). Under reduced motion the durations are 0, so it changes at once.
  In a fitting bar it shows its icon only from the bar's `icons` step (its words move to the tooltip).

    <PageHeader title="Tasks">{#snippet actions()}<SyncStatus {sync} />…{/snippet}</PageHeader>
    <PaneFoot label="Status bar"><SyncStatus {sync} /></PaneFoot>
-->
<script lang="ts">
	import ParasolIcon from '../icon.svelte'
	import { flourishOn } from '../flourish/flag.svelte'
	import { errorText, type SyncState, type SyncTracker } from '../sync.svelte'
	import { BAR_STEP, barStep } from './barStep'
	import { shellTooltip } from './shellTooltip.svelte'

	let { sync, now: clock = Date.now }: {
		/** The app's SyncTracker, whose state the pill shows. */
		sync: SyncTracker
		/** The clock, for "2 min ago". */
		now?: () => number
	} = $props()

	const step = barStep()
	const iconOnly = $derived(step() >= BAR_STEP.icons)

	// "just now" turns into "1 min ago" without anything else changing.
	let now = $state(Date.now())
	$effect(() => {
		if (sync.state !== 'saved') return
		now = clock()
		const t = setInterval(() => (now = clock()), 15_000)
		return () => clearInterval(t)
	})

	const ICON: Record<Exclude<SyncState, 'idle'>, string> = {
		editing: 'lucide:pencil',
		saving: 'lucide:loader-circle',
		saved: 'lucide:check',
		offline: 'lucide:wifi-off',
		failed: 'lucide:circle-alert',
	}

	const status = $derived(sync.state)
	const label = $derived(
		status === 'editing' ? 'Editing' : status === 'saving' ? 'Saving…' : status === 'saved' ? 'Saved' : status === 'offline' ? 'Offline' : status === 'failed' ? 'Couldn’t save' : '',
	)
	const detail = $derived(
		status === 'saved' && sync.savedAt !== null ? ago(now - sync.savedAt) : status === 'offline' && sync.queued ? `${sync.queued} queued` : '',
	)
	const tip = $derived.by(() => {
		const words = [label, detail].filter(Boolean).join(' · ')
		if (status === 'saved' && sync.savedAt !== null) return `Saved at ${new Date(sync.savedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
		if (status === 'offline') return `${words}. Changes save when you’re back online.`
		if (status === 'failed') return [words, errorText(sync.error)].filter(Boolean).join('\n')
		return iconOnly ? words : null
	})

	function ago(ms: number) {
		const min = Math.floor(ms / 60_000)
		if (min < 1) return 'just now'
		if (min < 60) return `${min} min ago`
		const h = Math.floor(min / 60)
		return h < 24 ? `${h} h ago` : 'over a day ago'
	}
</script>

{#if status !== 'idle'}
	<span class="parasol-sync" class:icon-only={iconOnly} class:morph={flourishOn('sync-pill')} data-state={status} data-testid="sync-status">
		{#key status}<span class="parasol-sync-inner">
		<span class="parasol-sync-status" role="status" aria-live="polite" {@attach shellTooltip(tip)}>
			<ParasolIcon name={ICON[status]} class="parasol-sync-icon {status === 'saving' ? 'animate-spin' : ''}" />
			<span class="parasol-sync-words" class:sr-only={iconOnly}>{label}{#if detail}<span class="parasol-sync-detail">{` · ${detail}`}</span>{/if}</span>
		</span>
		{#if status === 'failed'}
			<button type="button" class="parasol-sync-retry" onclick={() => sync.retry()} data-testid="sync-retry">Retry</button>
		{/if}
		</span>{/key}
	</span>
{/if}

<style>
	/* A status, so StatusBadge's tones (rule 40): quiet while all is well, warn offline, error failed. */
	.parasol-sync {
		--tone: var(--muted-foreground);
		display: inline-flex;
		align-items: center;
		flex: none;
		height: var(--parasol-control-h-xs);
		padding-inline: 0.5rem;
		border-radius: var(--parasol-radius-full);
		color: var(--tone);
		font-size: var(--parasol-type-caption);
		font-weight: 500;
		line-height: 1;
		white-space: nowrap;
		overflow: hidden;
		transition:
			background-color var(--parasol-duration-fast) var(--parasol-ease-standard),
			color var(--parasol-duration-fast) var(--parasol-ease-standard);
	}
	.parasol-sync[data-state='offline'] {
		--tone: var(--color-parasol-status-warn);
		background: color-mix(in oklab, var(--tone) 12%, transparent);
	}
	.parasol-sync[data-state='failed'] {
		--tone: var(--color-parasol-status-error);
		background: color-mix(in oklab, var(--tone) 12%, transparent);
		padding-inline-end: 0.125rem;
	}
	.parasol-sync.icon-only:not([data-state='failed']) {
		padding-inline: 0.375rem;
	}
	.parasol-sync-inner {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		flex: none;
	}
	/* Each state's words fade in over the last (rule 12: no width animation); the tint and colour cross over. */
	.parasol-sync.morph .parasol-sync-inner {
		animation: parasol-sync-in var(--parasol-duration-base) var(--parasol-ease-enter) both;
	}
	@keyframes parasol-sync-in {
		from {
			opacity: 0;
			transform: translateY(2px);
		}
	}
	.parasol-sync-status {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
	}
	.parasol-sync :global(.parasol-sync-icon) {
		width: 0.875rem;
		height: 0.875rem;
		flex: none;
	}
	.parasol-sync-detail {
		font-weight: 400;
	}
	.parasol-sync-retry {
		height: calc(var(--parasol-control-h-xs) - 0.25rem);
		padding-inline: 0.5rem;
		border: 0;
		border-radius: var(--parasol-radius-full);
		background: transparent;
		color: inherit;
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
	@media (hover: hover) {
		.parasol-sync-retry:hover {
			background: color-mix(in oklab, var(--tone) 14%, transparent);
		}
	}
</style>
