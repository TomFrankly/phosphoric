<script lang="ts">
	import { cn } from "../../utils.js";
	import { appHref } from "../value/fit";
	import ParasolIcon from "../../icon.svelte";
	import { shellTooltip } from "../../desktop/shellTooltip.svelte";
	import { useDelayedBusy } from "../../delayed-busy.svelte";
	import { holdToConfirm as hold } from "../../hold-confirm";
	import { buttonVariants, type ButtonProps } from "./button.variants.js";
	let {
		class: className,
		variant = "default",
		size = "default",
		ref = $bindable(null),
		href = undefined,
		type = "button",
		disabled,
		children,
		look = "kit",
		status,
		pendingLabel,
		doneLabel,
		errorLabel = "Retry",
		disabledReason,
		holdToConfirm,
		onclick,
		...restProps
	}: ButtonProps = $props();

	// Parasol UI: `look="parasol"` is a bare button: the caller passes its whole look as `class`
	// (parasolButtonVariants, or its own utilities), unmerged, so the kit's classes stay out.
	const classes = $derived(
		look === "parasol" ? className : cn(buttonVariants({ variant, size }), className)
	);
	// Parasol UI: data-variant and data-size let design-system layers (tact.css) find a kind of button.

	// Parasol UI: `status` (the `button-states` flourish). The spinner keeps the spinner timing rules
	// (useDelayedBusy): nothing for a quick wait, at least 500ms once shown. A pending button
	// is aria-disabled and aria-busy from the first moment, drawn or not.
	const pending = $derived(status === "pending");
	const busy = useDelayedBusy(() => pending);
	const shown = $derived(busy.current ? "pending" : status === "pending" ? "idle" : (status ?? "idle"));
	const iconOnly = $derived(typeof size === "string" && size.startsWith("icon"));

	// Parasol UI: `disabledReason`: the button stays focusable and hoverable, so its tooltip can
	// say why. aria-disabled instead of `disabled`, and its clicks don't run.
	const blocked = $derived(!!disabledReason || pending);
	/** An icon button's tooltip names it, so the reason goes under its name. */
	const reasonTip = $derived.by(() => {
		if (!disabledReason) return undefined;
		const name = restProps["aria-label"];
		return { text: typeof name === "string" && name ? `${name}\n${disabledReason}` : disabledReason, over: true };
	});
	const holdMs = $derived(typeof holdToConfirm === "number" ? holdToConfirm : undefined);

	/** The reason as the button's accessible description (aria-description: ARIA 1.3, which
	 *  Svelte's element types don't list yet). */
	const describe = (text: string | undefined) => (node: Element) => {
		if (!text) return;
		node.setAttribute("aria-description", text);
		return () => node.removeAttribute("aria-description");
	};

	type Click = (event: MouseEvent) => void;
	function click(event: MouseEvent) {
		if (blocked) {
			event.preventDefault();
			return;
		}
		(onclick as Click | null | undefined)?.(event);
	}
	function follow(event: MouseEvent) {
		if (disabledReason) {
			event.preventDefault();
			return;
		}
		(onclick as Click | null | undefined)?.(event);
	}
</script>

