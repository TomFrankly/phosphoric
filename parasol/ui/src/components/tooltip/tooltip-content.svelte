<script lang="ts">
	import { Tooltip as TooltipPrimitive } from "bits-ui";
	import { popupBoundary } from "../../portal.js";
	import { cn } from "../../utils.js";
	import { kitRoom } from "../../kitRoom.js";
	import type { WithoutChildrenOrChild } from "../../utils.js";
	import TooltipPortal from "./tooltip-portal.svelte";
	import type { ComponentProps } from "svelte";
	import {
		TOOLTIP_COLLISION_PADDING,
		TOOLTIP_SIDE_OFFSET,
		tooltipArrowClass,
		tooltipArrowSideClass,
		tooltipArrowStyle,
		tooltipMotionClass,
		tooltipSurfaceClass,
	} from "./tooltip.variants.js";

	// Parasol UI: the look is the shared tooltip.variants.ts classes on the [data-parasol-tooltip] tokens
	// (kit.css), so the app's tooltip, this content and the Design gallery match and
	// follow the knobs. `arrow={false}` drops the arrow (a tooltip placed at a point, not on a
	// trigger). `customAnchor` also feeds the iframe room (kitRoom).
	let {
		ref = $bindable(null),
		class: className,
		sideOffset = TOOLTIP_SIDE_OFFSET,
		collisionPadding = TOOLTIP_COLLISION_PADDING,
		align = "center",
		side = "top",
		customAnchor,
		arrow = true,
		children,
		arrowClasses,
		portalProps,
		...restProps
	}: TooltipPrimitive.ContentProps & {
		/** Draws an arrow pointing at the trigger; false for a tooltip placed at a point. Default: true. */
		arrow?: boolean;
		/** Classes added to the arrow. */
		arrowClasses?: string;
		/** Props for the portal the tooltip renders into (`to`, `disabled`). */
		portalProps?: WithoutChildrenOrChild<ComponentProps<typeof TooltipPortal>>;
	} = $props();
	// Inside a DesktopShell, flip and shift against the shell, not only the window.
	const shellBoundary = popupBoundary();
</script>

<TooltipPortal {...portalProps}>
	<TooltipPrimitive.Content
		bind:ref
		data-slot="tooltip-content"
		collisionBoundary={shellBoundary()}
		data-parasol-tooltip=""
		{sideOffset}
		{collisionPadding}
		{align}
		{side}
		{customAnchor}
		class={cn(tooltipMotionClass, tooltipSurfaceClass, "z-[var(--parasol-z-tooltip,75)]", className)}
		{@attach kitRoom(() => ({
			side,
			align,
			sideOffset,
			// A tooltip shifts along its side (the arrow stays on the trigger): room only for height.
			shift: true,
			anchor: (customAnchor as HTMLElement | { getBoundingClientRect(): DOMRect } | string | null | undefined) ?? undefined,
		}))}
		{...restProps}
	>
		{@render children?.()}
		{#if arrow}
			<TooltipPrimitive.Arrow>
				{#snippet child({ props })}
					<div
						data-parasol-tooltip-arrow=""
						class={cn(tooltipArrowClass, tooltipArrowSideClass, arrowClasses)}
						{...props}
						style={tooltipArrowStyle(props.style)}
					></div>
				{/snippet}
			</TooltipPrimitive.Arrow>
		{/if}
	</TooltipPrimitive.Content>
</TooltipPortal>
