<script lang="ts">
	import { Select as SelectPrimitive } from "bits-ui";
	import { popupBoundary } from "../../portal.js";
	import { cn, type WithoutChild } from "../../utils.js";
	import { kitRoom } from "../../kitRoom.js";
	import { paperMenu } from "../../paper-menus";
	import { blockBehindMenu, onlyOwnClicks } from "../../openMenu.js";
	import { pointerIntent } from "../../pointer-intent";
	import type { WithoutChildrenOrChild } from "../../utils.js";
	import { type MenuWidthProps, menuMaxWidthClass, menuMotionClass, menuSurfaceClass, menuWideMaxWidthClass } from "../menu/menu.variants.js";
	import { listFade, revealRow } from "../../list-fade";
	import SelectPortal from "./select-portal.svelte";
	import { selectIds } from "./ids.svelte.js";
	import type { ComponentProps } from "svelte";
	import type { Attachment } from "svelte/attachments";
	import { keepScrollGutter } from "../../scroll-gutter";
	import { phoneSheet } from "../../phone-sheet";

	let {
		ref = $bindable(null),
		class: className,
		sideOffset = 4,
		align = "start",
		side = "bottom",
		portalProps,
		children,
		preventScroll = true,
		customAnchor,
		wide = false,
		...restProps
	}: WithoutChild<SelectPrimitive.ContentProps> & {
		/** Props for the portal the menu renders into (`to`, `disabled`). */
		portalProps?: WithoutChildrenOrChild<ComponentProps<typeof SelectPortal>>;
	} & MenuWidthProps = $props();
	keepScrollGutter();
	// Inside a DesktopShell, flip and shift against the shell, not only the window.
	const shellBoundary = popupBoundary();

	// Parasol UI: the list is named by its trigger (ids.svelte.ts).
	const ids = selectIds();

	// bits-ui scrolls the keyboard-highlighted row to the nearest edge, which leaves it under the
	// fade. Once it has, revealRow keeps the row clear of the fade with its neighbour peeking
	// (design rule 20). A row under the pointer is left alone (revealRow skips :hover rows).
	const revealHighlighted: Attachment<HTMLElement> = (viewport) => {
		const reveal = () => revealRow(viewport, viewport.querySelector("[data-highlighted]"));
		const observer = new MutationObserver(reveal);
		observer.observe(viewport, { attributes: true, attributeFilter: ["data-highlighted"], subtree: true });
		// bits-ui also scrolls the highlighted (selected) row into view once the menu is placed.
		let frame = requestAnimationFrame(() => (frame = requestAnimationFrame(reveal)));
		return () => {
			cancelAnimationFrame(frame);
			observer.disconnect();
		};
	};
</script>

<!-- Parasol UI: the shared menu look (menu.variants.ts, [data-parasol-menu] tokens). The list pads all
	four sides, so every item, grouped or not (a footer action too), is an inset pill. The
	trigger-width minimum is on the list (border box), not the viewport inside the padding,
	which would push rows past the right padding. No scroll-up/down arrow buttons: a list that
	overflows fades its clipped ends instead (listFade, design rule 20), like every other menu. -->
<SelectPortal {...portalProps}>
	<SelectPrimitive.Content
		bind:ref
		{sideOffset}
		{align}
		{side}
		{preventScroll}
		{customAnchor}
		data-slot="select-content"
		collisionBoundary={shellBoundary()}
		data-parasol-menu=""
		id={ids?.content}
		aria-labelledby={ids?.trigger}
		class={cn(
			menuMotionClass,
			"min-w-[max(9rem,calc(var(--bits-select-anchor-width)/var(--parasol-ui-scale,1)))] relative z-[var(--parasol-z-menu,70)] max-h-[min(var(--parasol-menu-max-height),calc(var(--bits-select-content-available-height)/var(--parasol-ui-scale,1)))] origin-(--bits-select-content-transform-origin) overflow-x-hidden overflow-y-auto",
			wide ? menuWideMaxWidthClass : menuMaxWidthClass,
			menuSurfaceClass,
			className
		)}
		{@attach blockBehindMenu}
		{@attach onlyOwnClicks}
		{@attach pointerIntent()}
		{@attach kitRoom(() => ({ side, align, sideOffset, anchor: customAnchor }))}
		{@attach paperMenu(() => customAnchor)}
		{@attach phoneSheet({ close: () => ref?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })) })}
		{...restProps}
	>
		<SelectPrimitive.Viewport
			class={cn(
				"h-(--bits-select-anchor-height) w-full scroll-my-1 overscroll-contain"
			)}
			{@attach listFade()}
			{@attach revealHighlighted}
		>
			{@render children?.()}
		</SelectPrimitive.Viewport>
	</SelectPrimitive.Content>
</SelectPortal>
