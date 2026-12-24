<!--
  An area that opens the ContextMenu: right-click (at the pointer), a long press on touch, or ⇧F10
  / the ContextMenu key while focus is inside it (under the focused element). `value` says what
  it was opened for (a row, a block), so one Root can serve a whole list of Triggers.
  Renders a div; pass `child` to put the handlers on your own element.
-->
<script lang="ts">
	import type { Snippet } from "svelte";
	import type { HTMLAttributes } from "svelte/elements";
	import { cn } from "../../utils.js";
	import {
		LONG_PRESS_MS,
		LONG_PRESS_SLOP,
		getContextMenu,
		isContextMenuKey,
	} from "./context-menu-state.svelte.js";

	type TriggerProps = {
		oncontextmenu: (event: MouseEvent) => void;
		onkeydown: (event: KeyboardEvent) => void;
		onpointerdown: (event: PointerEvent) => void;
		onpointermove: (event: PointerEvent) => void;
		onpointerup: () => void;
		onpointercancel: () => void;
		"data-slot": string;
		"data-state": "open" | "closed";
		style: string;
	};

	let {
		ref = $bindable(null),
		value,
		disabled = false,
		child,
		children,
		class: className,
		...restProps
	}: Omit<HTMLAttributes<HTMLDivElement>, "children"> & {
		/** The trigger's element. Bindable. */
		ref?: HTMLElement | null;
		/** What the menu is opened for: the Root's `value` while it's open. */
		value?: unknown;
		/** Stops right-click, long press and the keys from opening the menu here. */
		disabled?: boolean;
		/** Your own element in place of the div: spread `props` on it for the handlers. */
		child?: Snippet<[{ props: TriggerProps }]>;
		/** The area's contents, inside the div. */
		children?: Snippet;
	} = $props();

	const menu = getContextMenu();
	let press: { id: number; x: number; y: number; timer: ReturnType<typeof setTimeout> } | null = null;
	/** A long press just opened the menu: the browser's own contextmenu after it is swallowed. */
	let pressedAt = 0;

	const active = () => (document.activeElement instanceof HTMLElement ? document.activeElement : null);
	/** Focus goes back to what had it, or to the area itself when it can take focus. */
	const returnTo = (el: HTMLElement) => {
		const a = active();
		if (a && a !== document.body) return a;
		return el.tabIndex >= 0 ? el : null;
	};

	function stopPress() {
		if (press) clearTimeout(press.timer);
		press = null;
	}

	const handlers: TriggerProps = {
		oncontextmenu(event) {
			if (disabled || event.defaultPrevented) return;
			event.preventDefault();
			stopPress();
			if (Date.now() - pressedAt < 1000) return;
			const el = event.currentTarget as HTMLElement;
			// The ContextMenu key fires contextmenu at (0, 0) (or the caret): hang it under the focus instead.
			if (event.button !== 2 && event.clientX === 0 && event.clientY === 0) {
				const focused = active();
				const at = focused && el.contains(focused) ? focused : el;
				menu.show({ at, value, keyboard: true, returnTo: returnTo(el) });
				return;
			}
			menu.show({ at: { x: event.clientX, y: event.clientY }, value, returnTo: returnTo(el) });
		},
		onkeydown(event) {
			if (disabled || event.defaultPrevented || !isContextMenuKey(event)) return;
			// The ContextMenu key also fires contextmenu; ⇧F10 does in some browsers. Take the key.
			event.preventDefault();
			const el = event.currentTarget as HTMLElement;
			const focused = active();
			const at = focused && el.contains(focused) ? focused : el;
			menu.show({ at, value, keyboard: true, returnTo: returnTo(el) });
			pressedAt = Date.now();
		},
		onpointerdown(event) {
			if (disabled || event.pointerType !== "touch") return;
			stopPress();
			const { clientX: x, clientY: y, pointerId: id } = event;
			const el = event.currentTarget as HTMLElement;
			press = {
				id,
				x,
				y,
				timer: setTimeout(() => {
					press = null;
					pressedAt = Date.now();
					menu.show({ at: { x, y }, value, returnTo: returnTo(el) });
				}, LONG_PRESS_MS),
			};
		},
		onpointermove(event) {
			if (!press || event.pointerId !== press.id) return;
			if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > LONG_PRESS_SLOP) stopPress();
		},
		onpointerup: stopPress,
		onpointercancel: stopPress,
		"data-slot": "context-menu-trigger",
		// An open menu turns the page's pointer events off; a right-click on another Trigger still
		// lands, and opens the menu there (as Bits UI's own context menu trigger does).
		style: "pointer-events: auto",
		get "data-state"() {
			return menu.open && menu.value === value ? ("open" as const) : ("closed" as const);
		},
	};

	$effect(() => stopPress);
</script>

{#if child}
	{@render child({ props: handlers })}
{:else}
	<div bind:this={ref} class={cn(className)} {...handlers} {...restProps}>
		{@render children?.()}
	</div>
{/if}
