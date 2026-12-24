<script lang="ts">
	/**
	 * Parasol UI: a teleprompter. A full-window, read-only view of a page's text that
	 * scrolls by itself, for reading a script aloud on camera: white (or a chosen colour) text on
	 * black whatever the app's theme, a centred column, and a reading line (a third of the way
	 * down unless `readingLine` moves it; not drawn). The first line starts on
	 * that line and the last one can reach it.
	 *
	 * Manual mode (`mode: 'manual'`) cuts the text into chunks (`split`: rows, blocks,
	 * sentences, or smart chunks that fill the screen below the reading line) and steps one at a
	 * time, gliding each to the reading line; the others fade (`dim`). `spacing` is the room
	 * between chunks (and blocks in Auto).
	 *
	 * `content` is the editor's rendered page (an element, e.g. `.pm-doc`, which is cloned) or an
	 * HTML string; the copy is read-only (no contenteditable, drag handles or buttons). `settings`
	 * is bindable and starts from TELEPROMPTER_DEFAULTS.
	 *
	 * Keys: Space plays and pauses; ↑/↓ go faster/slower while playing and move to the line before
	 * or after while paused, each line landing on the reading line (in Manual, ↑/↓, ←/→ and Page Up/Down step back and on a chunk); + and − change the
	 * text size; M mirrors; Home goes back to the start; Esc stops and closes. The toolbar's Settings
	 * (or S) slides up a drawer with every setting (TeleprompterDrawer), changed as it plays; while
	 * focus is in it the keys are its controls', and Esc closes it first.
	 * The wheel or a touch drag scrolls by hand and pauses. The toolbar fades after 2s without the
	 * pointer moving. Focus stays inside while open and goes back where it was on close.
	 *
	 * The scroll runs on requestAnimationFrame with the time between frames, as a translateY on the
	 * column (not scrollTop). The loop reads no layout: the column's and window's heights are
	 * measured by a ResizeObserver and cached. A new layout (text size, width, window, a picture
	 * loading) keeps what was on the reading line there (an Anchor: a block and how far through
	 * it), not the scroll position in px, so the text being read stays lined up however far down.
	 */
	import { tick, untrack } from "svelte";
	import type { Attachment } from "svelte/attachments";
	import { Button } from "../button/index.js";
	import ParasolIcon from "../../icon.svelte";
	import { shellTooltip } from "../../desktop/shellTooltip.svelte";
	import { rememberFocus } from "../../restore-focus";
	import { motion } from "@parasolui/tokens/native";
	import { bezier, travelDuration } from "../../motion/travel";
	import TeleprompterDrawer from "./teleprompter-drawer.svelte";
		import {
		LINE_HEIGHT,
		anchorAt,
		chunkAt,
		nextLine,
		offsetOf,
		chunks,
		smartRoom,
		teleprompterColor,
		teleprompterSettings,
		SIZE_RANGE,
		SPEED_RANGE,
		ScrollEngine,
		TELEPROMPTER_DEFAULTS,
		readOnlyCopy,
		stepSize,
		stepSpeed,
		type TeleprompterSettings,
	} from "./teleprompter";

	type Props = {
		/** Shows the teleprompter over the whole window. Bindable; Esc sets it to false. */
		open?: boolean;
		/** The page to read: an element to clone, or HTML. */
		content: HTMLElement | string;
		/** Shown in the toolbar. */
		title?: string;
		/** Speed, text size, width, mode and the rest. Bindable; starts from TELEPROMPTER_DEFAULTS. */
		settings?: TeleprompterSettings;
		/** Called when it closes (Esc or the close button). */
		onclose?: () => void;
	};

	let {
		open = $bindable(false),
		content,
		title,
		settings = $bindable({ ...TELEPROMPTER_DEFAULTS }),
		onclose,
	}: Props = $props();

	/** How long the toolbar stays after the pointer stops. */
	const IDLE_MS = 2000;

	const engine = new ScrollEngine();
	let offset = $state(0);
	let playing = $state(false);
	let idle = $state(false);
	let root = $state<HTMLElement | null>(null);
	let column = $state<HTMLElement | null>(null);

	const lineHeight = $derived(settings.fontSize * LINE_HEIGHT);
	/** Every field, with defaults for one an older saved set lacks. */
	const cfg = $derived(teleprompterSettings(settings));
	const manual = $derived(cfg.mode === "manual");
	/** Its own value, so a change to another setting doesn't cut the text again. */
	const split = $derived(cfg.split);
	const guideAt = $derived(cfg.readingLine / 100);
	const textColor = $derived(teleprompterColor(cfg.color).color || null);

	// ---- chunks (Manual mode) -------------------------------------------------------------
	/** How many chunks there are, and the one on the reading line. */
	let count = $state(0);
	let at = $state(0);
	/**
	 * Each block's top (a chunk in Manual, one of the page's blocks in Auto), from the first one's:
	 * the scroll position that puts it on the reading line. Measured with the rest (the loop reads
	 * no layout); `end` is the last one's bottom.
	 */
	let tops: number[] = [];
	let end = 0;
	/** The column's blocks were just replaced (another mode or split): the old tops say nothing about them. */
	let recut = false;
	/** The window's height, for Smart chunks. */
	let viewH = $state(0);

	// ---- the loop -------------------------------------------------------------------------
	let frame = 0;
	let last: number | null = null;

	function loop(now: number) {
		const going = engine.advance(settings.speed, last === null ? 0 : now - last);
		last = now;
		offset = engine.offset;
		if (manual) at = chunkAt(tops, offset);
		if (!going) {
			playing = false;
			frame = 0;
			return;
		}
		frame = requestAnimationFrame(loop);
	}

	$effect(() => {
		if (!playing || !open) return;
		last = null;
		frame = requestAnimationFrame(loop);
		return () => {
			cancelAnimationFrame(frame);
			frame = 0;
		};
	});

	function play() {
		stopGlide();
		// At the end, Play starts again from the top.
		if (engine.atEnd) jump(0);
		playing = true;
	}
	const pause = () => (playing = false);
	const toggle = () => (playing ? pause() : play());

	function scrollBy(px: number) {
		engine.scrollBy(px);
		offset = engine.offset;
		if (manual) at = chunkAt(tops, offset);
	}
	function jump(to: number) {
		engine.offset = 0;
		scrollBy(to);
	}

	/** Where chunk `i` sits on the reading line. */
	const chunkOffset = (i: number) => tops[i] ?? 0;
	let glideFrame = 0;
	function stopGlide() {
		cancelAnimationFrame(glideFrame);
		glideFrame = 0;
	}
	const ease = bezier(motion.easing.standard);
	/** Chunk `i` to the reading line: a short glide, or a jump under reduced motion. */
	function step(i: number) {
		if (!count) return;
		pause();
		at = Math.min(count - 1, Math.max(0, i));
		const to = chunkOffset(at);
		stopGlide();
		const from = engine.offset;
		const ms = travelDuration(Math.abs(to - from));
		if (!ms || from === to) {
			engine.offset = 0;
			engine.scrollBy(to);
			offset = engine.offset;
			return;
		}
		let start: number | null = null;
		const glide = (now: number) => {
			start ??= now;
			const k = Math.min(1, (now - start) / ms);
			engine.offset = 0;
			engine.scrollBy(from + (to - from) * ease(k));
			offset = engine.offset;
			if (k < 1) glideFrame = requestAnimationFrame(glide);
			else glideFrame = 0;
		};
		glideFrame = requestAnimationFrame(glide);
	}
	function top() {
		if (manual) step(0);
		else jump(0);
	}

	/** Auto, paused: the next line of text (or the one before) to the reading line. */
	function stepLine(dir: 1 | -1) {
		if (!column) return;
		const first = column.firstElementChild;
		if (!first) return;
		// Read on a key press only (the loop reads no layout). Rects include the column's
		// translate, so each is taken from the first block's, which moves with it.
		const origin = first.getBoundingClientRect().top;
		const lines: number[] = [];
		const walker = column.ownerDocument.createTreeWalker(column, NodeFilter.SHOW_TEXT);
		const range = column.ownerDocument.createRange();
		for (let n = walker.nextNode(); n; n = walker.nextNode()) {
			if (!n.textContent?.trim()) continue;
			range.selectNodeContents(n);
			// No getClientRects without a layout engine (jsdom): a line's height then, below.
			for (const r of range.getClientRects?.() ?? []) if (r.height > 0) lines.push(r.top - origin);
		}
		// name-ok: CSS selectors (the <picture> tag), not UI text
		for (const el of column.querySelectorAll("img, video, canvas, svg, picture, hr")) {
			const r = el.getBoundingClientRect();
			if (r.height > 0) lines.push(r.top - origin);
		}
		const to = nextLine(lines, engine.offset, dir);
		if (to === null) scrollBy(dir * lineHeight);
		else jump(to);
	}

	// ---- measuring ------------------------------------------------------------------------
	function measure() {
		if (!root || !column) return;
		const blocks = [...column.children] as HTMLElement[];
		const first = blocks[0]?.offsetTop ?? 0;
		const last = blocks.at(-1);
		const nextTops = blocks.map((el) => el.offsetTop - first);
		const nextEnd = last ? last.offsetTop + last.offsetHeight - first : 0;
		// What was on the reading line, in the layout it was measured in.
		const keep = !recut && tops.length ? anchorAt(tops, end, engine.offset) : null;
		const share = recut && end > 0 ? engine.offset / end : null;
		recut = false;
		tops = nextTops;
		end = nextEnd;
		engine.measure(column.offsetHeight, root.clientHeight);
		if (manual && glideFrame) {
			// A glide on its way to chunk `at`'s old top: straight to its new one.
			stopGlide();
			jump(chunkOffset(at));
		} else if (keep) jump(offsetOf(keep, tops, end));
		else if (share !== null) {
			jump(share * end);
			// Manual: the chunk there, on the reading line.
			if (manual) jump(chunkOffset(chunkAt(tops, engine.offset)));
		}
		offset = engine.offset;
		if (manual) at = chunkAt(tops, offset);
		if (Math.abs(root.clientHeight - viewH) > 1) viewH = root.clientHeight;
	}

	$effect(() => {
		if (!root || !column) return;
		measure();
		const observer = new ResizeObserver(() => measure());
		observer.observe(root);
		observer.observe(column);
		return () => observer.disconnect();
	});
	// A new size or width changes the column's height; the observer catches it in a browser,
	// and this covers the first frame (and jsdom, which has no layout).
	$effect(() => {
		void settings.fontSize;
		void settings.width;
		void cfg.spacing;
		void cfg.readingLine;
		tick().then(measure);
	});

	// ---- the copy -------------------------------------------------------------------------
	// Auto mode shows the copy as it is; Manual cuts it into chunks, one element each.
	const fill: Attachment<HTMLElement> = (node) => {
		const doc = node.ownerDocument;
		const copy = readOnlyCopy(content, doc);
		recut = true;
		if (!manual) {
			node.replaceChildren(copy);
			count = 0;
		} else {
			// Smart chunks are measured in a hidden copy of the column, as wide and as big.
			let probe: HTMLElement | null = null;
			let fits: ((f: DocumentFragment) => boolean) | undefined;
			if (split === "smart") {
				void settings.fontSize;
				void settings.width;
				const room = smartRoom(viewH || (root?.clientHeight ?? 0), cfg.readingLine, lineHeight);
				const p = node.cloneNode(false) as HTMLElement;
				p.removeAttribute("data-teleprompter-text");
				p.setAttribute("aria-hidden", "true");
				p.classList.add("tp-probe");
				p.style.transform = "";
				node.parentElement?.append(p);
				probe = p;
				fits = (f) => {
					const box = doc.createElement("div");
					box.className = "tp-chunk";
					box.append(f);
					p.replaceChildren(box);
					return !room || box.offsetHeight <= room;
				};
			}
			const parts = chunks(copy, split, { fits });
			probe?.remove();
			node.replaceChildren(
				...parts.map((f, i) => {
					const el = doc.createElement("div");
					el.className = "tp-chunk";
					el.dataset.chunk = String(i);
					el.append(f);
					return el;
				}),
			);
			count = parts.length;
		}
		untrack(() => {
			if (at >= count) at = Math.max(0, count - 1);
		});
		tick().then(measure);
		return () => node.replaceChildren();
	};

	// The chunk on the reading line is the current one (it stays bright when the rest dim).
	$effect(() => {
		if (!column || !manual) return;
		const i = at;
		void count;
		for (const el of column.querySelectorAll(".tp-chunk.current")) el.classList.remove("current");
		column.querySelector(`:scope > [data-chunk="${i}"]`)?.classList.add("current");
	});

	// ---- the window -----------------------------------------------------------------------
	/** Moves the view to the end of <body>, over everything (as a dialog's portal). */
	const portal: Attachment<HTMLElement> = (node) => {
		node.ownerDocument.body.append(node);
		return () => node.remove();
	};

	let restore: ((o?: { focusVisible?: boolean }) => boolean) | null = null;
	const trap: Attachment<HTMLElement> = (node) => {
		restore = rememberFocus(node.ownerDocument);
		node.focus({ preventScroll: true });
		return () => {
			const back = restore;
			restore = null;
			// After the view has left the page, so focus can land outside it.
			queueMicrotask(() => back?.());
		};
	};

	function close() {
		playing = false;
		stopGlide();
		open = false;
		onclose?.();
	}

	// ---- the toolbar ----------------------------------------------------------------------
	/** The settings drawer is up. */
	let drawer = $state(false);
	const drawerId = `parasol-tp-drawer-${Math.random().toString(36).slice(2, 8)}`;
	let drawerButton = $state<HTMLElement | null>(null);
	function closeDrawer() {
		drawer = false;
		drawerButton?.focus();
	}
	let idleTimer: ReturnType<typeof setTimeout> | undefined;
	function wake() {
		idle = false;
		clearTimeout(idleTimer);
		idleTimer = setTimeout(() => (idle = !drawer), IDLE_MS);
	}
	$effect(() => {
		if (!open) {
			drawer = false;
			return;
		}
		wake();
		return () => clearTimeout(idleTimer);
	});

	// ---- input ----------------------------------------------------------------------------
	function focusables(): HTMLElement[] {
		if (!root) return [];
		return [...root.querySelectorAll<HTMLElement>("button:not([disabled]), [role='slider'], input:not([disabled])")].filter((el) => !el.closest("[inert]") && el.tabIndex >= 0);
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.metaKey || event.ctrlKey || event.altKey) return;
		// In the drawer the keys are its controls' (a slider's arrows, a switch's Space): only Esc and Tab are ours.
		const inDrawer = drawer && (event.target as Element | null)?.closest?.(".tp-drawer");
		if (inDrawer && event.key !== "Escape" && event.key !== "Tab") return;
		let handled = true;
		switch (event.key) {
			case " ":
			case "Spacebar":
				toggle();
				break;
			case "ArrowUp":
				if (playing) settings = stepSpeed(settings, 1);
				else if (manual) step(at - 1);
				else stepLine(-1);
				break;
			case "ArrowDown":
				if (playing) settings = stepSpeed(settings, -1);
				else if (manual) step(at + 1);
				else stepLine(1);
				break;
			case "ArrowLeft":
			case "PageUp":
				if (manual) step(at - 1);
				else handled = false;
				break;
			case "ArrowRight":
			case "PageDown":
				if (manual) step(at + 1);
				else handled = false;
				break;
			case "+":
			case "=":
				settings = stepSize(settings, 1);
				break;
			case "-":
			case "_":
				settings = stepSize(settings, -1);
				break;
			case "m":
			case "M":
				settings = { ...settings, mirror: !settings.mirror };
				break;
			case "Home":
				top();
				break;
			case "s":
			case "S":
				if (drawer) closeDrawer();
				else drawer = true;
				break;
			case "Escape":
				if (drawer) closeDrawer();
				else close();
				break;
			case "Tab": {
				// Focus stays inside: the toolbar's buttons, round and round.
				const list = focusables();
				if (!list.length) break;
				const at = list.indexOf(document.activeElement as HTMLElement);
				const next = event.shiftKey ? (at <= 0 ? list.length - 1 : at - 1) : at === -1 || at === list.length - 1 ? 0 : at + 1;
				list[next].focus();
				wake();
				break;
			}
			default:
				handled = false;
		}
		if (handled) {
			event.preventDefault();
			event.stopPropagation();
		}
	}

	function onwheel(event: WheelEvent) {
		// The drawer scrolls itself when it's taller than its room.
		if ((event.target as Element | null)?.closest?.(".tp-drawer")) return;
		event.preventDefault();
		const unit = event.deltaMode === 1 ? lineHeight : event.deltaMode === 2 ? (root?.clientHeight ?? 0) : 1;
		pause();
		scrollBy(event.deltaY * unit);
	}

	let touchY: number | null = null;
	function ontouchstart(event: TouchEvent) {
		touchY = event.touches[0]?.clientY ?? null;
		wake();
	}
	function ontouchmove(event: TouchEvent) {
		const y = event.touches[0]?.clientY;
		if (touchY === null || y === undefined) return;
		event.preventDefault();
		pause();
		// Mirrored or not, dragging up moves the text up.
		scrollBy(touchY - y);
		touchY = y;
	}
	const ontouchend = (): void => {
		touchY = null;
	};

	// Focus that leaves (a click on the black) comes back, so the keys keep working.
	function onfocusout(event: FocusEvent) {
		const to = event.relatedTarget as Node | null;
		if (to && root?.contains(to)) return;
		queueMicrotask(() => {
			if (open && root && !root.contains(document.activeElement)) root.focus({ preventScroll: true });
		});
	}