{#if href}
	<a
		bind:this={ref}
		data-slot="button"
		data-variant={look === "parasol" ? undefined : variant}
		data-size={look === "parasol" ? undefined : size}
		data-disabled-reason={disabledReason ? "" : undefined}
		class={cn(classes, disabledReason && "opacity-50 cursor-default")}
		href={disabled || disabledReason ? undefined : (appHref(href) ?? undefined)}
		aria-disabled={disabled || !!disabledReason || undefined}
		role={disabled || disabledReason ? "link" : undefined}
		tabindex={disabled ? -1 : undefined}
		onclick={follow}
		{...restProps}
		{@attach describe(disabledReason)}
		{@attach shellTooltip(reasonTip)}
	>
		{@render children?.()}
	</a>
{:else}
	<button
		bind:this={ref}
		data-slot="button"
		data-variant={look === "parasol" ? undefined : variant}
		data-size={look === "parasol" ? undefined : size}
		data-status={status}
		data-status-shown={status !== undefined ? shown : undefined}
		data-disabled-reason={disabledReason ? "" : undefined}
		class={cn(classes, disabledReason && "opacity-50 cursor-default")}
		{type}
		disabled={disabledReason ? undefined : disabled}
		aria-disabled={blocked || undefined}
		aria-busy={pending || undefined}
		onclick={click}
		{...restProps}
		{@attach describe(disabledReason)}
		{@attach holdToConfirm && !blocked && !disabled ? hold({ ms: holdMs }) : undefined}
		{@attach shellTooltip(reasonTip)}
	>
		{#if status !== undefined}
			<!-- Parasol UI: every state's label in one grid cell, so the button is as wide as the widest and
				never changes width. Only the shown one is visible, so only it names the button. -->
			<span class="parasol-button-states">
				<span class="parasol-button-state" data-state="idle" data-on={shown === "idle" || undefined} aria-hidden={shown !== "idle" || undefined}>{@render children?.()}</span>
				<span class="parasol-button-state" data-state="pending" data-on={shown === "pending" || undefined} aria-hidden={shown !== "pending" || undefined}>
					<ParasolIcon name="lucide:loader-circle" class="animate-spin" />{#if pendingLabel && !iconOnly}<span>{pendingLabel}</span>{/if}
				</span>
				<span class="parasol-button-state" data-state="done" data-on={shown === "done" || undefined} aria-hidden={shown !== "done" || undefined}>
					<svg class="parasol-button-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<path d="M20 6 9 17l-5-5" pathLength="1" />
					</svg>{#if doneLabel && !iconOnly}<span>{doneLabel}</span>{/if}
				</span>
				<span class="parasol-button-state" data-state="error" data-on={shown === "error" || undefined} aria-hidden={shown !== "error" || undefined}>
					<ParasolIcon name="lucide:rotate-cw" />{#if errorLabel && !iconOnly}<span>{errorLabel}</span>{/if}
				</span>
			</span>
		{:else}
			{@render children?.()}
		{/if}
	</button>
{/if}

<style>
	/* Button states (the `button-states` flourish). The shown label fades and rises in; the others
	   are hidden (visibility), so they take their room but aren't read. */
	.parasol-button-states {
		display: inline-grid;
		gap: inherit;
		align-items: center;
		justify-items: center;
	}
	.parasol-button-state {
		grid-area: 1 / 1;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: inherit;
		opacity: 0;
		visibility: hidden;
		translate: 0 4px;
		transition:
			opacity var(--parasol-duration-fast) var(--parasol-ease-exit),
			translate var(--parasol-duration-fast) var(--parasol-ease-exit),
			visibility 0s linear var(--parasol-duration-fast);
	}
	.parasol-button-state[data-on] {
		opacity: 1;
		visibility: visible;
		translate: none;
		transition:
			opacity var(--parasol-duration-base) var(--parasol-ease-enter) var(--parasol-duration-instant),
			translate var(--parasol-duration-slow) var(--parasol-ease-enter) var(--parasol-duration-instant),
			visibility 0s;
	}
	/* Done draws its check. */
	.parasol-button-check path {
		stroke-dasharray: 1;
		stroke-dashoffset: 1;
	}
	[data-on] > .parasol-button-check path {
		stroke-dashoffset: 0;
		transition: stroke-dashoffset var(--parasol-duration-page) var(--parasol-ease-enter) var(--parasol-duration-fast);
	}
	/* Error shakes once, three small swings. A motion token times it, so reduced motion stops it. */
	[data-status-shown="error"] {
		animation: parasol-button-shake var(--parasol-duration-slow) cubic-bezier(0.36, 0.07, 0.19, 0.97);
	}
	@keyframes parasol-button-shake {
		20% {
			translate: -4px 0;
		}
		40% {
			translate: 4px 0;
		}
		60% {
			translate: -3px 0;
		}
		80% {
			translate: 2px 0;
		}
	}
	/* Reduced motion: no rise and no draw; the labels crossfade over --parasol-duration-fade, which
	   tokens.css keeps while it zeroes the others. */
	@media (prefers-reduced-motion: reduce) {
		.parasol-button-state,
		.parasol-button-state[data-on] {
			translate: none;
			transition:
				opacity var(--parasol-duration-fade) linear,
				visibility 0s;
		}
		.parasol-button-check path {
			stroke-dashoffset: 0;
		}
	}
</style>
