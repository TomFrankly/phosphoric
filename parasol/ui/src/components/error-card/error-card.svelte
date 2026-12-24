<!--
  Something failed and the person's work is safe: what happened,
  that it will try again on its own ("Trying again in 4s", backing off 2, 4, 8, 16, 30 seconds),
  Retry to try now, and Copy details (the error, its ID and when) for a bug report. For a failed
  load in a pane, a dialog's failed step, a view's error. While a try runs it says "Trying again…".

    <ErrorCard title="Couldn’t load your flows" {error} retry={load} />

  `retry` is the work to try again: when it resolves, the caller has what it wanted and takes the
  card away (`onrecover` says so); when it throws, the card counts down to the next try. Without
  `retry` it only says what happened, with Copy details. `auto={false}` keeps Retry and drops the
  countdown. After the last of `delays` it stops trying on its own and keeps Retry.
-->
<script lang="ts" module>
	/** Seconds before each automatic try: it backs off, then stops. */
	export const RETRY_DELAYS = [2, 4, 8, 16, 30]

	/** A short ID to quote in a bug report ("E-4K9Q2T"). */
	export const errorId = () => `E-${Math.random().toString(36).slice(2, 8).toUpperCase()}`
</script>

<script lang="ts">
	import { Button } from '../button/index.js'
	import ParasolIcon from '../../icon.svelte'
	import { errorText } from '../../sync.svelte'
	import { cn } from '../../utils.js'

	let {
		title = 'Something went wrong',
		description,
		error,
		retry,
		auto = true,
		delays = RETRY_DELAYS,
		id = errorId(),
		onrecover,
		class: className,
	}: {
		/** The headline. Default: 'Something went wrong'. */
		title?: string
		/** What still holds ("Your changes are kept on this device."). Defaults to the error's message. */
		description?: string
		/** The error, for its message and Copy details. */
		error?: unknown
		/** Tries the work again; throw (or reject) when it fails again. */
		retry?: () => unknown
		/** Try again on its own, backing off by `delays`. */
		auto?: boolean
		/** Seconds to wait before each automatic retry. Default: [2, 4, 8, 16, 30]. */
		delays?: number[]
		/** The error's ID in Copy details; one is made up when not given. */
		id?: string
		/** The retry worked. */
		onrecover?: () => void
		/** Classes added to the card. */
		class?: string
	} = $props()

	let tries = $state(0)
	let busy = $state(false)
	let left = $state<number | null>(null)
	let lastError = $state<unknown>(undefined)
	let copied = $state(false)
	const at = new Date()
	const shown = $derived(lastError ?? error)
	const message = $derived(description ?? errorText(shown))

	// The countdown to the next automatic try, while there is one left.
	$effect(() => {
		if (!retry || !auto || busy || tries >= delays.length) {
			left = null
			return
		}
		left = delays[tries]
		const t = setInterval(() => {
			if (left === null) return
			left -= 1
			if (left <= 0) void attempt()
		}, 1000)
		return () => clearInterval(t)
	})

	async function attempt() {
		if (!retry || busy) return
		busy = true
		left = null
		try {
			await retry()
			busy = false
			onrecover?.()
		} catch (e) {
			lastError = e
			tries += 1
			busy = false
		}
	}

	function details() {
		const stack = shown instanceof Error && shown.stack ? `\n\n${shown.stack}` : ''
		return [`${title}`, `Error ID: ${id}`, `When: ${at.toISOString()}`, errorText(shown) && `Message: ${errorText(shown)}`].filter(Boolean).join('\n') + stack
	}

	let copiedTimer: ReturnType<typeof setTimeout> | undefined
	$effect(() => () => clearTimeout(copiedTimer))
	async function copy() {
		try {
			await navigator.clipboard.writeText(details())
			copied = true
			clearTimeout(copiedTimer)
			copiedTimer = setTimeout(() => (copied = false), 1500)
		} catch {
			copied = false
		}
	}
</script>

<div class={cn('parasol-error-card', className)} role="alert" data-testid="error-card">
	<ParasolIcon name="lucide:circle-alert" class="parasol-error-card-icon" />
	<div class="parasol-error-card-body">
		<p class="parasol-error-card-title">{title}</p>
		{#if message}<p class="parasol-error-card-text">{message}</p>{/if}
		<div class="parasol-error-card-foot">
			{#if retry}
				<Button variant="outline" size="xs" disabled={busy} onclick={() => attempt()} data-testid="error-retry">
					<ParasolIcon name="lucide:rotate-cw" class={busy ? 'animate-spin' : ''} />{busy ? 'Trying again…' : left !== null ? 'Retry now' : 'Retry'}
				</Button>
			{/if}
			<Button variant="ghost" size="xs" onclick={copy} data-testid="error-copy">
				<ParasolIcon name={copied ? 'lucide:check' : 'lucide:copy'} />{copied ? 'Copied' : 'Copy details'}
			</Button>
			{#if left !== null}<span class="parasol-error-card-wait" aria-live="off" data-testid="error-countdown">Trying again in {left}s</span>{/if}
		</div>
	</div>
</div>

<style>
	.parasol-error-card {
		display: flex;
		gap: 0.625rem;
		max-width: 28rem;
		padding: 0.75rem 0.875rem;
		border-radius: var(--parasol-radius-8, 0.5rem);
		background: color-mix(in oklab, var(--color-parasol-status-error) 6%, var(--background));
		box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--color-parasol-status-error) 24%, var(--border));
		color: var(--foreground);
		font-size: var(--parasol-type-label);
	}
	.parasol-error-card :global(.parasol-error-card-icon) {
		width: 1rem;
		height: 1rem;
		flex: none;
		margin-top: 0.125rem;
		color: var(--color-parasol-status-error);
	}
	.parasol-error-card-body {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		min-width: 0;
	}
	.parasol-error-card-title {
		margin: 0;
		font-weight: 600;
		color: var(--foreground-strong, var(--foreground));
	}
	.parasol-error-card-text {
		margin: 0;
		color: var(--muted-foreground);
		overflow-wrap: anywhere;
	}
	.parasol-error-card-foot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.375rem;
		margin-top: 0.375rem;
	}
	.parasol-error-card-wait {
		color: var(--muted-foreground);
		font-size: var(--parasol-type-caption);
		font-variant-numeric: tabular-nums;
	}
</style>
