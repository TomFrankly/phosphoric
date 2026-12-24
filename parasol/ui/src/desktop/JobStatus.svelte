<!--
  What the app is doing in the background, for a PaneFoot (flourish 96): nothing while it's idle;
  while jobs run, a spinner and the one job's label (with its percent) or how many are running.
  Pressing it opens a popover that lists each job with its progress and a Cancel button. The jobs
  come from a JobList (jobs.svelte.ts): the app starts, updates and ends them.

    const jobs = createJobs()
    <PaneFoot label="Status bar"><JobStatus {jobs} /></PaneFoot>
-->
<script lang="ts">
	import * as Popover from '../components/popover'
	import { Button } from '../components/button'
	import ParasolIcon from '../icon.svelte'
	import { jobsSummary, type JobList } from './jobs.svelte'

	let { jobs }: {
		/** The app's background jobs (createJobs()). */
		jobs: JobList
	} = $props()

	let open = $state(false)
	const summary = $derived(jobsSummary(jobs.list))
	$effect(() => {
		if (!jobs.list.length) open = false
	})
</script>

{#if jobs.list.length}
	<Popover.Root bind:open>
		<Popover.Trigger>
			{#snippet child({ props })}
				<button {...props} type="button" class="parasol-job-status" aria-label="{summary}: show background work">
					<ParasolIcon name="lucide:loader-circle" class="parasol-job-spin size-3.5" />
					<span class="parasol-job-status-text">{summary}</span>
				</button>
			{/snippet}
		</Popover.Trigger>
		<Popover.Content side="top" align="start" class="w-72 gap-0 p-1.5" aria-label="Background work">
			<ul class="parasol-job-list">
				{#each jobs.list as job (job.id)}
					<li class="parasol-job">
						<div class="parasol-job-text">
							<span class="parasol-job-label">{job.label}</span>
							{#if job.detail}<span class="parasol-job-detail">{job.detail}</span>{/if}
							<span
								class="parasol-job-bar"
								role="progressbar"
								aria-label={job.label}
								aria-valuemin={0}
								aria-valuemax={100}
								aria-valuenow={job.progress === undefined ? undefined : Math.round(job.progress * 100)}
								data-indeterminate={job.progress === undefined || undefined}
								style:--parasol-job-share={job.progress ?? 0}
							></span>
						</div>
						{#if job.cancel}
							<Button variant="ghost" size="sm" onclick={() => jobs.cancel(job.id)}>Cancel</Button>
						{/if}
					</li>
				{/each}
			</ul>
		</Popover.Content>
	</Popover.Root>
{/if}

<style>
	.parasol-job-status {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		min-width: 0;
		height: var(--parasol-control-h-sm);
		padding-inline: 0.5rem;
		border-radius: var(--parasol-radius-6);
		color: var(--muted-foreground);
		background: transparent;
		&[data-state='open'] {
			background: var(--parasol-icon-hover-bg);
			color: var(--foreground);
		}
		@media (hover: hover) {
			&:hover {
				background: var(--parasol-icon-hover-bg);
				color: var(--foreground);
			}
		}
		&:focus-visible {
			outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
			outline-offset: var(--parasol-focus-ring-offset-inset);
		}
	}
	.parasol-job-status-text {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		font-variant-numeric: tabular-nums;
	}
	/* A spinner keeps turning under reduced motion: a frozen one reads as a hang (rule 74). */
	.parasol-job-status :global(.parasol-job-spin) {
		flex: none;
		animation: parasol-job-spin 0.9s linear infinite;
	}
	@keyframes parasol-job-spin {
		to {
			transform: rotate(360deg);
		}
	}
	.parasol-job-list {
		display: flex;
		flex-direction: column;
		gap: 1px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.parasol-job {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.375rem 0.25rem 0.375rem 0.5rem;
	}
	.parasol-job-text {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		flex: 1;
		min-width: 0;
	}
	.parasol-job-label {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--parasol-type-body);
		color: var(--foreground);
	}
	.parasol-job-detail {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: var(--parasol-type-caption);
		color: var(--muted-foreground);
		font-variant-numeric: tabular-nums;
	}
	.parasol-job-bar {
		position: relative;
		display: block;
		height: 4px;
		border-radius: var(--parasol-radius-full);
		background: var(--muted);
		overflow: hidden;
		&::after {
			content: '';
			position: absolute;
			inset: 0;
			border-radius: inherit;
			background: var(--primary);
			transform-origin: left;
			transform: scaleX(var(--parasol-job-share));
			transition: transform var(--parasol-duration-base) var(--parasol-ease-standard);
		}
	}
	/* Can't tell how far: a short stretch that slides across. */
	.parasol-job-bar[data-indeterminate]::after {
		width: 35%;
		animation: parasol-job-slide 1.2s var(--parasol-ease-standard) infinite;
	}
	@keyframes parasol-job-slide {
		from {
			transform: translateX(-100%);
		}
		to {
			transform: translateX(290%);
		}
	}
</style>
