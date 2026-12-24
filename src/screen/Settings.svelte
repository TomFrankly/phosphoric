<!-- Every setting, over the page so that each change is seen as it's made. Up and down choose, left and right change. -->
<script module lang="ts">
	export type Row = { group: string; label: string; value: string; amount?: number; step: (by: 1 | -1) => void; set?: (amount: number) => void }
</script>

<script lang="ts">
	let { rows, close }: { rows: Row[]; close: () => void } = $props()
	let at = $state(0)
	let list = $state<HTMLElement>()

	const go = (to: number) => {
		at = (to + rows.length) % rows.length
		list?.querySelectorAll<HTMLElement>('[data-row]')[at]?.focus()
	}
	function key(e: KeyboardEvent) {
		if (e.altKey || e.ctrlKey || e.metaKey) return
		const does = {
			ArrowDown: () => go(at + 1),
			ArrowUp: () => go(at - 1),
			Tab: () => go(at + (e.shiftKey ? -1 : 1)),
			ArrowRight: () => rows[at].step(1),
			ArrowLeft: () => rows[at].step(-1),
			Enter: () => rows[at].step(1),
			' ': () => rows[at].step(1),
			Escape: close,
		}[e.key]
		if (!does) return
		does()
		e.preventDefault()
		e.stopPropagation()
	}
	const turn = (e: PointerEvent, row: Row) => {
		const box = (e.currentTarget as HTMLElement).getBoundingClientRect()
		row.set?.(Math.min(1, Math.max(0, Math.round(((e.clientX - box.left) / box.width) * 20) / 20)))
	}
	const start = (el: HTMLElement) => el.querySelector<HTMLElement>('[data-row]')?.focus()
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (a press beside the box closes it; Escape does too) -->
<div class="cover" data-overlay onpointerdown={(e) => e.target === e.currentTarget && close()}>
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<div class="box" role="dialog" tabindex="-1" aria-label="Settings" onkeydown={key}>
		<div class="head"><span>Settings</span><button type="button" onclick={close}>Esc</button></div>
		<div class="rows" bind:this={list} {@attach start}>
			{#each rows as row, i (row.label)}
				{#if row.group !== rows[i - 1]?.group}<div class="group">{row.group}</div>{/if}
				<div
					class="row"
					class:at={i === at}
					data-row
					data-at={i === at || undefined}
					tabindex={i === at ? 0 : -1}
					role="spinbutton"
					aria-label={row.label}
					aria-valuenow={row.amount === undefined ? undefined : Math.round(row.amount * 100)}
					aria-valuetext={row.value}
					onfocus={() => (at = i)}
				>
					<span>{row.label}</span>
					<span class="value">
						<button type="button" tabindex="-1" aria-label="{row.label}: less" onclick={() => row.step(-1)}>&lt;</button>
						{#if row.amount === undefined}
							<span class="word">{row.value}</span>
						{:else}
							<span class="bar" onpointerdown={(e) => turn(e, row)} onpointermove={(e) => e.buttons & 1 && turn(e, row)}><i style:width="{row.amount * 100}%"></i></span>
						{/if}
						<button type="button" tabindex="-1" aria-label="{row.label}: more" onclick={() => row.step(1)}>&gt;</button>
					</span>
				</div>
			{/each}
		</div>
	</div>
</div>

<style>
	.cover {
		position: fixed;
		inset: 0;
		z-index: 60;
		display: flex;
		justify-content: flex-end;
		padding: calc(var(--row) * 3) 3rem calc(var(--row) * 3);
	}
	.box {
		width: min(calc(var(--cell) * 46), 100%);
		display: flex;
		flex-direction: column;
		align-self: flex-start;
		max-height: 100%;
		background: #000;
		border: 1px solid #5a5a5a;
		line-height: var(--row);
	}
	.head {
		display: flex;
		justify-content: space-between;
		padding: 0 0.6rem;
		color: #000;
		background: var(--bar);
		font-weight: 600;
	}
	.rows {
		min-height: 0;
		overflow-y: auto;
		padding-bottom: 0.3rem;
	}
	.group {
		padding: calc(var(--row) / 3) 0.6rem 0;
		color: #8f8f8f;
	}
	.row {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
		padding: 0 0.6rem;
		outline: 0;
		white-space: nowrap;
		cursor: default;
	}
	.value {
		display: flex;
		width: calc(var(--cell) * 25);
		gap: var(--cell);
	}
	.word {
		flex: 1;
		overflow: hidden;
		text-align: center;
	}
	.bar {
		flex: 1;
		height: calc(var(--row) / 2);
		align-self: center;
		background: #3a3a3a;
		cursor: ew-resize;
		touch-action: none;
	}
	.bar i {
		display: block;
		height: 100%;
		background: #c4c4c4;
	}
	.at {
		color: #000;
		background: var(--bar);
		font-weight: 600;
	}
	.at .bar {
		background: #777;
	}
	.at .bar i {
		background: #000;
	}
	button {
		border: 0;
		padding: 0;
		background: transparent;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	@media (max-width: 640px) {
		.cover {
			padding-inline: 0.7rem;
		}
		.value {
			width: calc(var(--cell) * 19);
			gap: calc(var(--cell) / 2);
		}
		.row {
			gap: 0.3rem;
		}
	}
</style>
