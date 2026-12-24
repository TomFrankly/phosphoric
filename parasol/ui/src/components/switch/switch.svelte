<script lang="ts">
	import { Switch as SwitchPrimitive } from "bits-ui";
	import { cn, type WithoutChildrenOrChild } from "../../utils.js";
	import { squishThumb } from "../../motion/squish.js";
	import { switchThumbClass, switchTrackClass } from "./switch.variants.js";

	let {
		ref = $bindable(null),
		class: className,
		checked = $bindable(false),
		thumbClass,
		...restProps
	}: WithoutChildrenOrChild<SwitchPrimitive.RootProps> & {
		// Parasol UI: one switch (design rule 64): a 32×18 track with a 14px thumb 2px in
		// from each end, in spacing units so Density moves it. There is no size prop.
		/** Classes for the thumb, merged last (wrappers recolor it). */
		thumbClass?: string;
	} = $props();

	// Parasol UI: a theme's jelly (--parasol-tact-squish) when the switch flips; never on first paint.
	let thumb = $state<HTMLElement | null>(null);
	let was: boolean | undefined;
	$effect(() => {
		const now = checked;
		if (was !== undefined && now !== was) squishThumb(thumb);
		was = now;
	});
</script>

<!-- Parasol UI: the off track is --control-border (3:1 on every surface, WCAG 1.4.11), not upstream's
     faint --input; the white (light) or foreground (dark) thumb keeps 3:1 on it. -->
<SwitchPrimitive.Root
	bind:ref
	bind:checked
	data-slot="switch"
	class={cn(
		switchTrackClass,
		"parasol-focus aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:aria-invalid:border-destructive/50 aria-invalid:ring-3 peer group/switch after:absolute after:-inset-x-3 after:-inset-y-2 data-disabled:cursor-not-allowed data-disabled:opacity-50",
		className
	)}
	{...restProps}
>
	<SwitchPrimitive.Thumb
		bind:ref={thumb}
		data-slot="switch-thumb"
		class={cn(
			switchThumbClass,
			thumbClass
		)}
	/>
</SwitchPrimitive.Root>
