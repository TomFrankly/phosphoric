<script lang="ts">
	import { Slider as SliderPrimitive } from "bits-ui";
	import type { Snippet } from "svelte";
	import { cn, type WithoutChildrenOrChild } from "../../utils.js";
	import { clamp, dragStep, dragTravel, fine, logRound, onStep, scaleOf, snaps } from "../../scrub.js";

	let {
		ref = $bindable(null),
		value = $bindable(),
		type,
		min = 0,
		max = 100,
		step = 1,
		log = false,
		orientation = "horizontal",
		dir,
		disabled = false,
		onValueChange,
		onValueCommit,
		class: className,
		"aria-label": ariaLabel,
		"aria-labelledby": ariaLabelledby,
		"aria-valuetext": ariaValuetext,
		thumbLabels,
		trackClass,
		rangeClass,
		thumbClass,
		track,
		...restProps
	}: WithoutChildrenOrChild<SliderPrimitive.RootProps> & {
		"aria-valuetext"?: string;
		/**
		 * Parasol UI: log scale, for ranges such as 0.01–10: each stretch of the track multiplies the
		 * value by the same factor, so the low end isn't crammed into a few pixels. Needs `min`
		 * above 0. Values land on three significant figures (and on `step`).
		 */
		log?: boolean;
		/** Parasol UI: a name for each thumb of a range ("Lowest price", "Highest price"), in place of the slider's name. */
		thumbLabels?: string[];
		/** Classes for the track, merged last (wrappers like the playhead restyle it). */
		trackClass?: string;
		/** Classes for the filled range, merged last. */
		rangeClass?: string;
		/** Classes for the thumb, merged last. */
		thumbClass?: string;
		/** Replaces the track and range (a scrubber drawn in chapters). The thumb stays. */
		track?: Snippet;
	} = $props();

	// Parasol UI: the kit's own keys and drag on top of Bits UI's slider:
	// - A range's thumbs never pass each other, and each one's aria-valuemin and aria-valuemax
	//   are its neighbours (the APG's multi-thumb slider), so Home and End go where they say.
	// - Arrows step, Shift+arrow and Page Up/Down take ten steps, Home and End go to the ends.
	// - A drag is relative to where it started: Shift lands on round values, Cmd/Ctrl goes at a
	//   quarter of the speed (@parasolui/ui/pointer), and pressing either mid-drag never makes it jump.
	// - `log` puts the track on a log scale; Bits UI then runs on shares of the track.

	// A list of steps (Bits UI's custom steps) keeps Bits UI's own keys and drag.
	const custom = $derived(Array.isArray(step));
	const by = $derived(typeof step === "number" ? step : 0);
	const useLog = $derived(log && !custom && min > 0 && max > min);
	const scale = $derived(scaleOf(min, max, useLog));
	/** Bits UI's range in log mode: thousandths of the track. */
	const STEPS = 1000;

	const vals = $derived((Array.isArray(value) ? value : [value ?? min]) as number[]);
	const lo = (i: number) => (i > 0 ? vals[i - 1] : min);
	const hi = (i: number) => (i < vals.length - 1 ? vals[i + 1] : max);

	const toInner = (v: number) => (useLog ? Math.round(scale.toShare(v) * STEPS) : v);
	const fromInner = (n: number) => (useLog ? logRound(scale.fromShare(n / STEPS), by) : n);

	function setAll(next: number[]) {
		const out = type === "multiple" ? next : next[0];
		value = out as never;
		onValueChange?.(out as never);
	}
	function setThumb(i: number, v: number) {
		if (v === vals[i]) return;
		setAll(vals.map((x, j) => (j === i ? v : x)));
	}

	// Bits UI's value, in its own units, and what it sets. A thumb that would cross its
	// neighbour stops at it rather than swapping (a press on the track still moves the nearer one).
	const inner = $derived(type === "multiple" ? vals.map(toInner) : toInner(vals[0]));
	function setInner(next: number | number[]) {
		const arr = (Array.isArray(next) ? next : [next]).map(fromInner);
		if (arr.length === vals.length && arr.every((v, i) => v === vals[i])) return;
		setAll(arr.map((v, i) => clamp(v, i > 0 ? vals[i - 1] : min, i < arr.length - 1 ? vals[i + 1] : max)));
	}

	function onkey(e: KeyboardEvent, i: number) {
		if (disabled || custom) return;
		const v = vals[i];
		const big = e.shiftKey || e.key === "PageUp" || e.key === "PageDown" ? 10 : 1;
		const rtl = dir === "rtl" && orientation === "horizontal";
		const up = ["ArrowUp", "PageUp", rtl ? "ArrowLeft" : "ArrowRight"].includes(e.key);
		const down = ["ArrowDown", "PageDown", rtl ? "ArrowRight" : "ArrowLeft"].includes(e.key);
		let next: number;
		if (e.key === "Home") next = lo(i);
		else if (e.key === "End") next = hi(i);
		else if (up || down) {
			const sign = up ? 1 : -1;
			if (useLog) {
				// A hundredth of the track, and never less than a step.
				next = logRound(scale.fromShare(scale.toShare(v) + (sign * big) / 100), by);
				if (next === v) next = onStep(v + sign * by, by);
			} else next = onStep(v + sign * big * by, by);
		} else return;
		e.preventDefault(); // Bits UI's own keys stay out
		setThumb(i, clamp(next, lo(i), hi(i)));
		onValueCommit?.(value as never);
	}

	// The relative drag: once Bits UI has placed and focused the thumb on pointerdown, moves are
	// ours (caught on the window before they reach Bits UI's listener on the document).
	$effect(() => {
		const root = ref as HTMLElement | null;
		if (!root || disabled || custom) return;
		const vertical = orientation === "vertical";
		function down(e: PointerEvent) {
			if (e.button !== 0) return;
			const travel = dragTravel(e.clientX, e.clientY);
			let at: { i: number; share: number; len: number } | null = null;
			const move = (ev: PointerEvent) => {
				if (ev.pointerId !== e.pointerId) return;
				if (!at) {
					const thumbs = [...root!.querySelectorAll('[data-slot="slider-thumb"]')];
					const i = thumbs.indexOf(document.activeElement as Element);
					if (i < 0) return;
					const box = root!.getBoundingClientRect();
					at = { i, share: scale.toShare(vals[i]), len: (vertical ? box.height : box.width) || 1 };
				}
				ev.stopPropagation();
				const { dx, dy } = travel(ev);
				const sign = vertical ? -1 : dir === "rtl" ? -1 : 1;
				const raw = scale.fromShare(at.share + (sign * (vertical ? dy : dx)) / at.len);
				const perPx = useLog ? (raw * Math.log(max / min)) / at.len : (max - min) / at.len;
				const v = useLog && !snaps(ev) && !fine(ev) ? logRound(raw, by) : onStep(raw, dragStep(ev, by, perPx));
				setThumb(at.i, clamp(v, lo(at.i), hi(at.i)));
			};
			const end = (ev: PointerEvent) => {
				if (ev.pointerId !== e.pointerId) return;
				window.removeEventListener("pointermove", move, true);
				window.removeEventListener("pointerup", end, true);
				window.removeEventListener("pointercancel", end, true);
			};
			window.addEventListener("pointermove", move, true);
			window.addEventListener("pointerup", end, true);
			window.addEventListener("pointercancel", end, true);
		}
		root.addEventListener("pointerdown", down);
		return () => root.removeEventListener("pointerdown", down);
	});
