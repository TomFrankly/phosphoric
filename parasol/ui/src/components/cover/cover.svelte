<!--
  A page's cover: a picture across the top, cropped to the cover's height on its focal point
  (@parasolui/ui/picture `frameStyle`), so the crop holds at every width. Pointed at, it shows the kit's
  ActionBar, Change and Reposition with ⋯ holding Open large, Info and Remove (the covers gallery's
  pick 6); a double-click opens it large.

  - **Change** opens the picture picker under the button: Pictures (the app's sources, else Gradients and Commons), Upload, Link.
  - **Reposition** turns the cover into the framing editor. Drag the picture to move it; click
    to set the anchor (the focal point, kept in view at every width), and the picture glides to
    it. The wheel or a pinch zooms; so does dragging the
    zoom percentage at the bottom (⌘ for fine steps, Shift for round ones, a double-click back to
    100%). Arrows move the focal point, + and − zoom. Enter or a click outside saves; Escape
    cancels.
  - **Info** lists the picture's details (name, author, licence, source, file); a row copies its value.
  - **Height**, with `onheight`: the ⋯ menu's last section picks Small (collapsed to a strip),
    Medium (the cover's own height), Fit image (the whole picture at its own shape, up to 80% of
    the window) or Custom (once dragged); any of them but Small, a drag or arrows expand it. The bar's chevron collapses it to Small and back to the height
    it had; dragging the bottom edge sets a height (arrows from the keyboard), and a double-click on
    the edge goes back to Medium. Only changes made here animate (not a new page, or a picture
    loading in Fit image). The owner keeps `height` (a page keeps it for every page of a source).
    **Lock aspect ratio** (Medium or Custom) keeps the cover's shape instead of its height: the height
    it has when locked becomes a width-to-height ratio, so a wider page (a wider side peek, Full page)
    makes the cover taller instead of cropping the picture more. Between Small and 80% of the window.

  The value is a Picture or a plain URL; changes come back whole through `onchange` (null when
  removed). Give the cover its Medium height with `--parasol-cover-height` (12rem by default).

    <Cover picture={page.cover} onchange={(p) => save({ cover: p })} />
-->
<script lang="ts" module>
	/**
	 * A cover's height: Medium when empty, `fit` the picture's own shape, a number of px once dragged; `collapsed` shows
	 * it Small and keeps the size for Expand. `ratio` (width ÷ height) is Lock aspect ratio: the cover keeps that shape
	 * as its width changes, in place of a fixed height.
	 */
	export type CoverHeight = { size?: 'fit' | number; collapsed?: boolean; ratio?: number }
</script>

<script lang="ts">
	import { untrack } from 'svelte'
	import type { Attachment } from 'svelte/attachments'
	import type { MetadataLevel } from '@parasolui/uploads'
	import * as DropdownMenu from '../dropdown-menu'
	import { ActionBar, type BarAction } from '../action-bar'
	import * as Popover from '../popover'
	import { picturePicker } from '../picture-picker/picker-code.svelte'
	import BrowserWait from '../source-browser/browser-wait.svelte'
	import { handOver, type WaitCaret } from '../source-browser/hand-over'
	import PictureInfo from '../picture-info/picture-info.svelte'
	import { lightbox } from '../../lightbox/attach'
	import ParasolIcon from '../../icon.svelte'
	import { openLightbox } from '../../lightbox/open'
	import { scrub, dragTravel, fine, snaps, modKey } from '../../scrub'
	import { clickAway } from '../../click-away'
	import { focusableAround } from '../../restore-focus'
	import { shellTooltip } from '../../desktop/shellTooltip.svelte'
	import { clampZoom, frameStyle, MAX_ZOOM, MIN_ZOOM, pictureOf, type Picture } from '../../picture/picture'
	import { decodedPictures } from '../../picture/decoded'
	import type { Source } from '../../picture/sources'
	import { playResize, snapshotResize, tokenMs, type ResizeSnapshot } from '../../motion/flip'
	import { followers } from '../../motion/reveal'

	let {
		picture,
		previous,
		onshown,
		onchange,
		sources,
		onupload,
		metadata,
		onaddsource,
		editable = true,
		repositioning = $bindable(false),
		picking = $bindable(false),
		pickerAnchor,
		label = 'Cover',
		height,
		onheight,
		heightLabel,
		class: className = '',
		'data-testid': testid = 'cover',
	}: {
		/** The cover: a Picture or a URL; nothing shows no cover. */
		picture: Picture | string | null | undefined
		/** Shown until `picture` is decoded: the cover of the page stepped from. */
		previous?: Picture | string | null
		/** The picture on screen, as it changes. */
		onshown?: (picture: Picture | null) => void
		/** A new picture, a new framing, or null when removed. */
		onchange?: (picture: Picture | null) => void
		/** Where Change finds pictures. */
		sources?: Source[]
		/** A file from Change → Upload: the app stores it and sets the cover. */
		onupload?: (file: File) => void
		/** What a photo says about itself that goes when it's uploaded: where it was taken ('location'), everything but what drawing it needs ('all'), or nothing ('keep'). Default: 'location'. */
		metadata?: MetadataLevel
		/** The picker's "Add a source…". */
		onaddsource?: () => void
		/** Shows the bar and the editor; false for a cover that is only shown. */
		editable?: boolean
		/** The framing editor is open. */
		repositioning?: boolean
		/** The picker is open. A page sets it to pick a first picture (an "Add cover" button), with no cover to show yet. */
		picking?: boolean
		/** What the picker hangs from when it's opened from outside (that "Add cover" button). */
		pickerAnchor?: HTMLElement | null
		/** What the cover is ("Cover"): the bar's and picker's name. */
		label?: string
		/** How tall it is; nothing is Medium. */
		height?: CoverHeight
		/** Offers the height choices, the collapse chevron and the drag edge; gets the new height. */
		onheight?: (height: CoverHeight) => void
		/** The ⋯ menu's heading over the height choices ("Cover height"). */
		heightLabel?: string
		/** Classes added to the cover. */
		class?: string
		/** The cover's test id, also the prefix of its parts' ids (`cover-bar-…`). Default: 'cover'. */
		'data-testid'?: string
	} = $props()

	const pic = $derived(pictureOf(picture))
	// The picture picker's code comes as the pointer or focus comes to the cover, or as it's asked to change.
	const PicturePicker = $derived(picturePicker.current)
	const preloadPicker: Attachment<HTMLElement> = (el) => {
		el.addEventListener('pointerenter', picturePicker.preload, { once: true })
		el.addEventListener('focusin', picturePicker.preload, { once: true })
		return () => (el.removeEventListener('pointerenter', picturePicker.preload), el.removeEventListener('focusin', picturePicker.preload))
	}
	let pickerContent = $state<HTMLElement | null>(null)
	/** Typed in the placeholder before the picker arrived: handed to the picker's own search. */
	let typed = $state('')
	let caret = $state<WaitCaret | null>(null)
	/** An input method composing in the wait's search: the picker takes over once the composition ends. */
	let composing = $state(false)
	const DrawnPicker = $derived(composing ? undefined : PicturePicker)
	$effect(() => {
		if (!picking) typed = ''
		else if (DrawnPicker) untrack((): void => void handOver(pickerContent, typed, caret).then(() => (typed = '')))
		else picturePicker.preload()
	})
	let shown = $state.raw(untrack(() => (!pic || decodedPictures.has(pic.src) ? pic : (pictureOf(previous) ?? pic))))
	$effect.pre(() => {
		const want = pic
		const now = untrack(() => shown)
		if (!want || !now || now.src === want.src || decodedPictures.has(want.src)) {
			shown = want
			return
		}
		let live = true
		// A picture that fails shows anyway, for its placeholder.
		const swap = () => live && (shown = want)
		decodedPictures.decode(want.src).then(swap, swap)
		return () => (live = false)
	})
	$effect(() => onshown?.(shown))
	/** The bar and the editor act on `picture`, so they wait until it's the one on screen. */
	const settled = $derived(!!pic && shown?.src === pic.src)
	const editing = $derived(repositioning && settled)
	let root = $state<HTMLElement | null>(null)
	let img = $state<HTMLImageElement | null>(null)
	/**
	 * The picture's own size, once loaded, and which picture it is. A new picture (the next page)
	 * keeps the last one's size until it loads, so Fit image doesn't drop to Medium and back.
	 */
	let natural = $state<{ width: number; height: number } | null>(null)
	/** The picture that didn't load (offline, gone): Media's placeholder, the image-off icon, in its place. */
	let failed = $state<string | null>(null)
	let measuredFor = $state<string | null>(null)
	const measure = (el: HTMLImageElement) => {
		if (!el.naturalWidth) return
		natural = { width: el.naturalWidth, height: el.naturalHeight }
		measuredFor = el.getAttribute('src')
	}
	let showInfo = $state(false)
	let anchor = $state<HTMLElement | null>(null)

	// A picture the browser already has is measured before it paints, not a frame later.
	$effect(() => {
		void shown?.src
		if (img?.complete) measure(img)
	})
	// A bar button anchors only what it opened.
	$effect(() => {
		if (!picking && !showInfo) anchor = null
	})
	/** Where focus goes when the picker shuts and nothing of the cover's is left to take it (Add cover went): the page around it. */
	let home: HTMLElement | null = null
	$effect(() => {
		if (picking) home = untrack(() => focusableAround(root ?? pickerAnchor))
	})

	const barButton = (id: string) => root?.querySelector<HTMLElement>(`[data-testid="${testid}-bar-${id}"]`) ?? root?.querySelector<HTMLElement>(`[data-testid="${testid}-bar-more"]`) ?? null

	// --- Height -------------------------------------------------------------------------------
	const sizing = $derived(editable && !!onheight)
	const collapsed = $derived(!!height?.collapsed)
	const choice = $derived(collapsed ? 'small' : height?.size === 'fit' ? 'fit' : typeof height?.size === 'number' ? 'custom' : 'medium')
	/** The height while the edge is dragged (px). */
	let dragH = $state<number | null>(null)
	let shownH = $state(0)
	const fits = $derived(!collapsed && dragH === null && height?.size === 'fit' && !!natural)
	/** Lock aspect ratio: the shape it keeps (width ÷ height), while it isn't Small, Fit image or being dragged. */
	const ratio = $derived(!collapsed && dragH === null && height?.size !== 'fit' && height?.ratio && height.ratio > 0 ? height.ratio : null)
	const px = $derived(dragH ?? (!collapsed && ratio === null && typeof height?.size === 'number' ? height.size : null))
	/** Set by a change made here (a pick, the chevron): only those animate, never a new page or a picture loading. */
	let animate = false
	const change = (h: CoverHeight) => {
		animate = true
		onheight?.(h)
		// A change that moved nothing leaves nothing primed for the next page.
		queueMicrotask(() => (animate = false))
	}
	/** Small keeps the lock for Expand; Custom keeps it; Medium and Fit image let it go. */
	const pick = (v: string) =>
		change(v === 'fit' ? { size: 'fit' } : v === 'small' ? { ...held(), collapsed: true } : v === 'custom' ? held() : {})
	/** The size and lock to keep through Small and Expand. */
	const held = (): CoverHeight => ({ ...(height?.size !== undefined && { size: height.size }), ...(height?.ratio && { ratio: height.ratio }) })
	/** The cover's width ÷ a height, rounded: the shape Lock aspect ratio keeps. */
	const shapeAt = (h: number) => {
		const w = root?.getBoundingClientRect().width ?? 0
		return w > 0 && h > 0 ? Math.round((w / h) * 1000) / 1000 : undefined
	}
	/** Lock aspect ratio on: the shape the cover has now. Off: the height it has now (Custom), so nothing jumps. */
	function lockRatio(on: boolean) {
		const h = root?.getBoundingClientRect().height ?? 0
		if (on) {
			const r = shapeAt(h)
			if (r) change({ ...(typeof height?.size === 'number' && { size: height.size }), ratio: r })
		} else if (h > 0) change({ size: Math.round(h) })
	}
	/*
	 * A new height (Collapse, Expand, a menu pick) clips the cover open or shut and slides what's under
	 * it (playResize: nothing animates height, rule 12), and the picture slides with it: a crop on
	 * focal point y moves the picture by y × the change in height, so it ends where the new height
	 * draws it. A drag follows the pointer, unanimated.
	 */
	const heightKey = $derived(dragH === null ? `${choice}:${typeof height?.size === 'number' ? height.size : ''}:${fits}:${ratio ?? ''}` : 'drag')
	let sized: ResizeSnapshot | null = null
	$effect.pre(() => {
		void heightKey
		sized = root && animate && !resize ? snapshotResize(root, followers(root)) : null
	})
	$effect(() => {
		void heightKey
		const taken = sized
		sized = null
		animate = false
		if (!root || !img || !taken) return
		const delta = root.getBoundingClientRect().height - taken.size
		const duration = tokenMs(root, '--parasol-duration-slow')
		const played = playResize(root, taken, { duration })
		if (!played.length) return
		const shift = (pic?.focus?.[1] ?? 0.5) * delta
		const easing = played[0].effect?.getTiming().easing
		// Held at its end, like the cover's clip, until the cover is back at its own height.
		const slide = img.animate([{ translate: `0 ${delta > 0 ? -shift : 0}px` }, { translate: `0 ${delta > 0 ? 0 : shift}px` }], { duration, easing, fill: 'forwards' })
		const done = () => slide.cancel()
		played[0].finished.then(done, done)
	})
	const fold = () => change(collapsed ? held() : { ...held(), collapsed: true })
	/** The least a dragged cover can be: about Small. */
	const MIN_H = 56
	const clampH = (h: number) => Math.round(Math.min(Math.max(h, MIN_H), Math.max(MIN_H, window.innerHeight * 0.9)))
	let resize: { y: number; h: number } | null = null
	/** A height from the edge (a drag, arrows): with the ratio locked, the new shape too. */
	const edgeHeight = (h: number): CoverHeight => (height?.ratio ? { size: h, ratio: shapeAt(h) ?? height.ratio } : { size: h })
	function edgeDown(e: PointerEvent) {
		if (e.button !== 0 || !root) return
		e.preventDefault()
		;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
		resize = { y: e.clientY, h: root.getBoundingClientRect().height }
		dragH = resize.h
	}
	function edgeMove(e: PointerEvent) {
		if (!resize) return
		// A mouse moving with no button down missed its release: the drag is over.
		if (e.pointerType === 'mouse' && !(e.buttons & 1)) return edgeUp()
		dragH = clampH(resize.h + e.clientY - resize.y)
	}
	function edgeUp() {
		if (!resize) return
		const from = resize.h
		const to = dragH
		resize = null
		dragH = null
		if (to !== null && Math.abs(to - from) >= 1) onheight?.(edgeHeight(to))
	}
	function edgeKeys(e: KeyboardEvent) {
		const by = { ArrowUp: -1, ArrowDown: 1 }[e.key]
		if (!by || !root) return
		e.preventDefault()
		onheight?.(edgeHeight(clampH(root.getBoundingClientRect().height + by * (snaps(e) ? 64 : 16))))
	}

	const actions: BarAction[] = $derived([
		{ id: 'change', label: 'Change', icon: 'lucide:image', run: () => ((anchor = barButton('change')), (picking = true)) },
		{ id: 'reposition', label: 'Reposition', icon: 'lucide:move', run: () => start() },
		...(sizing ? [{ id: 'collapse', label: `Collapse or expand the ${label.toLowerCase()}`, labelNow: () => (collapsed ? `Expand ${label.toLowerCase()}` : `Collapse ${label.toLowerCase()}`), icon: collapsed ? 'lucide:chevrons-down' : 'lucide:chevrons-up', run: fold }] : []),
	])
	const more: BarAction[] = [
		{ id: 'open', label: 'Open large', icon: 'lucide:expand', run: () => img && openLightbox(img) },
		{ id: 'info', label: 'Info', icon: 'lucide:info', run: () => ((anchor = barButton('more')), (showInfo = true)) },
		{ id: 'remove', label: 'Remove', icon: 'lucide:trash-2', run: () => onchange?.(null) },
	]

	// --- Reposition ---------------------------------------------------------------------------
	let draft = $state<{ focus: [number, number]; zoom: number }>({ focus: [0.5, 0.5], zoom: 1 })
	/** A click glides the picture to its new focal point; a drag follows the pointer. */
	let glide = $state(false)
	const frame = $derived(editing ? draft : shown)
	const pct = $derived(Math.round(draft.zoom * 100))

	function start() {
		if (!pic || !settled) return
		draft = { focus: [...(pic.focus ?? [0.5, 0.5])] as [number, number], zoom: pic.zoom ?? 1 }
		letGo()
		repositioning = true
	}
	function save() {
		if (!editing || !pic) return
		repositioning = false
		letGo()
		const [x, y] = draft.focus
		const round = (v: number) => Math.round(v * 1000) / 1000
		const next: Picture = { ...pic, focus: [round(x), round(y)], zoom: round(draft.zoom) }
		if (next.zoom === 1) delete next.zoom
		if (next.focus![0] === 0.5 && next.focus![1] === 0.5) delete next.focus
		onchange?.(next)
	}
	function cancel() {
		repositioning = false
		letGo()
	}

	const unit = (v: number) => Math.min(1, Math.max(0, v))
	/** The picture's drawn size at zoom 1 (object-fit: cover) in a w×h frame. */
	function coverSize(w: number, h: number) {
		const own = pic && measuredFor === pic.src ? natural : null
		const nw = own?.width || w
		const nh = own?.height || h
		const s = Math.max(w / nw, h / nh)
		return { dw: nw * s, dh: nh * s }
	}
	/**
	 * The point of the picture (0..1) under a point of the frame. With object-position at the focal
	 * point f, the picture sits at f·(w − dw), and the zoom scales about f·w, so a frame point x shows
	 * the picture at ((f·w + (x − f·w) / z) − f·(w − dw)) / dw.
	 */
	function pictureAt(x: number, y: number) {
		const r = root!.getBoundingClientRect()
		const { dw, dh } = coverSize(r.width, r.height)
		const [fx, fy] = draft.focus
		const z = draft.zoom
		const along = (p: number, f: number, w: number, d: number) => unit((f * w + (p - f * w) / z - f * (w - d)) / d)
		return [along(x, fx, r.width, dw), along(y, fy, r.height, dh)] as [number, number]
	}

	/**
	 * The pointers pressed on the picture (two for a pinch) and the drag they make. Each move adds
	 * only its own step, at the zoom of that moment, so zooming mid-drag (the wheel, a pinch) never
	 * remaps the distance already dragged, and a drag back from an edge moves at once.
	 */
	let pointers = new Map<number, { x: number; y: number }>()
	let gesture: { travel: ReturnType<typeof dragTravel>; last: { dx: number; dy: number }; zoom: number; pinch?: number; at: { x: number; y: number }; moved: boolean } | null = null

	/** Starts the drag over from where the pointers are now (a press, a lift, a finger added). */
	function regrip(at: { x: number; y: number }) {
		const pts = [...pointers.values()]
		gesture = {
			travel: dragTravel(at.x, at.y),
			last: { dx: 0, dy: 0 },
			zoom: draft.zoom,
			at,
			// A press that adds or lifts a finger is part of a gesture, never a click.
			moved: pointers.size > 1 || !!gesture?.moved,
			pinch: pts.length === 2 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || undefined : undefined,
		}
	}
	function letGo() {
		pointers.clear()
		gesture = null
	}
	function down(e: PointerEvent) {
		if (e.button !== 0 && e.pointerType === 'mouse') return
		e.preventDefault()
		;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
		;(e.currentTarget as HTMLElement).focus({ preventScroll: true })
		// A mouse or pen is one pointer: a press it never let go of here (a menu took it) is over.
		if (e.pointerType !== 'touch') pointers.clear()
		if (pointers.size === 0) gesture = null
		pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
		glide = false
		regrip({ x: e.clientX, y: e.clientY })
	}
	function move(e: PointerEvent) {
		if (!gesture || !pointers.has(e.pointerId)) return
		// A mouse moving with no button down missed its release: the drag is over.
		if (e.pointerType === 'mouse' && !(e.buttons & 1)) return letGo()
		pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
		const pts = [...pointers.values()]
		if (pts.length >= 2) {
			if (gesture.pinch) draft.zoom = clampZoom(gesture.zoom * (Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) / gesture.pinch))
			return
		}
		if (Math.hypot(e.clientX - gesture.at.x, e.clientY - gesture.at.y) >= 3) gesture.moved = true
		const total = gesture.travel(e)
		const dx = total.dx - gesture.last.dx
		const dy = total.dy - gesture.last.dy
		gesture.last = total
		// The picture follows the pointer: moving the focal point by df moves the picture by df·(w − z·dw).
		const r = root!.getBoundingClientRect()
		const { dw, dh } = coverSize(r.width, r.height)
		const z = draft.zoom
		const by = (d: number, w: number, size: number) => (Math.abs(w - z * size) < 1 ? 0 : d / (w - z * size))
		draft.focus = [unit(draft.focus[0] + by(dx, r.width, dw)), unit(draft.focus[1] + by(dy, r.height, dh))]
	}
	function up(e: PointerEvent) {
		if (!pointers.delete(e.pointerId)) return
		// A finger lifted from a pinch: the one left drags on from where it is.
		const left = [...pointers.values()][0]
		if (left) return regrip(left)
		// A press that stayed within 3px is a click: the focal point glides to what was clicked.
		if (gesture && !gesture.moved && e.type === 'pointerup') {
			const r = root!.getBoundingClientRect()
			glide = true
			draft.focus = pictureAt(e.clientX - r.left, e.clientY - r.top)
		}
		gesture = null
	}
	function wheel(e: WheelEvent) {
		e.preventDefault()
		// A trackpad pinch comes as a wheel with Ctrl held, in small steps.
		const k = e.ctrlKey ? 0.01 : 0.002
		glide = false
		draft.zoom = clampZoom(draft.zoom * Math.exp(-e.deltaY * k))
	}
	function keys(e: KeyboardEvent) {
		const step = snaps(e) ? 0.1 : fine(e) ? 0.005 : 0.02
		const nudge = (dx: number, dy: number) => {
			glide = false
			draft.focus = [unit(draft.focus[0] + dx), unit(draft.focus[1] + dy)]
		}
		const zoomBy = (f: number) => (draft.zoom = clampZoom(draft.zoom * f))
		const handled = {
			Enter: save,
			Escape: cancel,
			ArrowLeft: () => nudge(-step, 0),
			ArrowRight: () => nudge(step, 0),
			ArrowUp: () => nudge(0, -step),
			ArrowDown: () => nudge(0, step),
			'+': () => zoomBy(1.1),
			'=': () => zoomBy(1.1),
			'-': () => zoomBy(1 / 1.1),
			'0': () => (draft.zoom = 1),
		}[e.key]
		if (!handled || e.altKey || (e.metaKey && !e.key.startsWith('Arrow'))) return
		e.preventDefault()
		e.stopPropagation()
		handled()
	}
	const zoomKeys = (e: KeyboardEvent) => {
		const by = { ArrowRight: 1.05, ArrowUp: 1.05, ArrowLeft: 1 / 1.05, ArrowDown: 1 / 1.05 }[e.key]
		if (!by) return
		e.preventDefault()
		e.stopPropagation()
		draft.zoom = clampZoom(draft.zoom * by)
	}
	const focusEditor = (el: HTMLElement) => el.focus({ preventScroll: true })
