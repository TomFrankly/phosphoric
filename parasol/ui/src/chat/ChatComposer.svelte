<!--
  Where a message is written: a monochrome text field (rule 8)
  that grows from one line to `maxLines`, then scrolls, with Send at its end, which turns into Stop
  while an answer is being written. Enter sends, Shift+Enter breaks the line, ⌘/Ctrl+Enter sends
  too, Esc leaves the field; typing with an input method (IME) never sends mid-word.

  A message leaves the field once it is accepted, so one that couldn't be sent isn't lost. `onsubmit`
  can return a promise: until it settles the text stays, read-only, with a spinner on Send. It
  clears when the promise resolves (or `running` turns on: an answer has begun), and stays when it
  resolves to false or rejects. Clear your own attachments at the same point: once it was accepted.

  `attachments` draws above the text (ChatAttachment tiles or chips); `tools` is the one line under
  the field (a model menu, a context menu, New chat), which never wraps: its children truncate.

  Files: with `onfiles`, files pasted into the field or dropped on the composer are handed to it,
  and a plus button at the start of the tools line opens the file picker (`pickFiles()` too). Each
  is cleaned first (`cleanAny`, @parasolui/uploads): an SVG loses its scripts, and a photo or a clip
  where it was made (`metadata`). One that isn't what its name says is left out, with a line saying
  so; Send waits for files still being cleaned. `raw` hands them over as they came. The app
  decides what it takes (a model may read pictures but not PDFs) and says why it refused the rest;
  `accept` narrows the picker to what it takes. `hasAttachments` lets Send go with no text.

  Room for a long message (both off by default): `expandable` adds an Expand button beside Send,
  standing over Send at the field's right edge once the field is tall enough for both, that makes the composer fill its pane (its ChatPane, or else its parent) and turns into
  Collapse; Escape collapses it first. `resizable` adds a grab pill centered on the composer's top edge:
  drag it to any height between the default and full; from the keyboard it is a separator (↑ ↓
  step 16px, Shift 48px, Home / End go to the default and full height), and a double-click resets
  it. Sending a message returns the composer to its default height.

    <ChatComposer bind:value placeholder="Ask anything…" running={!!run} onsubmit={ask} onstop={stop}>
      {#snippet tools()}<ModelMenu />{/snippet}
    </ChatComposer>
-->
<script lang="ts">
	import { tick, untrack, type Snippet } from 'svelte'
	import type { MetadataLevel, Rejection } from '@parasolui/uploads'
	import { Button } from '../components/button'
	import ParasolIcon from '../icon.svelte'
	import { shellTooltip } from '../desktop/shellTooltip.svelte'
	import { watchPointerEnd } from '../pointer-end'
	import { clampHeight, composerHeight, fullHeight, hostRoom, keyHeight } from './composer-height'

	let {
		value = $bindable(''),
		placeholder = 'Message…',
		label = 'Message',
		running = false,
		disabled = false,
		maxLines = 5,
		sendLabel = 'Send',
		stopLabel = 'Stop',
		onsubmit,
		onstop,
		class: cls = '',
		attachments,
		tools,
		onfiles,
		metadata = 'location',
		raw = false,
		accept,
		attachLabel = 'Add files',
		hasAttachments = false,
		expandable = false,
		resizable = false,
		expandLabel = 'Expand',
		collapseLabel = 'Collapse',
		resizeLabel = 'Resize message field',
	}: {
		/** The message being written. Bindable; cleared once each send is accepted. */
		value?: string
		/** Shown in the empty field. Default: 'Message…'. */
		placeholder?: string
		/** The field's accessible name. */
		label?: string
		/** An answer is being written: Send becomes Stop, and Enter doesn't send. */
		running?: boolean
		/** Turns off the field, Send and adding files. */
		disabled?: boolean
		/** How many lines the field grows to before it scrolls. Default: 5. */
		maxLines?: number
		/** The Send button's accessible name and tooltip. Default: 'Send'. */
		sendLabel?: string
		/** The Stop button's accessible name and tooltip, while `running`. Default: 'Stop'. */
		stopLabel?: string
		/** The text to send (trimmed, never empty). The field clears once it returns, or once the promise it returns resolves. Return or resolve to `false`, or reject, when it wasn't sent: the text stays. */
		onsubmit: (text: string) => unknown
		/** Called by Stop while an answer is being written. */
		onstop?: () => void
		/** Classes added to the composer's root element. */
		class?: string
		/** The files waiting to be sent (ChatAttachment tiles or chips), drawn above the text. */
		attachments?: Snippet
		/** The one line under the field (a model menu, a context meter, New chat). It never wraps. */
		tools?: Snippet
		/** Files pasted, dropped or picked, cleaned: typed by their bytes, an SVG without its scripts, a photo or a clip without its location. Any kind and size: say here which you refuse. Without it the composer takes no files. */
		onfiles?: (files: File[]) => void
		/** What a photo or a clip says about itself that goes: where it was made ('location'), everything but what drawing it needs ('all'), or nothing ('keep'). Default: 'location'. */
		metadata?: MetadataLevel
		/** Hand `onfiles` the files as they came, unchecked, for an app that checks them itself. Default: false. */
		raw?: boolean
		/** The picker's file types (an `<input type="file">` accept list: "image/*,.pdf"). */
		accept?: string
		/** The plus button's name and tooltip. */
		attachLabel?: string
		/** Files wait above the text: Send works with no text (onsubmit gets ""). */
		hasAttachments?: boolean
		/** An Expand button: the composer fills its pane until collapsed, sent or Escape. */
		expandable?: boolean
		/** A grab handle on the top edge: drag or key the composer to any height up to its pane's. */
		resizable?: boolean
		/** The Expand button's accessible name and tooltip. Default: 'Expand'. */
		expandLabel?: string
		/** The Collapse button's accessible name and tooltip. Default: 'Collapse'. */
		collapseLabel?: string
		/** The resize handle's accessible name. */
		resizeLabel?: string
	} = $props()

	let field = $state<HTMLTextAreaElement | null>(null)
	let picker = $state<HTMLInputElement | null>(null)
	/** Lots of files being cleaned. */
	let cleaning = $state(0)
	const empty = $derived(!value.trim() && !hasAttachments && !cleaning)
	// Send is the composer's one action: a primary button with the icon buttons' rounded rectangle beside
	// it (Add files); Stop takes the same fill and shape, so the button doesn't change between the two.
	const SEND_SHAPE = 'shrink-0 rounded-[min(var(--radius-md),12px)] [--parasol-pill-r:min(var(--radius-md),12px)]'

	/** A message waiting to be accepted: the field keeps its text, read-only. `gone` once it has left. */
	let sent = $state.raw<{ text: string; gone: boolean } | null>(null)
	const sending = $derived(!!sent)
	/** The app put text in the field during the send (`setText`): that stays. */
	let put = false
	/** Send was asked for while files were being cleaned: it goes once they're in. */
	let waiting = $state(false)
	/** No typing or files right now. */
	const locked = $derived(disabled || sending || waiting)

	/** When the last files are cleaned. */
	let cleaned: Promise<void> = Promise.resolve()
	/** Why the last files were left out. */
	let refused = $state<string | null>(null)

	/** Hands files to the app, cleaned, in the order they came. */
	function take(files: File[]) {
		refused = null
		if (!files.length || !onfiles) return
		if (raw) return onfiles(files)
		// The handler as it is now: the conversation may change before they're ready.
		const hand = onfiles
		const level = metadata
		cleaning++
		cleaned = cleaned
			.then(async () => {
				const [{ cleanAny }, { rejectionMessage }] = await Promise.all([import('@parasolui/uploads/any'), import('@parasolui/uploads/take')])
				const ready: File[] = []
				const left: Rejection[] = []
				for (const file of files) {
					const out = await cleanAny(file, file.name, { metadata: level })
					if (out instanceof File) ready.push(out)
					else left.push(out)
				}
				return { ready, message: rejectionMessage(left) }
			})
			.catch(() => ({ ready: [] as File[], message: `${files.length === 1 ? `“${files[0].name}”` : 'The files'} couldn’t be checked, so nothing was added. Try again.` }))
			.then(({ ready, message }) => {
				cleaning--
				if (message) refused = message
				if (!ready.length) return
				try {
					hand(ready)
				} catch (error) {
					queueMicrotask(() => {
						throw error // the app's to report; the next files still come in
					})
				}
			})
	}

	/** Sends what's written (the Send button calls this too). */
	export function submit() {
		const text = value.trim()
		if (empty || running || locked) return
		if (cleaning) return void sendOnceCleaned()
		refused = null
		const held = value
		put = false
		const result = onsubmit(text)
		if (result === false) return
		// Anything else that isn't a promise (a handler that returns nothing) has taken it.
		if (!result || typeof (result as PromiseLike<unknown>).then !== 'function') return leave(held)
		const mine = { text: held, gone: false }
		sent = mine
		void (result as PromiseLike<unknown>).then(
			(ok) => settle(mine, ok !== false),
			(error: unknown) => {
				// Stopping an answer rejects its request: the message was sent all the same.
				settle(mine, mine.gone && (error as Error | null)?.name === 'AbortError')
				throw error // the app's to report, as if the composer weren't there
			},
		)
	}

	/** Sends when the files are in, unless one was left out: the message may need it. */
	async function sendOnceCleaned() {
		waiting = true
		await cleaned
		await tick() // the app's attachments
		waiting = false
		if (!refused) submit()
	}

	/** The message leaves the field, unless the app has put other text there meanwhile. */
	function leave(held: string) {
		if (value === held && !put) value = ''
		expanded = false
		chosen = null
	}

	function settle(mine: { text: string; gone: boolean }, ok: boolean) {
		if (sent === mine) sent = null
		if (ok) {
			if (!mine.gone) leave(mine.text)
			return
		}
		// Not sent after all. What was typed since, if it had left the field, goes under it.
		if (mine.gone) value = value.trim() ? `${mine.text}\n\n${value}` : mine.text
		const active = document.activeElement
		if (!active || active === document.body || root?.contains(active)) field?.focus()
	}

	// An answer has begun, so the message was accepted, however long the promise takes: a handler
	// can be the whole of the answer.
	$effect(() => {
		if (!running) return
		untrack(() => {
			if (!sent) return
			sent.gone = true
			leave(sent.text)
			sent = null
		})
	})

	/** Opens the file picker (the plus button does this). */
	export function pickFiles() {
		if (onfiles && !locked) picker?.click()
	}

	function picked(event: Event) {
		const input = event.currentTarget as HTMLInputElement
		const files = [...(input.files ?? [])]
		input.value = ''
		take(files)
		field?.focus()
	}

	// Dropping files: the field shows where they'll go while they're dragged over the composer.
	// Counting enters and leaves keeps it lit while the pointer crosses the composer's own parts.
	let dragDepth = $state(0)
	const carriesFiles = (e: DragEvent) => !!onfiles && !!e.dataTransfer?.types.includes('Files')
	function ondragenter(e: DragEvent) {
		if (!carriesFiles(e)) return
		e.preventDefault()
		if (!locked) dragDepth++
	}
	function ondragover(e: DragEvent) {
		if (!carriesFiles(e)) return
		// Refused rather than left alone while it takes none: the browser would open the file over the page.
		e.preventDefault()
		if (e.dataTransfer) e.dataTransfer.dropEffect = locked ? 'none' : 'copy'
	}
	function ondragleave(e: DragEvent) {
		if (!carriesFiles(e)) return
		dragDepth = Math.max(0, dragDepth - 1)
	}
	function ondrop(e: DragEvent) {
		if (!carriesFiles(e)) return
		e.preventDefault()
		dragDepth = 0
		if (locked) return
		const files = [...(e.dataTransfer?.files ?? [])]
		take(files)
		field?.focus()
	}

	export function focus() {
		field?.focus()
	}

	/** Puts `text` in the field without sending it, the caret at its end. */
	export async function setText(text: string) {
		put = true
		value = text
		await tick()
		field?.focus()
		field?.setSelectionRange(text.length, text.length)
	}

	// One line that grows to maxLines, then scrolls. The scrollbar shows only once the text runs
	// past maxLines (rule 108): before that the field is as tall as its text and has nothing to scroll.
	let full = $state(false)
	/** The composer holds focus (clicked or tabbed into): it lifts, so you can tell where you're typing. */
	let active = $state(false)

	// Expanded or resized: the text area's height is set, between its natural height and the one
	// that fills the host. Heights are the text area's; `chrome` is the rest of the composer.
	let root = $state<HTMLDivElement | null>(null)
	let expanded = $state(false)
	/** A height dragged or keyed on the handle; null is the default (the text's own height). */
	let chosen = $state<number | null>(null)
	let heights = $state({ natural: 0, full: 0 })
	let shown = $state(0)
	let chrome = $state(0)
	/** Bumped when the host changes size, so a set height is measured again. */
	let hostSize = $state(0)
	const sizable = $derived(expandable || resizable)
	/** The field is tall enough for Expand to stand over Send, at the field's right edge. */
	let tall = $state(false)
	/** The height Expand and Send take one above the other. */
	let stack = $state(0)
	const host = () => (root?.closest<HTMLElement>('[data-chat-pane]') ?? root?.parentElement) || null

	$effect(() => {
		void value
		void hostSize
		const el = field
		if (!el) return
		el.style.height = 'auto'
		const style = getComputedStyle(el)
		const line = parseFloat(style.lineHeight) || 20
		const pad = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom)
		const most = line * maxLines + pad
		// A pixel of slack: line heights are fractional, and a rounding error is not overflow.
		const natural = el.scrollHeight > most + 1 ? most : el.scrollHeight
		let height = natural
		const box = host()
		if (sizable && root && box) {
			const rest = root.getBoundingClientRect().height - el.getBoundingClientRect().height
			const room = hostRoom(box.getBoundingClientRect(), root.getBoundingClientRect())
			const next = { natural, full: Math.max(0, room - rest) }
			height = composerHeight(next, { expanded, chosen })
			heights = next
			chrome = rest
		}
		shown = height
		full = el.scrollHeight > height + 1
		el.style.height = `${height}px`
		// Expand moves over Send once the field has room for both, one above the other, and back
		// beside it only at one line (no taller than a button): the field is wider without Expand
		// beside it, so its text can rewrap to fewer lines, and moving back sooner would flip the
		// two to and fro.
		const button = expandable ? root?.querySelector('[data-chat-expand]')?.getBoundingClientRect().height : 0
		if (button) {
			stack = 2 * button + 4
			if (!tall && height + 0.5 >= stack) tall = true
			else if (tall && height <= button + 4) tall = false
		} else if (tall) tall = false
	})

	// A set height follows its host: a pane made shorter keeps the composer inside it.
	$effect(() => {
		const box = host()
		if (!sizable || !box || (!expanded && chosen === null) || typeof ResizeObserver === 'undefined') return
		const watch = new ResizeObserver(() => hostSize++)
		watch.observe(box)
		return () => watch.disconnect()
	})

	/** Expands the composer to fill its pane, or collapses it to its default height. */
	export function toggleExpanded() {
		expanded = !expanded
		chosen = null
		field?.focus()
	}

	// The handle: a drag moves the top edge, so up is taller.
	let dragging = $state(false)
	let from = { y: 0, height: 0 }
	let stopWatch: (() => void) | null = null
	$effect(() => () => stopWatch?.())
	function grab(event: PointerEvent) {
		if (event.button !== 0 || disabled) return
		event.preventDefault()
		;(event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId)
		from = { y: event.clientY, height: shown }
		dragging = true
		stopWatch = watchPointerEnd(window, release)
	}
	function drag(event: PointerEvent) {
		if (!dragging) return
		expanded = false
		chosen = clampHeight(from.height + from.y - event.clientY, heights)
	}
	function release() {
		stopWatch?.()
		stopWatch = null
		dragging = false
	}
	function onhandlekey(event: KeyboardEvent) {
		const next = keyHeight(event.key, event.shiftKey, shown, heights)
		if (next === null) return
		event.preventDefault()
		expanded = false
		chosen = next === heights.natural ? null : next
	}
	function resetHeight() {
		expanded = false
		chosen = null
	}

	/**
	 * Pasted text loses the line breaks at its end: a triple-clicked message or line copies with
	 * its paragraph break, which would leave an empty line under what was pasted.
	 */
	function onpaste(event: ClipboardEvent) {
		if (locked) return
		// Pasted files (a screenshot, a file copied in Finder) go to the app, not into the text.
		const files = [...(event.clipboardData?.files ?? [])]
		if (onfiles && files.length) {
			event.preventDefault()
			take(files)
			return
		}
		const text = event.clipboardData?.getData('text/plain')
		if (!text || !/\n\s*$/.test(text)) return
		event.preventDefault()
		const trimmed = text.replace(/\s+$/, '')
		// insertText keeps the field's own undo; setRangeText where it isn't supported.
		if (!document.execCommand?.('insertText', false, trimmed)) {
			const el = event.currentTarget as HTMLTextAreaElement
			el.setRangeText(trimmed, el.selectionStart, el.selectionEnd, 'end')
			value = el.value
		}
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.isComposing || event.keyCode === 229) return
		if (event.key === 'Enter' && !event.shiftKey && !event.altKey) {
			event.preventDefault()
			submit()
		} else if (event.key === 'Escape') {
			event.preventDefault()
			// Expanded: Escape collapses first, and the caret stays.
			if (expanded) {
				event.stopPropagation()
				expanded = false
			} else field?.blur()
		}
	}

	/** Escape from the composer's other controls collapses it too. */
	function onrootkey(event: KeyboardEvent) {
		if (event.key !== 'Escape' || !expanded || event.defaultPrevented) return
		event.preventDefault()
		event.stopPropagation()
		expanded = false
	}