</script>

{#if open}
	<div
		bind:this={root}
		{@attach portal}
		{@attach trap}
		class="parasol-teleprompter"
		class:mirror={settings.mirror}
		class:idle
		class:manual
		class:dim={manual && cfg.dim}
		class:tinted={!!textColor}
		role="dialog"
		aria-modal="true"
		aria-label="Teleprompter"
		tabindex="-1"
		style:--tp-size="{settings.fontSize}px"
		style:--tp-line="{lineHeight}px"
		style:--tp-width="{settings.width}px"
		style:--tp-guide-at={guideAt}
		style:--tp-text={textColor}
		style:--tp-gap={cfg.spacing === null ? null : `${cfg.spacing}px`}
		{onkeydown}
		{onwheel}
		{ontouchstart}
		{ontouchmove}
		{ontouchend}
		{onfocusout}
		onpointermove={wake}
		onpointerdown={wake}
	>
		<div class="stage">
			<div
				bind:this={column}
				class="column"
				data-teleprompter-text
				style:transform="translate3d(0, {-offset}px, 0)"
				{@attach fill}
			></div>
		</div>

		<div class="toolbar" role="toolbar" aria-label="Teleprompter controls">
			{#if title}<span class="title wide">{title}</span>{/if}
			<Button
				variant="ghost"
				size="icon-sm"
				class="tp-btn"
				aria-label={playing ? "Pause" : "Play"}
				onclick={toggle}
				{@attach shellTooltip({ text: playing ? "Pause" : "Play", keys: "Space" })}
			>
				<ParasolIcon name={playing ? "lucide:pause" : "lucide:play"} />
			</Button>
			{#if manual}
				<Button
					variant="ghost"
					size="icon-sm"
					class="tp-btn"
					aria-label="Previous"
					disabled={at <= 0}
					onclick={() => step(at - 1)}
					{@attach shellTooltip({ text: "Previous", keys: "↑" })}
				>
					<ParasolIcon name="lucide:chevron-up" />
				</Button>
				<span class="readout" aria-live="polite" aria-label="{at + 1} of {count}" data-teleprompter-step>
					{count ? at + 1 : 0}<small>/{count}</small>
				</span>
				<Button
					variant="ghost"
					size="icon-sm"
					class="tp-btn"
					aria-label="Next"
					disabled={at >= count - 1}
					onclick={() => step(at + 1)}
					{@attach shellTooltip({ text: "Next", keys: "↓" })}
				>
					<ParasolIcon name="lucide:chevron-down" />
				</Button>
			{/if}
			<span class="sep speed" aria-hidden="true"></span>
			<Button
				variant="ghost"
				size="icon-sm"
				class="tp-btn speed"
				aria-label="Slower"
				disabled={settings.speed <= SPEED_RANGE.min}
				onclick={() => (settings = stepSpeed(settings, -1))}
				{@attach shellTooltip({ text: "Slower", keys: "↓" })}
			>
				<ParasolIcon name="lucide:minus" />
			</Button>
			<span class="readout speed" aria-live="polite" aria-label="Speed {settings.speed} pixels per second" data-teleprompter-speed>
				{settings.speed}<small>px/s</small>
			</span>
			<Button
				variant="ghost"
				size="icon-sm"
				class="tp-btn speed"
				aria-label="Faster"
				disabled={settings.speed >= SPEED_RANGE.max}
				onclick={() => (settings = stepSpeed(settings, 1))}
				{@attach shellTooltip({ text: "Faster", keys: "↑" })}
			>
				<ParasolIcon name="lucide:plus" />
			</Button>
			<span class="sep" aria-hidden="true"></span>
			<Button
				variant="ghost"
				size="icon-sm"
				class="tp-btn wide"
				aria-label="Smaller text"
				disabled={settings.fontSize <= SIZE_RANGE.min}
				onclick={() => (settings = stepSize(settings, -1))}
				{@attach shellTooltip({ text: "Smaller text", keys: "−" })}
			>
				<ParasolIcon name="lucide:a-arrow-down" />
			</Button>
			<Button
				variant="ghost"
				size="icon-sm"
				class="tp-btn wide"
				aria-label="Larger text"
				disabled={settings.fontSize >= SIZE_RANGE.max}
				onclick={() => (settings = stepSize(settings, 1))}
				{@attach shellTooltip({ text: "Larger text", keys: "+" })}
			>
				<ParasolIcon name="lucide:a-arrow-up" />
			</Button>
			<Button
				variant="ghost"
				size="icon-sm"
				class="tp-btn wide"
				aria-label="Manual"
				aria-pressed={manual}
				onclick={() => (settings = { ...settings, mode: manual ? "auto" : "manual" })}
				{@attach shellTooltip({ text: manual ? "Manual: steps a chunk at a time" : "Manual: step a chunk at a time" })}
			>
				<ParasolIcon name="lucide:list-ordered" />
			</Button>
			<Button
				variant="ghost"
				size="icon-sm"
				class="tp-btn wide"
				aria-label="Mirror"
				aria-pressed={settings.mirror}
				onclick={() => (settings = { ...settings, mirror: !settings.mirror })}
				{@attach shellTooltip({ text: "Mirror", keys: "M" })}
			>
				<ParasolIcon name="lucide:flip-horizontal-2" />
			</Button>
			<Button
				bind:ref={drawerButton}
				variant="ghost"
				size="icon-sm"
				class="tp-btn"
				aria-label="Settings"
				aria-expanded={drawer}
				aria-controls={drawerId}
				aria-pressed={drawer}
				onclick={() => (drawer ? closeDrawer() : (drawer = true))}
				data-testid="teleprompter-settings"
				{@attach shellTooltip({ text: "Settings", keys: "S" })}
			>
				<ParasolIcon name="lucide:settings-2" />
			</Button>
			<span class="sep" aria-hidden="true"></span>
			<Button
				variant="ghost"
				size="icon-sm"
				class="tp-btn"
				aria-label="Close"
				onclick={close}
				{@attach shellTooltip({ text: "Close", keys: "Esc" })}
			>
				<ParasolIcon name="lucide:x" />
			</Button>
		</div>

		<TeleprompterDrawer bind:settings open={drawer} {lineHeight} onclose={closeDrawer} id={drawerId} />
	</div>
{/if}

<style>
	/* Its own colours, not the theme's: high contrast on black in light and dark alike (the media
	   tokens, which no theme changes). */
	.parasol-teleprompter {
		--tp-fg: color-mix(in srgb, var(--parasol-media-white) 96%, var(--parasol-media-black));
		--tp-muted: color-mix(in srgb, var(--parasol-media-white) 60%, transparent);
		--tp-hover: color-mix(in srgb, var(--parasol-media-white) 12%, transparent);
		--tp-line-colour: color-mix(in srgb, var(--parasol-media-white) 14%, transparent);
		--tp-bar: color-mix(in srgb, var(--parasol-media-black) 92%, var(--parasol-media-white));
		position: fixed;
		inset: 0;
		z-index: var(--parasol-z-teleprompter, 65);
		/* Clip, not hidden: a hidden box can still be scrolled (a focused button, find in page, a
		   selection dragged past the edge), and the text, moved by its own translate, would then sit
		   off the reading line by that much. A clipped box can't scroll at all. */
		overflow: clip;
		--tp-gap: calc(var(--tp-line) * 0.5);
		background: var(--parasol-media-black);
		color: var(--tp-text, var(--tp-fg));
		color-scheme: dark;
		outline: none;
		overscroll-behavior: none;
		touch-action: none;
		container: teleprompter / inline-size;
	}
	.parasol-teleprompter.idle {
		cursor: none;
	}

	.stage {
		position: absolute;
		inset: 0;
	}
	.mirror .stage {
		transform: scaleX(-1);
	}

	.column {
		box-sizing: border-box;
		max-width: var(--tp-width);
		margin-inline: auto;
		/* The first line starts on the reading line; the last one can rise to it. */
		padding-top: calc(100vh * var(--tp-guide-at));
		padding-bottom: calc(100vh * (1 - var(--tp-guide-at)) - var(--tp-line));
		padding-inline: var(--parasol-space-8);
		font-size: var(--tp-size);
		line-height: var(--tp-line);
		font-weight: 500;
		overflow-wrap: break-word;
		will-change: transform;
	}
	.column :global(*) {
		color: inherit;
		background: none;
	}
	.column :global(:is(p, ul, ol, blockquote, pre, figure, h1, h2, h3, h4, h5, h6)) {
		margin: 0 0 var(--tp-gap);
	}
	/* Manual mode: the room is between chunks, not inside one. */
	.column :global(.tp-chunk) {
		margin-block-end: var(--tp-gap);
		transition: opacity var(--parasol-duration-base) var(--parasol-ease-standard);
	}
	.column :global(.tp-chunk :last-child) {
		margin-block-end: 0;
	}
	.dim .column :global(.tp-chunk) {
		opacity: 0.3;
	}
	.dim .column :global(.tp-chunk.current) {
		opacity: 1;
	}
	.stage :global(.tp-probe) {
		position: absolute;
		inset-inline: 0;
		top: 0;
		padding-block: 0;
		visibility: hidden;
		pointer-events: none;
	}
	@media (prefers-reduced-motion: reduce) {
		.column :global(.tp-chunk) {
			transition: none;
		}
	}
	.column :global(:is(h1, h2, h3, h4, h5, h6)) {
		font-size: 1em;
		line-height: inherit;
		font-weight: 700;
	}
	.column :global(:is(ul, ol)) {
		padding-inline-start: 1.2em;
	}
	.column :global(ul) {
		list-style: disc;
	}
	.column :global(ol) {
		list-style: decimal;
	}
	.column :global(blockquote) {
		padding-inline-start: 0.6em;
		border-inline-start: 0.1em solid var(--tp-muted);
		color: var(--tp-muted);
	}
	/* A chosen colour holds for quotes too. */
	.tinted .column :global(blockquote) {
		color: inherit;
	}
	.column :global(img) {
		display: block;
		max-width: 100%;
		height: auto;
		margin-inline: auto;
	}

	.toolbar {
		position: absolute;
		/* Below a notch or status bar when the app draws under it (viewport-fit=cover). */
		top: calc(var(--parasol-space-3) + env(safe-area-inset-top, 0px));
		left: 50%;
		translate: -50% 0;
		max-width: calc(100% - 2 * var(--parasol-space-3));
		display: flex;
		align-items: center;
		gap: var(--parasol-space-1);
		padding: var(--parasol-space-1) var(--parasol-space-2);
		border: 1px solid var(--tp-line-colour);
		border-radius: var(--parasol-radius-8);
		background: var(--tp-bar);
		color: var(--tp-fg);
		font-size: var(--parasol-type-label);
		white-space: nowrap;
		transition: opacity var(--parasol-duration-base) var(--parasol-ease-standard);
	}
	.idle .toolbar:not(:has(:focus-visible)) {
		opacity: 0;
		pointer-events: none;
	}
	@media (prefers-reduced-motion: reduce) {
		.toolbar {
			transition: none;
		}
	}
	.title {
		max-width: 24ch;
		overflow: hidden;
		text-overflow: ellipsis;
		padding-inline: var(--parasol-space-1) var(--parasol-space-2);
		color: var(--tp-muted);
	}
	.sep {
		width: 1px;
		height: var(--parasol-space-4);
		margin-inline: var(--parasol-space-1);
		background: var(--tp-line-colour);
	}
	.readout {
		min-width: 6ch;
		text-align: center;
		font-variant-numeric: tabular-nums;
	}
	.readout small {
		margin-inline-start: 2px;
		color: var(--tp-muted);
		font-size: 0.85em;
	}
	.toolbar :global(.tp-btn) {
		color: var(--tp-fg);
	}
	/* A phone: the bar keeps Play, the speed (or the steps, in Manual), Settings and Close on screen.
	   Text size, Manual and Mirror are in Settings too. */
	@container teleprompter (width < 40rem) {
		.toolbar :global(.wide) {
			display: none;
		}
		.manual .toolbar :global(.speed) {
			display: none;
		}
	}
	.toolbar :global(.tp-btn:hover),
	.toolbar :global(.tp-btn[aria-pressed="true"]) {
		background: var(--tp-hover);
		color: var(--tp-fg);
	}
</style>
