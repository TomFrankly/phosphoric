<script lang="ts">
	/**
	 * Parasol UI: one copy button for the kit. An icon button that copies `text`,
	 * confirms with the app's "Copied" tooltip (confirmTooltip) and tells the caller (`oncopy`).
	 *
	 * With the `copy-morph` flourish on (packages/ui/flourishes/copy-morph.json, off by
	 * default) the button itself answers: the copy icon shrinks away, a check draws itself in its
	 * place (a red x if the copy failed), a polite live region says so, and after 1.5s it turns
	 * back; a second click restarts the timer. The button keeps its size throughout. Motion reads
	 * tokens; under reduced motion the icons crossfade over --parasol-duration-fade, with no draw or
	 * scale.
	 *
	 * An icon button, so its label is also its tooltip (design rule 16).
	 */
	import { Button, type ButtonProps } from "../button/index.js";
	import ParasolIcon from "../../icon.svelte";
	import { cn } from "../../utils.js";
	import { kitHost } from "../../host";
	import { flourishOn } from "../../flourish/flag.svelte";
	import { shellTooltip } from "../../desktop/shellTooltip.svelte";

	type Props = Omit<ButtonProps, "onclick" | "children" | "href" | "look"> & {
		/** What to copy, or a function that returns it when clicked. */
		text: string | (() => string | Promise<string>);
		/** The button's accessible name. */
		label?: string;
		/** The confirmation ("Copied", or "Link copied"). */
		copiedLabel?: string;
		/** What the tooltip says when the copy fails. Default: "Couldn't copy". */
		failedLabel?: string;
		/** Called after each copy, with whether it worked. */
		oncopy?: (ok: boolean) => void;
	};

	let {
		text,
		label = "Copy",
		copiedLabel = "Copied",
		failedLabel = "Couldn't copy",
		variant = "ghost",
		size = "icon-sm",
		ref = $bindable(null),
		class: className,
		oncopy,
		...restProps
	}: Props = $props();

	/** How long the check stays before the button turns back (the polish gallery's 1.5s). */
	const HOLD_MS = 1500;

	let phase = $state<"idle" | "copied" | "failed">("idle");
	let said = $state("");
	let timer: ReturnType<typeof setTimeout> | undefined;

	$effect(() => () => clearTimeout(timer));

	async function write(): Promise<boolean> {
		try {
			const value = typeof text === "function" ? await text() : text;
			await navigator.clipboard.writeText(value);
			return true;
		} catch {
			return false;
		}
	}

	async function copy(event: MouseEvent) {
		const button = event.currentTarget as HTMLElement;
		const ok = await write();
		if (ok) kitHost().confirmTooltip?.(button, copiedLabel);
		if (flourishOn('copy-morph')) {
			phase = ok ? "copied" : "failed";
			said = ok ? copiedLabel : failedLabel;
			clearTimeout(timer);
			timer = setTimeout(() => {
				phase = "idle";
				said = "";
			}, HOLD_MS);
		}
		oncopy?.(ok);
	}
</script>

{#if flourishOn('copy-morph')}
	<Button
		bind:ref
		{variant}
		{size}
		aria-label={label}
		data-copy-button=""
		data-copy-morph={phase}
		class={cn(phase === "copied" && "text-foreground", className)}
		onclick={copy}
		{@attach shellTooltip(label)}
		{...restProps}>
		<span class="copy-morph">
			<ParasolIcon name="lucide:copy" data-copy-icon="copy" />
			<svg data-copy-icon="check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<path d="M20 6 9 17l-5-5" pathLength="1" />
			</svg>
			<svg data-copy-icon="failed" class="text-destructive" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<path d="M18 6 6 18" pathLength="1" />
				<path d="m6 6 12 12" pathLength="1" />
			</svg>
		</span>
	</Button>
	<span class="sr-only" aria-live="polite" data-copy-said="">{said}</span>
{:else}
	<Button
		bind:ref
		{variant}
		{size}
		aria-label={label}
		data-copy-button=""
		class={className}
		onclick={copy}
		{@attach shellTooltip(label)}
		{...restProps}>
		<ParasolIcon name="lucide:copy" />
	</Button>
{/if}

<style>
	/* Copy → check (`copy-morph` flourish): the icons share one grid cell, so nothing reflows. */
	.copy-morph {
		display: grid;
		place-items: center;
	}
	.copy-morph > :global(*) {
		grid-area: 1 / 1;
	}
	.copy-morph > :global([data-copy-icon="copy"]) {
		transition:
			opacity var(--parasol-duration-slow) var(--parasol-ease-enter) var(--parasol-duration-fast),
			scale var(--parasol-spring-snappy-duration) var(--parasol-spring-snappy) var(--parasol-duration-fast);
	}
	.copy-morph > :global([data-copy-icon="check"]),
	.copy-morph > :global([data-copy-icon="failed"]) {
		opacity: 0;
		transition: opacity var(--parasol-duration-base) var(--parasol-ease-exit);
	}
	.copy-morph :global([data-copy-icon] path) {
		stroke-dasharray: 1;
		stroke-dashoffset: 1;
		transition: stroke-dashoffset var(--parasol-duration-instant);
	}
	/* Copied (or failed): the copy icon shrinks away, the mark draws itself. */
	:global([data-copy-morph="copied"]) > .copy-morph > :global([data-copy-icon="copy"]),
	:global([data-copy-morph="failed"]) > .copy-morph > :global([data-copy-icon="copy"]) {
		opacity: 0;
		scale: 0.55;
		transition:
			opacity var(--parasol-duration-fast) var(--parasol-ease-exit),
			scale var(--parasol-duration-fast) var(--parasol-ease-exit);
	}
	:global([data-copy-morph="copied"]) > .copy-morph > :global([data-copy-icon="check"]),
	:global([data-copy-morph="failed"]) > .copy-morph > :global([data-copy-icon="failed"]) {
		opacity: 1;
		transition: opacity var(--parasol-duration-instant);
	}
	:global([data-copy-morph="copied"]) > .copy-morph > :global([data-copy-icon="check"] path),
	:global([data-copy-morph="failed"]) > .copy-morph > :global([data-copy-icon="failed"] path) {
		stroke-dashoffset: 0;
		transition: stroke-dashoffset var(--parasol-duration-page) var(--parasol-ease-enter) var(--parasol-duration-fast);
	}
	/* Reduced motion: no draw and no scale; the icons crossfade. tokens.css zeroes the durations
	   above, so the fade reads --parasol-duration-fade, which it keeps. */
	@media (prefers-reduced-motion: reduce) {
		.copy-morph :global([data-copy-icon] path) {
			stroke-dashoffset: 0 !important;
		}
		.copy-morph > :global([data-copy-icon]) {
			scale: none !important;
			transition: opacity var(--parasol-duration-fade) linear !important;
		}
	}
</style>
