<!--
  A tick box as a value: a yes-or-no shown in a table cell, a card or a list row. On its own it
  only shows the value; with `ontoggle` it is a button that flips it, and a click on it does not
  reach the row around it. For a setting or a form field with a label beside it, use Checkbox
  (@parasolui/ui/checkbox) or Switch.

  `checked="mixed"` is in between, a filled box with a dash (a task in progress). `onmenu` is for
  a box that stands for a choice (a list row's Status): Option/Alt-click, or a long press on a
  touch screen, calls it instead of `ontoggle`, so the app can open the choices.

    <CheckMark checked={row.tested} label="Tested" />
    <CheckMark checked={row.tested} label="Tested" ontoggle={() => (row.tested = !row.tested)} />
-->
<script lang="ts">
	import type { ClassValue, HTMLAttributes } from 'svelte/elements'
	import { LONG_PRESS_MS, LONG_PRESS_SLOP } from '../../drag/long-press.js'

	let {
		checked,
		label,
		ontoggle,
		onmenu,
		class: className,
		...rest
	}: Omit<HTMLAttributes<HTMLElement>, 'class'> & {
		/** Ticked when true; `'mixed'` is in between (a dash). */
		checked: boolean | 'mixed'
		/** The accessible name: what is ticked, usually the property's name. */
		label: string
		/** Called to flip the value; the mark is a button only when given. */
		ontoggle?: (e: MouseEvent) => void
		/** Called on Option/Alt-click or a long press on touch, instead of `ontoggle`, with the box to hang a menu from: the choices behind it. */
		onmenu?: (box: HTMLElement) => void
		/** Classes added to the mark. */
		class?: ClassValue
	} = $props()

	// A long press on touch: the finger rests LONG_PRESS_MS without straying; the click after it is eaten.
	let held: ReturnType<typeof setTimeout> | undefined
	let ate = false
	function down(e: PointerEvent) {
		e.stopPropagation()
		if (!onmenu || e.pointerType !== 'touch') return
		const box = e.currentTarget as HTMLElement
		const x = e.clientX
		const y = e.clientY
		const stop = () => (clearTimeout(held), removeEventListener('pointermove', move), removeEventListener('pointerup', stop), removeEventListener('pointercancel', stop))
		const move = (m: PointerEvent) => Math.hypot(m.clientX - x, m.clientY - y) > LONG_PRESS_SLOP && stop()
		held = setTimeout(() => (stop(), (ate = true), onmenu?.(box)), LONG_PRESS_MS)
		addEventListener('pointermove', move)
		addEventListener('pointerup', stop)
		addEventListener('pointercancel', stop)
	}
	function click(e: MouseEvent) {
		e.stopPropagation()
		if (ate) return void (ate = false)
		if (onmenu && e.altKey) return onmenu(e.currentTarget as HTMLElement)
		ontoggle?.(e)
	}
</script>

{#snippet tick()}
	{#if checked === 'mixed'}<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 8h8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
	{:else if checked}<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>{/if}
{/snippet}

{#if ontoggle}
	<button
		type="button"
		{...rest}
		class={['parasol-check-mark', className]}
		role="checkbox"
		aria-checked={checked}
		aria-label={label}
		onclick={click}
		onpointerdown={down}
		oncontextmenu={onmenu ? (e) => (e.preventDefault(), e.stopPropagation()) : undefined}
	>
		{@render tick()}
	</button>
{:else}
	<span {...rest} class={['parasol-check-mark', className]} role="checkbox" aria-checked={checked} aria-label={label} aria-disabled="true">{@render tick()}</span>
{/if}

<style>
	.parasol-check-mark {
		display: grid;
		flex: none;
		place-items: center;
		width: var(--parasol-space-4);
		height: var(--parasol-space-4);
		border-radius: var(--parasol-radius-4);
		border: 1px solid var(--control-border);
		color: var(--primary-foreground);
	}
	button.parasol-check-mark {
		cursor: pointer;
		/* A long press opens the choices, not the browser's callout or a text selection. */
		-webkit-touch-callout: none;
		user-select: none;
	}
	.parasol-check-mark[aria-checked='true'],
	.parasol-check-mark[aria-checked='mixed'] {
		background: var(--primary);
		border-color: var(--primary);
	}
	.parasol-check-mark svg {
		width: var(--parasol-space-3);
		height: var(--parasol-space-3);
	}
</style>