</script>

{#snippet heights()}
	<DropdownMenu.Label>{heightLabel ?? `${label} height`}</DropdownMenu.Label>
	<DropdownMenu.RadioGroup value={choice} onValueChange={pick}>
		<DropdownMenu.RadioItem value="small" data-testid="{testid}-height-small">Small</DropdownMenu.RadioItem>
		<DropdownMenu.RadioItem value="medium" data-testid="{testid}-height-medium">Medium</DropdownMenu.RadioItem>
		<DropdownMenu.RadioItem value="fit" data-testid="{testid}-height-fit">Fit image</DropdownMenu.RadioItem>
		{#if typeof height?.size === 'number'}<DropdownMenu.RadioItem value="custom" data-testid="{testid}-height-custom">Custom</DropdownMenu.RadioItem>{/if}
	</DropdownMenu.RadioGroup>
	{#if choice === 'medium' || choice === 'custom'}
		<DropdownMenu.Separator />
		<DropdownMenu.CheckboxItem checked={!!height?.ratio} onCheckedChange={lockRatio} data-testid="{testid}-height-lock">Lock aspect ratio</DropdownMenu.CheckboxItem>
	{/if}
{/snippet}

{#if shown}
	<div
		bind:this={root}
		bind:clientHeight={shownH}
		class="parasol-cover {className}"
		data-height={dragH !== null ? 'custom' : choice}
		style:height={px !== null ? `${px}px` : undefined}
		style:aspect-ratio={fits && natural ? `${natural.width} / ${natural.height}` : ratio !== null ? String(ratio) : undefined}
		class:fits
		class:locked={ratio !== null}
		class:resizing={dragH !== null}
		class:editing
		class:busy={picking || showInfo}
		data-testid={testid}
		data-no-box-select
		data-no-marquee
		{@attach editing ? clickAway(save) : undefined}
		{@attach editable ? preloadPicker : undefined}>
		{#if failed === shown.src}<span class="parasol-cover-failed" data-testid="{testid}-failed"><ParasolIcon name="lucide:image-off" /></span>{:else}{#key shown.src}<img
			bind:this={img}
			class="parasol-cover-img"
			class:glide
			src={shown.src}
			alt={shown.title ?? ''}
			style={frameStyle(frame)}
			referrerpolicy="no-referrer"
			draggable="false"
			onload={(e) => measure(e.currentTarget as HTMLImageElement)}
			onerror={() => (failed = shown?.src ?? null)}
			data-testid="{testid}-img"
			{@attach lightbox()} />{/key}{/if}

		{#if editing}
			<!-- The editor: drag, click, wheel and keys (one focus stop); the bar below saves. -->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (an application region takes its own keys and pointer) -->
			<div
				class="parasol-cover-edit"
				role="application"
				tabindex="0"
				aria-roledescription="framing editor"
				aria-label="Reposition the {label.toLowerCase()}: drag to move it, click to set the anchor, + and − zoom, arrows move the focal point, Enter saves, Escape cancels"
				data-testid="{testid}-editor"
				onpointerdown={down}
				onpointermove={move}
				onpointerup={up}
				onpointercancel={up}
				onlostpointercapture={up}
				onkeydown={keys}
				{@attach (el) => {
					focusEditor(el)
					el.addEventListener('wheel', wheel, { passive: false })
					return () => el.removeEventListener('wheel', wheel)
				}}>
				<span class="parasol-cover-hint">Drag to move · Click to set anchor</span>
				<span class="parasol-cover-dot" class:glide style:--x={draft.focus[0]} style:--y={draft.focus[1]} aria-hidden="true"></span>
			</div>
			<div class="parasol-cover-tools" role="toolbar" aria-label="Reposition" data-testid="{testid}-tools">
				<span
					class="parasol-cover-zoom"
					role="slider"
					tabindex="0"
					aria-label="Zoom"
					aria-valuemin={MIN_ZOOM * 100}
					aria-valuemax={MAX_ZOOM * 100}
					aria-valuenow={pct}
					aria-valuetext="{pct}%"
					data-testid="{testid}-zoom"
					onkeydown={zoomKeys}
					{@attach scrub({ get: () => draft.zoom, set: (v) => ((glide = false), (draft.zoom = v)), min: MIN_ZOOM, max: MAX_ZOOM, step: 0.01, log: true, reset: 1 })}
					{@attach shellTooltip({ text: `Drag to zoom · ${modKey} for fine · double-click for 100%` })}>{pct}%</span>
				<span class="parasol-cover-sep" aria-hidden="true"></span>
				<button type="button" class="parasol-cover-btn" onclick={cancel} data-testid="{testid}-cancel">Cancel</button>
				<button type="button" class="parasol-cover-btn primary" onclick={save} data-testid="{testid}-save">Save</button>
			</div>
		{:else if editable && settled}
			<ActionBar {label} {actions} {more} menuEnd={sizing ? heights : undefined} data-testid="{testid}-bar" />
			{#if sizing}
				<!-- The bottom edge: drag for a height, a double-click for Medium. -->
				<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (a focusable separator is a splitter: it takes arrows and a drag) -->
				<div
					class="parasol-cover-resize"
					role="separator"
					tabindex="0"
					aria-orientation="horizontal"
					aria-label="{label} height"
					aria-valuemin={MIN_H}
					aria-valuenow={Math.round(shownH)}
					data-testid="{testid}-resize"
					onpointerdown={edgeDown}
					onpointermove={edgeMove}
					onpointerup={edgeUp}
					onpointercancel={edgeUp}
					onlostpointercapture={edgeUp}
					ondblclick={() => onheight?.({})}
					onkeydown={edgeKeys}
					{@attach shellTooltip({ text: 'Drag to resize · double-click for Medium' })}></div>
			{/if}
		{/if}
	</div>

	{#if showInfo && pic && settled}
		<PictureInfo picture={pic} {anchor} measured={measuredFor === pic.src ? (natural ?? undefined) : undefined} onclose={() => (showInfo = false)} data-testid="{testid}-info" />
	{/if}
{/if}

{#if editable}
	<Popover.Root bind:open={picking}>
		<Popover.Content
			customAnchor={anchor ?? pickerAnchor ?? root}
			align="end"
			class="parasol-cover-picker h-[min(30rem,70vh)] w-[min(32rem,calc(100vw-1rem))] p-0"
			trapFocus={false}
			sheet
			data-phone-sheet-size="full"
			aria-label="Change the {label.toLowerCase()}"
			bind:ref={pickerContent}
			focusFallback={() => home}
			data-testid="{testid}-picker"
			onInteractOutside={(e) => (e.target as Element | null)?.closest?.('.media-lightbox') && e.preventDefault()}
			onEscapeKeydown={(e) => document.querySelector('.media-lightbox.is-open') && e.preventDefault()}>
			{#if DrawnPicker}<DrawnPicker
				{sources}
				{label}
				chosen={pic?.src ?? null}
				onpick={(p) => {
					picking = false
					onchange?.(p)
				}}
				onupload={onupload &&
					((f) => {
						picking = false
						onupload(f)
					})}
				{metadata}
				{onaddsource}
				data-testid="{testid}-picker-body" />{:else}<BrowserWait code={picturePicker} bind:typed bind:caret bind:composing {label} data-testid="{testid}-picker-wait" />{/if}
		</Popover.Content>
	</Popover.Root>
{/if}

<style>
	.parasol-cover {
		position: relative;
		overflow: hidden;
		height: var(--parasol-cover-height, 12rem);
		background: var(--muted);
		&[data-height='small'] {
			height: calc(var(--parasol-space-12) * 1.25);
		}
		&.fits {
			height: auto;
			max-height: 80vh;
		}
		/* Lock aspect ratio: the shape holds as the width changes, between Small and most of the window. */
		&.locked {
			height: auto;
			min-height: calc(var(--parasol-space-12) * 1.25);
			max-height: 80vh;
		}
		/* The editor's dot places themselves in the cover's own units. */
		container-type: size;
	}
	/* A picture that didn't load: Media's placeholder (the image-off icon) on the cover's fill. */
	.parasol-cover-failed {
		display: grid;
		place-items: center;
		width: 100%;
		height: 100%;
		min-height: 6rem;
		color: var(--disabled-foreground);
		& :global(svg) {
			width: 3rem;
			height: 3rem;
		}
	}
	.parasol-cover-img {
		display: block;
		width: 100%;
		height: 100%;
		user-select: none;
		/* A click's glide: the focal point and the zoom's centre ease together, so the picture slides. */
		&.glide {
			transition:
				object-position var(--parasol-duration-slow, 0.3s) var(--parasol-ease-standard, ease-out),
				transform-origin var(--parasol-duration-slow, 0.3s) var(--parasol-ease-standard, ease-out);
		}
	}
	/* The bar stays while the picker or Info is open from it. */
	.parasol-cover.busy > :global(.parasol-action-bar) {
		opacity: 1;
	}
	/* The bottom edge: a resize cursor, and a grip that shows while it's pointed at or dragged. */
	.parasol-cover-resize {
		position: absolute;
		right: 0;
		bottom: 0;
		left: 0;
		z-index: 2;
		height: var(--parasol-space-2);
		cursor: ns-resize;
		touch-action: none;
		outline: none;
		&::after {
			content: '';
			position: absolute;
			bottom: 3px;
			left: 50%;
			width: var(--parasol-space-8);
			height: 4px;
			border-radius: 2px;
			background: color-mix(in oklch, var(--parasol-media-white) 85%, transparent);
			box-shadow: var(--parasol-elevation-popover);
			translate: -50% 0;
			opacity: 0;
			transition: opacity var(--parasol-duration-fast, 0.12s);
		}
		&:hover::after,
		&:focus-visible::after,
		.resizing > &::after {
			opacity: 1;
		}
		&:focus-visible::after {
			outline: var(--parasol-focus-ring-width) solid var(--parasol-focus-ring-color);
			outline-offset: 1px;
		}
	}
	.parasol-cover-edit {
		position: absolute;
		inset: 0;
		cursor: move;
		touch-action: none;
		outline: none;
		&:focus-visible {
			box-shadow: inset 0 0 0 var(--parasol-focus-ring-width) var(--parasol-focus-ring-color);
		}
	}
	.parasol-cover-hint {
		position: absolute;
		top: var(--parasol-space-2);
		left: var(--parasol-space-2);
		padding: 2px var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		background: color-mix(in oklch, var(--parasol-media-black) 55%, transparent);
		color: var(--parasol-media-white);
		font-size: var(--parasol-type-label);
		pointer-events: none;
	}
	/* The focal point: where it sits in the frame is where it sits in the picture (--x, --y: 0..1). */
	.parasol-cover-dot {
		position: absolute;
		top: -0.5rem;
		left: -0.5rem;
		width: 1rem;
		height: 1rem;
		border: 2px solid var(--parasol-media-white);
		border-radius: 50%;
		background: color-mix(in oklch, var(--primary) 70%, transparent);
		box-shadow: var(--parasol-elevation-popover);
		translate: calc(var(--x) * 100cqw) calc(var(--y) * 100cqh);
		pointer-events: none;
		&.glide {
			transition: translate var(--parasol-duration-slow, 0.3s) var(--parasol-ease-standard, ease-out);
		}
	}
	/* The editor's bar: the ActionBar's look, on the bottom right. */
	.parasol-cover-tools {
		position: absolute;
		right: var(--parasol-space-2);
		bottom: var(--parasol-space-2);
		z-index: 3;
		display: flex;
		align-items: center;
		gap: 1px;
		padding: 2px;
		border: 1px solid var(--border);
		border-radius: var(--parasol-radius-8);
		background: var(--popover);
		color: var(--popover-foreground);
		box-shadow: var(--parasol-elevation-popover);
		font-size: var(--parasol-type-label);
	}
	.parasol-cover-zoom {
		min-width: 3rem;
		height: 1.5rem;
		padding: 0 var(--parasol-space-1-5);
		border-radius: var(--parasol-radius-6);
		color: var(--muted-foreground);
		font-variant-numeric: tabular-nums;
		line-height: 1.5rem;
		text-align: center;
		user-select: none;
		@media (hover: hover) {
			&:hover {
				background: var(--parasol-tint-hover);
				color: var(--foreground);
			}
		}
	}
	.parasol-cover-sep {
		align-self: stretch;
		width: 1px;
		margin: 3px 2px;
		background: var(--border);
	}
	.parasol-cover-btn {
		height: 1.5rem;
		padding: 0 var(--parasol-space-2);
		border-radius: var(--parasol-radius-6);
		color: var(--muted-foreground);
		cursor: pointer;
		@media (hover: hover) {
			&:hover {
				background: var(--parasol-tint-hover);
				color: var(--foreground);
			}
		}
		&.primary {
			background: var(--primary-solid, var(--primary));
			color: var(--primary-solid-foreground, var(--primary-foreground));
			@media (hover: hover) {
				&:hover {
					background: var(--primary-solid-hover, var(--primary));
				}
			}
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.parasol-cover-img.glide,
		.parasol-cover-dot.glide {
			transition: none;
		}
	}
</style>