</script>

<!-- Escape from any of the composer's controls collapses it: the group hears keys its controls let bubble. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
	bind:this={root}
	class="chat-composer {cls}"
	data-chat-composer=""
	data-expanded={expanded || undefined}
	data-resized={chosen !== null || undefined}
	role="group"
	onkeydown={onrootkey}
	{ondragenter}
	{ondragover}
	{ondragleave}
	{ondrop}>
	<!-- focus-ok: the field box shows focus with the input border and halo (rule 8) -->
	<div
		class="chat-field"
		data-active={active || undefined}
		data-disabled={disabled || undefined}
		data-dropping={dragDepth > 0 || undefined}
		onfocusin={() => (active = true)}
		onfocusout={(e) => (active = (e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null))}>
		{#if resizable}
			<!-- A focusable separator is a widget (WAI-ARIA window splitter), so it takes keys and a tab stop. -->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
			<div
				class="chat-grip"
				role="separator"
				tabindex="0"
				aria-orientation="horizontal"
				aria-label={resizeLabel}
				aria-valuemin={Math.round(heights.natural + chrome)}
				aria-valuemax={Math.round(fullHeight(heights) + chrome)}
				aria-valuenow={Math.round(shown + chrome)}
				data-chat-resize=""
				data-dragging={dragging || undefined}
				{@attach shellTooltip('Drag to resize, double-click to reset')}
				onpointerdown={grab}
				onpointermove={drag}
				ondblclick={resetHeight}
				onkeydown={onhandlekey}></div>
		{/if}
		{#if attachments}
			<div class="chat-field-files">{@render attachments()}</div>
		{/if}
		{#if refused}
			<p class="chat-field-refused text-destructive-text" role="alert" data-chat-refused="">{refused}</p>
		{/if}
		<div
			class="chat-field-row"
			data-tall={tall || undefined}
			style:min-height={tall ? `${stack}px` : undefined}>
			<textarea
				bind:this={field}
				bind:value
				class="chat-field-text"
				rows="1"
				{placeholder}
				{disabled}
				readonly={sending || waiting}
				aria-busy={sending || waiting || undefined}
				aria-label={label}
				data-chat-input=""
				data-full={full || undefined}
				{onkeydown}
				{onpaste}></textarea>
			{#if expandable}
				<Button
					variant="ghost"
					size="icon-sm"
					class="chat-expand shrink-0 text-muted-foreground"
					aria-label={expanded ? collapseLabel : expandLabel}
					data-chat-expand=""
					{disabled}
					{@attach shellTooltip(expanded ? { text: collapseLabel, keys: 'Esc' } : expandLabel)}
					onclick={toggleExpanded}>
					<ParasolIcon name={expanded ? 'lucide:minimize-2' : 'lucide:maximize-2'} />
				</Button>
			{/if}
			{#if running}
				<Button
					size="icon-sm"
					class={SEND_SHAPE}
					aria-label={stopLabel}
					data-chat-stop=""
					{@attach shellTooltip(stopLabel)}
					onclick={() => onstop?.()}>
					<ParasolIcon
						name="lucide:square"
						class="size-3" />
				</Button>
			{:else}
				<Button
					size="icon-sm"
					class={SEND_SHAPE}
					aria-label={sendLabel}
					disabled={empty || disabled}
					status={sending || waiting ? 'pending' : undefined}
					data-chat-send=""
					{@attach shellTooltip({ text: sendLabel, keys: '↵' })}
					onclick={submit}>
					<ParasolIcon name="lucide:arrow-up" />
				</Button>
			{/if}
		</div>
	</div>
	{#if tools || onfiles}
		<div
			class="chat-tools"
			data-chat-tools="">
			{#if onfiles}
				<Button
					variant="ghost"
					size="icon-sm"
					class="shrink-0 text-muted-foreground"
					aria-label={attachLabel}
					data-chat-attach=""
					disabled={locked}
					{@attach shellTooltip(attachLabel)}
					onclick={pickFiles}>
					<ParasolIcon name="lucide:plus" />
				</Button>
				<input
					bind:this={picker}
					type="file"
					multiple
					{accept}
					hidden
					data-chat-file-input=""
					onchange={picked} />
			{/if}
			{@render tools?.()}
		</div>
	{/if}
</div>
{#if dragging}
	<!-- Keeps the resize cursor, and what's under the pointer quiet, wherever the drag goes. -->
	<div
		class="chat-grip-shield"
		aria-hidden="true"></div>
{/if}

<style>
	.chat-field {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--parasol-gap);
		min-height: 2.75rem;
		padding: calc(var(--spacing) * 2 - 1px) 6px calc(var(--spacing) * 2 - 1px) 12px;
		border: 1px solid var(--input);
		border-radius: var(--radius-lg);
		/* Opaque (it floats over the log's foot), in the page colour: on the page it matches, and on a
		   sunk or tinted area (a dark app's main surface, --color-parasol-view-bg) it reads one step up. */
		background: var(--color-parasol-bg-0, var(--background));
		transition:
			border-color var(--parasol-duration-fast) var(--parasol-ease-standard),
			box-shadow var(--parasol-duration-fast) var(--parasol-ease-standard);
	}
	@media (hover: hover) {
		.chat-field:hover {
			border-color: var(--input-hover);
		}
	}
	/* Active: a stronger border and a soft shadow under it, after a click too.
	   It isn't a focus ring: the ring (the halo below) still follows the keyboard only (rule 24). */
	.chat-field[data-active] {
		border-color: color-mix(in srgb, var(--input-focus) 55%, var(--input-hover));
		box-shadow: var(--parasol-shadow-part-float-bar);
	}
	/* The field's focus border and halo follow the keyboard, not the caret (rule 24): after a click the caret is the mark. */
	:global(:root[data-focus-source='keyboard']) .chat-field:focus-within {
		border-color: var(--input-focus);
		box-shadow: 0 0 0 var(--parasol-focus-ring-field-width) var(--parasol-focus-field-ring), var(--parasol-shadow-part-float-bar);
	}
	/* Files dragged over the composer: the field shows where they'll land. */
	.chat-field[data-dropping] {
		border-color: var(--input-focus);
		background: color-mix(in srgb, var(--input-focus) 6%, var(--color-parasol-bg-0, var(--background)));
	}
	.chat-field[data-disabled] {
		opacity: 0.5;
	}
	/* Room above for a tile's remove button, which sits half outside its corner. */
	.chat-field-files {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		padding-top: 4px;
	}
	/* An attachments snippet with nothing in it right now takes no room. */
	.chat-field-files:empty {
		display: none;
	}
	.chat-field-refused {
		margin: 0;
		padding-top: var(--parasol-space-1);
		font-size: var(--parasol-type-label);
		overflow-wrap: anywhere;
	}
	.chat-field-row {
		display: flex;
		align-items: flex-end;
		gap: 4px;
	}
	.chat-field-text {
		flex: 1;
		min-width: 0;
		padding: 4px 0;
		border: 0;
		background: transparent;
		resize: none;
		font: inherit;
		font-size: var(--parasol-type-body);
		line-height: 1.45;
		/* iOS zooms into a field under 16px when it takes focus (rule 76). */
		@media (pointer: coarse) {
			font-size: max(1rem, var(--parasol-type-body));
		}
		color: var(--foreground-strong);
		outline: none; /* focus-ok: the field box shows focus (rule 8) */
		overflow-y: hidden;
		overflow-wrap: anywhere;
	}
	/* Past maxLines: now there is something to scroll (rule 108). */
	.chat-field-text[data-full] {
		overflow-y: auto;
		overscroll-behavior-y: none;
	}
	/* On its way: quieter, and not to be edited until it's accepted. */
	.chat-field-text[aria-busy='true'] {
		color: var(--muted-foreground);
	}
	.chat-field-text::placeholder {
		color: var(--muted-foreground);
		text-overflow: ellipsis;
	}
	/* Expand sits beside Send on one line; once the field is tall it stands over Send, at the
	   field's right edge, so there's no gap above Send. The row keeps room for the two. */
	.chat-field-row :global(.chat-expand) {
		align-self: flex-start;
	}
	.chat-field-row[data-tall] {
		position: relative;
	}
	.chat-field-row[data-tall] :global(.chat-expand) {
		position: absolute;
		top: 0;
		right: 0;
	}
	/* The resize handle: a small grab pill centered on the field's top edge, as a sheet's grabber;
	   quiet until pointed at, darker while it's dragged, the focus ring's color while it has focus. */
	.chat-grip {
		position: absolute;
		left: 50%;
		top: -6px;
		width: 48px;
		height: 12px;
		translate: -50% 0;
		cursor: row-resize;
		touch-action: none;
		outline: none; /* focus-ok: the pill takes the focus ring color (below) */
		z-index: 1;
		&::after {
			content: '';
			position: absolute;
			left: 50%;
			top: 50%;
			width: 32px;
			height: 4px;
			translate: -50% -50%;
			border-radius: 999px;
			background: var(--border);
			transition: background-color var(--parasol-duration-fast) var(--parasol-ease-standard);
		}
		&[data-dragging]::after {
			background: var(--parasol-resize-handle);
		}
		@media (hover: hover) {
			&:hover::after {
				background: var(--parasol-resize-handle);
			}
		}
		&:focus-visible::after {
			background: var(--parasol-focus-ring-color);
		}
	}
	.chat-grip-shield {
		position: fixed;
		inset: 0;
		z-index: 50;
		cursor: row-resize;
	}
	.chat-tools {
		display: flex;
		flex-wrap: nowrap;
		align-items: center;
		gap: 2px;
		min-width: 0;
		margin-top: 4px;
		container-type: inline-size;
	}
</style>