</script>

<!-- Parasol UI: the name and value text go on the thumb, the slider element (on the root
	they named nothing, so a screen reader heard only "slider, 20"). -->

<!--
Discriminated Unions + Destructing (required for bindable) do not
get along, so we shut typescript up by casting to `never`.
-->
<SliderPrimitive.Root
	bind:ref
	bind:value={() => inner as never, (v: never) => setInner(v)}
	type={type as never}
	min={useLog ? 0 : min}
	max={useLog ? STEPS : max}
	step={useLog ? 1 : step}
	autoSort={false}
	onValueCommit={() => onValueCommit?.(value as never)}
	{disabled}
	{dir}
	data-slot="slider"
	{orientation}
	class={cn(
		"data-vertical:min-h-40 relative flex w-full cursor-pointer data-disabled:cursor-default touch-none items-center select-none data-disabled:opacity-50 data-vertical:h-full data-vertical:w-auto data-vertical:flex-col",
		className
	)}
	{...restProps}
>
	{#snippet children({ thumbItems })}
		{#if track}
			{@render track()}
		{:else}
			<span
				data-slot="slider-track"
				data-orientation={orientation}
				class={cn(
					"bg-muted rounded-full data-horizontal:h-1 data-horizontal:w-full data-vertical:h-full data-vertical:w-1 relative grow overflow-hidden data-horizontal:w-full data-vertical:h-full",
					trackClass
				)}
			>
				<SliderPrimitive.Range
					data-slot="slider-range"
					class={cn(
						"bg-primary absolute select-none data-horizontal:h-full data-vertical:w-full",
						rangeClass
					)}
				/>
			</span>
		{/if}
		{#each thumbItems as thumb (thumb.index)}
			{@const i = thumb.index}
			<SliderPrimitive.Thumb
				data-slot="slider-thumb"
				index={i}
				aria-label={thumbLabels?.[i] ?? ariaLabel}
				aria-labelledby={thumbLabels?.[i] ? undefined : ariaLabelledby}
				aria-valuetext={ariaValuetext}
				onkeydown={(e: KeyboardEvent) => onkey(e, i)}
				class={cn(
					"border-primary-text ring-primary-text/50 parasol-focus relative size-3 rounded-full border bg-white transition-[color,box-shadow] after:absolute after:-inset-2 hover:ring-3 active:ring-3 block shrink-0 select-none disabled:pointer-events-none disabled:opacity-50",
					thumbClass
				)}
			>
				{#snippet child({ props })}
					<!-- Parasol UI: the range this thumb can reach and its value in the caller's units (Bits UI says the whole range, and shares of it on a log scale). -->
					<span {...props} aria-valuemin={lo(i)} aria-valuemax={hi(i)} aria-valuenow={vals[i]}></span>
				{/snippet}
			</SliderPrimitive.Thumb>
		{/each}
	{/snippet}
</SliderPrimitive.Root>
