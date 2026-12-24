/**
 * The lightbox: an image over the whole window, zoomed from where it sat on the page. Wheel or
 * pinch zooms at the pointer (two fingers, where they are), drag pans, a swipe down closes it on touch, the bar at the bottom zooms, fits, copies, downloads
 * and copies the link; Esc or a click outside closes it. Plain DOM (no Svelte), so an editor's
 * node view or any click handler can open it:
 *
 *   import { openLightbox } from '@parasolui/ui/lightbox'
 *   openLightbox(imgElement)            // zooms from the image
 *   openLightbox({ src, alt })          // or from nothing
 *
 * Its styles load with it.
 */
import { LIGHTBOX_ICONS, type LightboxIconName } from './icons'
import { downloadName, rasterToPng, readPicture } from '../picture/files'
import './lightbox.css'
import { appHref } from '../components/value/fit'
import { addBackLayer, historyOwned } from '../back-layers'
import { below, BREAKPOINTS } from '@parasolui/tokens/viewport'
import { motionReduced } from '../motion/reduced'
import { focusFromKeyboard, watchFocusKeys } from '../restore-focus'
import { TOOLTIP_COLLISION_PADDING, TOOLTIP_DELAY_MS, TOOLTIP_SKIP_DELAY_MS } from '../components/tooltip/tooltip.variants'

type AppIconName = LightboxIconName
/** One of the lightbox's icons as an SVG string (this is plain DOM: it can't mount ParasolIcon). */
function iconSvg(name: AppIconName, { size }: { size: number }): string {
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${LIGHTBOX_ICONS[name]}</svg>`
}

export interface LightboxImageData {
	src: string;
	alt?: string | null;
	sourceRect?: { left: number; top: number; width: number; height: number } | DOMRect | null;
	/** Side panel only. Remeasured when the lightbox opens. */
	sourceElement?: HTMLImageElement | null;
	/** Shown instead when `src` doesn't load (the reader's linked larger image). */
	fallbackSrc?: string | null;
	/** Referrer policy for loading the image (the reader loads images with no referrer). */
	referrerPolicy?: ReferrerPolicy;
	/**
	 * A clip to play instead of the picture: `src` is then its poster, which zooms from the card and
	 * stays until the clip's first frame. The clip plays with the browser's controls; zoom and pan are off.
	 */
	video?: string | null;
}

export interface MediaLightbox {
	open(image: LightboxImageData): void;
	close(forceImmediate?: boolean): void;
	destroy(): void;
}

const CLOSE_ICON_SVG = iconSvg('lucide:x', { size: 18 });
const icon16 = (name: AppIconName): string => iconSvg(name, { size: 16 })
const ZOOM_IN_ICON_SVG = icon16('lucide:plus')
const ZOOM_OUT_ICON_SVG = icon16('lucide:minus')
const FIT_ICON_SVG = icon16('lucide:expand')
const ACTUAL_SIZE_ICON_SVG = icon16('lucide:maximize')
const COPY_ICON_SVG = icon16('lucide:copy')
const DOWNLOAD_ICON_SVG = icon16('lucide:download')
const LINK_ICON_SVG = icon16('lucide:link')
// The toolbar's tooltips copy the kit tooltip (packages/ui/src/components/tooltip) in plain DOM, because
// the lightbox also runs where no Svelte app is mounted (the page lightbox's shadow root, the reader).
let tooltipIdSeq = 0
const ZOOM_BUTTON_STEP = 1.15;
const WHEEL_ZOOM_SENSITIVITY = 0.00125;
const MAX_SCALE = 8;
const PAN_KEYBOARD_STEP_PX = 48;
const EPSILON = 0.0001;
const OPEN_ZOOM_ANIMATION_MS = 260;
const CLOSE_ZOOM_ANIMATION_MS = 220;

/** The longest of a computed `transition-duration` list ("0.12s, 0s"), in ms. */
export function transitionMs(duration: string | null | undefined): number {
	if (!duration) return 0;
	return Math.max(0, ...duration.split(',').map((d) => {
		const n = parseFloat(d) || 0;
		return /ms\s*$/.test(d) ? n : n * 1000;
	}));
}

interface PanState {
	pointerId: number;
	startClientX: number;
	startClientY: number;
	startOffsetX: number;
	startOffsetY: number;
}

/** Two fingers on the picture: the point of it under their middle stays there. */
interface PinchState {
	startGap: number;
	startScale: number;
	imageX: number;
	imageY: number;
}

/** One finger on a picture that fits: dragged down, it takes the picture with it. */
interface SwipeState {
	pointerId: number;
	startClientX: number;
	startClientY: number;
	startOffsetX: number;
	startOffsetY: number;
	/** How far down it has gone, once it is a swipe and not a tap or a stroke sideways. */
	by: number;
	/** px per ms, as it last moved. */
	speed: number;
	movedAt: number;
}

/** How far a finger moves before it is a swipe. */
const SWIPE_SLOP_PX = 8;
/** Let go this far down, or this fast, the picture closes; else it goes back. */
const SWIPE_CLOSE_PX = 110;
const SWIPE_CLOSE_SPEED = 0.5;
/** A flick shorter than this is a slip. */
const SWIPE_FLICK_PX = 24;

interface FitBounds {
	left: number;
	top: number;
	right: number;
	bottom: number;
	width: number;
	height: number;
}

interface ImagePreloadResult {
	width: number;
	height: number;
}

function clamp(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(max, value));
}

function elementIsDark(el: Element | null | undefined): boolean {
	return !!el && (el.classList.contains('dark-mode') || el.classList.contains('dark'));
}

/** The extension's theme, including when this lightbox is on the page outside the popup. */
function extensionIsDark(doc: Document): boolean {
	if (elementIsDark(doc.documentElement) || elementIsDark(doc.body)) return true;
	const frame = doc.getElementById('parasol-host-iframe');
	if (!(frame instanceof HTMLIFrameElement)) return false;
	try {
		return elementIsDark(frame.contentDocument?.documentElement);
	} catch {
		return false;
	}
}

function shareableImageUrl(src: string): string | null {
	if (!/^https?:\/\//i.test(src)) return null;
	return src;
}

/**
 * Hide document scrolling without a layout jump or a leftover track.
 * A classic scrollbar takes real width. Removing it lets the page grow,
 * so right-aligned fixed UI (the popup) slides. Some pages keep that
 * space with `scrollbar-gutter: stable`, which stays reserved (and blank)
 * after overflow is hidden and keeps fixed overlays off it, so the gutter
 * is set to `auto` too. Compensate only when a fixed edge actually moves.
 * Overlay scrollbars and short pages do not move it.
 */
export function lockDocumentScroll(doc: Document): () => void {
	const root = doc.documentElement;
	const view = doc.defaultView;
	if (!view) return hideDocumentScroll(doc);
	const rtl = view.getComputedStyle(root).direction === 'rtl';
	const padProp = rtl ? 'padding-left' : 'padding-right';
	const edgeProp = rtl ? 'left' : 'right';
	const previousPad = root.style.getPropertyValue(padProp);
	const previousPadPriority = root.style.getPropertyPriority(padProp);
	const shift = releasedScrollbarSpace(doc, edgeProp);
	const anchored = shift > 0.5 ? viewportAnchoredElements(doc) : [];
	const restoreScroll = hideDocumentScroll(doc);
	let releaseEdges = () => {};
	if (shift > 0.5) {
		const computedPad = parseFloat(view.getComputedStyle(root).getPropertyValue(padProp)) || 0;
		// `!important` beats a page rule that pins the root's padding.
		root.style.setProperty(padProp, `${computedPad + shift}px`, 'important');
		releaseEdges = holdFixedEdges(view, anchored, shift, edgeProp);
	}
	return () => {
		releaseEdges();
		restoreScroll();
		root.style.setProperty(padProp, previousPad, previousPadPriority);
	};
}

/**
 * Hide the viewport's scrollbar; returns a function that puts the page's own
 * inline values back. `!important` on the gutter beats a page stylesheet rule.
 * Pages that scroll through `body { overflow-y: scroll }` (YouTube) pass that
 * value up to the viewport only while the root's overflow is `visible`. Hiding
 * the root's overflow stops that, and the body then draws its own scrollbar
 * inside the padded page, so the body is hidden too.
 */
function hideDocumentScroll(doc: Document): () => void {
	const root = doc.documentElement;
	const targets = [root];
	const body = doc.body;
	const view = doc.defaultView;
	if (body && view) {
		const rootStyle = view.getComputedStyle(root);
		const bodyStyle = view.getComputedStyle(body);
		const rootVisible = rootStyle.overflowX === 'visible' && rootStyle.overflowY === 'visible';
		const bodyScrolls = bodyStyle.overflowX !== 'visible' || bodyStyle.overflowY !== 'visible';
		if (rootVisible && bodyScrolls) targets.push(body);
	}
	const restores = targets.map((el) => {
		const saved = ['overflow', 'scrollbar-gutter'].map(
			(prop) => [prop, el.style.getPropertyValue(prop), el.style.getPropertyPriority(prop)] as const,
		);
		el.style.setProperty('overflow', 'hidden', el === root ? '' : 'important');
		el.style.setProperty('scrollbar-gutter', 'auto', 'important');
		return () => {
			for (const [prop, value, priority] of saved) el.style.setProperty(prop, value, priority);
		};
	});
	return () => {
		for (const restore of restores) restore();
	};
}

/** How far a viewport-fixed edge moves once scrolling is hidden. */
function releasedScrollbarSpace(doc: Document, edge: 'left' | 'right'): number {
	const view = doc.defaultView;
	const parent = doc.body ?? doc.documentElement;
	if (!view) return 0;
	const probe = doc.createElement('div');
	probe.setAttribute('data-parasol-scroll-probe', '');
	probe.style.cssText = `position:fixed;top:0;${edge}:0;width:0;height:0;pointer-events:none;visibility:hidden`;
	parent.appendChild(probe);
	const before = probe.getBoundingClientRect()[edge];
	const restore = hideDocumentScroll(doc);
	const after = probe.getBoundingClientRect()[edge];
	restore();
	probe.remove();
	return edge === 'left' ? before - after : after - before;
}

function isLightboxShell(el: HTMLElement): boolean {
	if (el.id === 'parasol-host-page-lightbox') return true;
	if (el.classList.contains('media-lightbox')) return true;
	return !!el.closest('.media-lightbox, #parasol-host-page-lightbox');
}

function createsFixedContainingBlock(style: CSSStyleDeclaration): boolean {
	if (style.transform && style.transform !== 'none') return true;
	if (style.perspective && style.perspective !== 'none') return true;
	if (style.filter && style.filter !== 'none') return true;
	return (style.willChange || '')
		.split(',')
		.some((part) => part.trim() === 'transform');
}

/**
 * Fixed elements hang off the viewport; absolute ones with no positioned
 * ancestor below the root hang off the initial containing block (YouTube's
 * `ytd-app`). Both widen when the scrollbar goes, whatever the root's padding.
 */
function anchoredToViewport(el: HTMLElement, view: Window, fixed: boolean): boolean {
	const root = el.ownerDocument.documentElement;
	let parent = el.parentElement;
	while (parent) {
		const style = view.getComputedStyle(parent);
		if (createsFixedContainingBlock(style)) return false;
		if (!fixed && parent !== root && style.position !== 'static') return false;
		parent = parent.parentElement;
	}
	return true;
}

type AnchoredElement = { node: HTMLElement; width: number };

/** Positioned elements laid out against the viewport, with their width before the lock. */
function viewportAnchoredElements(doc: Document): AnchoredElement[] {
	const view = doc.defaultView;
	if (!view) return [];
	const found: AnchoredElement[] = [];
	for (const node of doc.documentElement.querySelectorAll<HTMLElement>('*')) {
		if (isLightboxShell(node)) continue;
		const position = view.getComputedStyle(node).position;
		const fixed = position === 'fixed';
		if (!fixed && position !== 'absolute') continue;
		if (!anchoredToViewport(node, view, fixed)) continue;
		found.push({ node, width: node.getBoundingClientRect().width });
	}
	return found;
}

/**
 * Keep viewport-anchored UI where it was once the scrollbar's space is freed:
 * an inset edge moves in by the gap, and a box sized from the viewport
 * (`width: 100%` on YouTube's fixed masthead) keeps its old width.
 */
function holdFixedEdges(
	view: Window,
	anchored: AnchoredElement[],
	gap: number,
	edge: 'left' | 'right',
): () => void {
	const restores: Array<() => void> = [];
	const insets: Array<[HTMLElement, number]> = [];
	for (const { node } of anchored) {
		const current = parseFloat(view.getComputedStyle(node)[edge]);
		if (Number.isFinite(current)) insets.push([node, current]);
	}
	for (const [node, current] of insets) {
		const previous = node.style[edge];
		node.style[edge] = `${current + gap}px`;
		restores.push(() => {
			node.style[edge] = previous;
		});
	}
	// Read every width, then write, so the page lays out once.
	const widths: Array<[HTMLElement, number]> = [];
	for (const { node, width } of anchored) {
		const grown = node.getBoundingClientRect().width - width;
		if (grown > 0.5) widths.push([node, parseFloat(view.getComputedStyle(node).width) - grown]);
	}
	for (const [node, width] of widths) {
		const previous = node.style.width;
		node.style.width = `${width}px`;
		restores.push(() => {
			node.style.width = previous;
		});
	}
	return () => {
		for (const restore of restores) restore();
	};
}

class DomMediaLightbox implements MediaLightbox {
	private readonly ownerDocument: Document;
	private root: HTMLDivElement;
	private contentEl: HTMLDivElement;
	private viewportEl: HTMLDivElement;
	private imageEl: HTMLImageElement;
	/** The clip playing, when the lightbox was opened with one (`video`). */
	private videoEl: HTMLVideoElement | null = null;
	private toolbarEl: HTMLDivElement;
	private zoomReadoutEl: HTMLSpanElement;
	private fitBtn: HTMLButtonElement;
	private fullSizeBtn: HTMLButtonElement;
	private zoomOutBtn: HTMLButtonElement;
	private zoomInBtn: HTMLButtonElement;
	private copyBtn: HTMLButtonElement;
	private downloadBtn: HTMLButtonElement;
	private copyUrlBtn: HTMLButtonElement;
	private tooltipEl: HTMLDivElement;
	private tooltipTextEl: HTMLSpanElement;
	private tooltipArrowEl: HTMLDivElement;
	private tooltipTimer: number | null = null;
	private tooltipTrigger: HTMLElement | null = null;
	private tooltipClosedAt = 0;
	private imageUrl = '';
	private copyUrl: string | null = null;
	private isOpen = false;
	/** Takes its history entry off (addBackLayer). */
	private leaveHistory: (() => void) | undefined;
	private scrollUnlock: (() => void) | null = null;
	private restoreFocusedEl: HTMLElement | null = null;
	private panState: PanState | null = null;
	/** The fingers on the picture, by pointer. */
	private readonly fingers = new Map<number, { x: number; y: number }>();
	private pinchState: PinchState | null = null;
	private swipeState: SwipeState | null = null;
	private naturalWidth = 0;
	private naturalHeight = 0;
	private fitScale = 1;
	private scale = 1;
	private offsetX = 0;
	private offsetY = 0;
	private readonly maxScale = MAX_SCALE;
	private resizeRafId = 0;
	private suppressBackdropClick = false;
	private openRequestVersion = 0;
	private closeTimerId: number | null = null;
	private isClosing = false;
	private lastSourceRect: { left: number; top: number; width: number; height: number } | null = null;
	private readonly mountParent: ParentNode;
	/** In a page's box (an attachment's page), not over the window: see {@link LightboxHooks.inline}. */
	private readonly inline: boolean;
	private resizeObserver: ResizeObserver | null = null;
	private readonly onOpened?: () => void;
	private readonly onClosed?: () => void;
	private readonly onImageLoad = (): void => {
		if (!this.isOpen) return;
		if (this.naturalWidth > 0 && this.naturalHeight > 0) return;
		this.naturalWidth = this.imageEl.naturalWidth || 0;
		this.naturalHeight = this.imageEl.naturalHeight || 0;
	};
	private readonly onWindowResize = (): void => {
		if (!this.isOpen) return;
		if (this.naturalWidth <= 0 || this.naturalHeight <= 0) return;
		const previousFitScale = this.fitScale;
		this.recomputeFitScale();
		if (Math.abs(this.scale - previousFitScale) <= EPSILON) {
			this.setScaleAndCenter(this.fitScale, false);
			return;
		}
		if (this.scale < this.minZoomScale()) {
			this.setScaleAndCenter(this.minZoomScale(), false);
			return;
		}
		this.clampOffsets();
		this.scheduleRender();
	};
	private readonly onRootClick = (event: MouseEvent): void => {
		if (this.isClosing) return;
		if (this.suppressBackdropClick) {
			this.suppressBackdropClick = false;
			return;
		}
		const target = event.target;
		if (target === this.root || target === this.contentEl || target === this.viewportEl) {
			this.close();
		}
	};
	private readonly onKeyDown = (event: KeyboardEvent): void => {
		if (!this.isOpen) return;
		// In a page, Escape and Tab are the page's: there is nothing to close, and focus moves on.
		if (this.inline && (event.key === 'Escape' || event.key === 'Tab')) return;
		if (event.key === 'Escape') {
			event.preventDefault();
			event.stopPropagation();
			this.hideTooltip();
			this.close(false);
			return;
		}
		if (event.key === 'Tab' && !event.metaKey && !event.ctrlKey && !event.altKey) {
			// Tab cycles among the close and toolbar buttons; it never reaches the page behind (CE-20).
			const buttons = Array.from(this.root.querySelectorAll<HTMLElement>('button:not([disabled])'));
			const first = buttons[0];
			const last = buttons[buttons.length - 1];
			const active = this.ownerDocument.activeElement;
			if (!first || !last) {
				event.preventDefault();
				this.root.focus({ preventScroll: true });
			} else if (!(active instanceof HTMLElement) || !this.root.contains(active) || active === this.root) {
				event.preventDefault();
				(event.shiftKey ? last : first).focus({ preventScroll: true });
			} else if (event.shiftKey && active === first) {
				event.preventDefault();
				last.focus({ preventScroll: true });
			} else if (!event.shiftKey && active === last) {
				event.preventDefault();
				first.focus({ preventScroll: true });
			}
			return;
		}
		// A clip's keys are its player's (Space, the arrows to seek).
		if (this.videoEl) return;
		const isZoomInKey = event.key === '+' || event.key === '=';
		const isZoomOutKey = event.key === '-' || event.key === '_';
		const hasModifier = event.metaKey || event.ctrlKey || event.altKey;
		if (!hasModifier && isZoomInKey) {
			event.preventDefault();
			this.zoomByStep(true, true);
			return;
		}
		if (!hasModifier && isZoomOutKey) {
			event.preventDefault();
			this.zoomByStep(false, true);
			return;
		}
		if (!hasModifier && event.key === '0') {
			event.preventDefault();
			this.setScaleAndCenter(this.fitScale, true);
			return;
		}
		if (!hasModifier && event.key === '1') {
			event.preventDefault();
			this.setScaleAndCenter(1, true);
			return;
		}
		if (event.key === 'ArrowLeft') {
			event.preventDefault();
			this.panBy(PAN_KEYBOARD_STEP_PX, 0);
			return;
		}
		if (event.key === 'ArrowRight') {
			event.preventDefault();
			this.panBy(-PAN_KEYBOARD_STEP_PX, 0);
			return;
		}
		if (event.key === 'ArrowUp') {
			event.preventDefault();
			this.panBy(0, PAN_KEYBOARD_STEP_PX);
			return;
		}
		if (event.key === 'ArrowDown') {
			event.preventDefault();
			this.panBy(0, -PAN_KEYBOARD_STEP_PX);
		}
	};
	private readonly onViewportWheel = (event: WheelEvent): void => {
		if (!this.isOpen || this.videoEl || this.naturalWidth <= 0 || this.naturalHeight <= 0) return;
		event.preventDefault();
		this.setZoomAnimating(false);
		const rect = this.viewportEl.getBoundingClientRect();
		const anchorX = event.clientX - rect.left;
		const anchorY = event.clientY - rect.top;
		const normalizedDeltaY = this.normalizeWheelDeltaY(event);
		const factor = Math.exp(-normalizedDeltaY * WHEEL_ZOOM_SENSITIVITY);
		const targetScale = clamp(this.scale * factor, this.minZoomScale(), this.maxZoomScale());
		this.zoomAtPoint(targetScale, anchorX, anchorY, false);
	};
	private readonly onViewportDoubleClick = (event: MouseEvent): void => {
		if (!this.isOpen || this.videoEl || this.naturalWidth <= 0 || this.naturalHeight <= 0) return;
		event.preventDefault();
		const rect = this.viewportEl.getBoundingClientRect();
		const anchorX = event.clientX - rect.left;
		const anchorY = event.clientY - rect.top;
		const atFitScale = Math.abs(this.scale - this.fitScale) <= EPSILON;
		if (atFitScale) {
			this.zoomAtPoint(1, anchorX, anchorY, true);
			return;
		}
		this.setScaleAndCenter(this.fitScale, true);
	};
	private readonly onViewportPointerDown = (event: PointerEvent): void => {
		if (this.videoEl || this.isClosing || event.button !== 0) return;
		if (event.pointerType === 'touch') {
			this.fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
			if (this.fingers.size === 1) this.suppressBackdropClick = false;
			else this.startPinch();
			if (this.fingers.size > 1) return;
			if (!this.canPan()) {
				this.startSwipe(event);
				return;
			}
		}
		if (!this.canPan()) return;
		event.preventDefault();
		this.suppressBackdropClick = false;
		this.startPan(event.pointerId, event.clientX, event.clientY);
	};
	private startPan(pointerId: number, clientX: number, clientY: number): void {
		this.setZoomAnimating(false);
		this.panState = {
			pointerId,
			startClientX: clientX,
			startClientY: clientY,
			startOffsetX: this.offsetX,
			startOffsetY: this.offsetY,
		};
		this.viewportEl.classList.add('is-panning');
		this.viewportEl.setPointerCapture(pointerId);
	}
	/** The first two fingers: how far apart they are, and their middle in the viewport. */
	private pinchNow(): { gap: number; x: number; y: number } | null {
		const [a, b] = [...this.fingers.values()];
		if (!a || !b) return null;
		const rect = this.viewportEl.getBoundingClientRect();
		return { gap: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2 - rect.left, y: (a.y + b.y) / 2 - rect.top };
	}
	private startPinch(): void {
		if (this.naturalWidth <= 0 || this.naturalHeight <= 0) return;
		const now = this.pinchNow();
		if (!now) return;
		this.panState = null;
		this.viewportEl.classList.remove('is-panning');
		this.endSwipe();
		this.setZoomAnimating(false);
		// Letting go of a pinch is no click beside the picture.
		this.suppressBackdropClick = true;
		for (const id of this.fingers.keys()) this.viewportEl.setPointerCapture(id);
		this.pinchState = { startGap: now.gap, startScale: this.scale, imageX: (now.x - this.offsetX) / this.scale, imageY: (now.y - this.offsetY) / this.scale };
	}
	private movePinch(pinch: PinchState): void {
		const now = this.pinchNow();
		if (!now) return;
		this.scale = clamp((pinch.startScale * now.gap) / pinch.startGap, this.minZoomScale(), this.maxZoomScale());
		this.offsetX = now.x - pinch.imageX * this.scale;
		this.offsetY = now.y - pinch.imageY * this.scale;
		this.clampOffsets();
		this.scheduleRender();
	}
	private startSwipe(event: PointerEvent): void {
		// In a page's box there is nothing to close.
		if (this.inline) return;
		this.swipeState = {
			pointerId: event.pointerId,
			startClientX: event.clientX,
			startClientY: event.clientY,
			startOffsetX: this.offsetX,
			startOffsetY: this.offsetY,
			by: 0,
			speed: 0,
			movedAt: event.timeStamp,
		};
		this.viewportEl.setPointerCapture(event.pointerId);
	}
	private moveSwipe(swipe: SwipeState, event: PointerEvent): void {
		const deltaX = event.clientX - swipe.startClientX;
		const deltaY = event.clientY - swipe.startClientY;
		if (swipe.by === 0) {
			if (Math.hypot(deltaX, deltaY) < SWIPE_SLOP_PX) return;
			this.suppressBackdropClick = true;
			if (deltaY <= Math.abs(deltaX)) {
				this.swipeState = null;
				return;
			}
			this.setZoomAnimating(false);
		}
		const by = Math.max(1, deltaY);
		const time = event.timeStamp - swipe.movedAt;
		if (time > 0) swipe.speed = (by - swipe.by) / time;
		swipe.movedAt = event.timeStamp;
		swipe.by = by;
		this.offsetX = swipe.startOffsetX + deltaX;
		this.offsetY = swipe.startOffsetY + by;
		// The page shows through more the further it goes.
		this.root.style.setProperty('--media-lightbox-away', `${Math.min(60, Math.round((by / this.getViewportSize().height) * 120))}%`);
		this.scheduleRender();
	}
	/** The finger is up: closes the picture (`true`), or puts it back where it was. */
	private endSwipe(event?: PointerEvent): void {
		const swipe = this.swipeState;
		this.swipeState = null;
		if (!swipe || swipe.by === 0) return;
		// A finger that stopped before it let go isn't flicking.
		const speed = event && event.timeStamp - swipe.movedAt < 100 ? swipe.speed : 0;
		if (event?.type === 'pointerup' && (swipe.by > SWIPE_CLOSE_PX || (swipe.by > SWIPE_FLICK_PX && speed > SWIPE_CLOSE_SPEED))) {
			if (this.shouldAnimateClose()) this.close();
			else this.runCloseFade();
			return;
		}
		this.root.style.removeProperty('--media-lightbox-away');
		this.setScaleAndCenter(this.scale, true);
	}
	private readonly onViewportPointerMove = (event: PointerEvent): void => {
		if (this.fingers.has(event.pointerId)) this.fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
		if (this.pinchState) return this.movePinch(this.pinchState);
		if (this.swipeState?.pointerId === event.pointerId) return this.moveSwipe(this.swipeState, event);
		if (!this.panState || this.panState.pointerId !== event.pointerId) return;
		const deltaX = event.clientX - this.panState.startClientX;
		const deltaY = event.clientY - this.panState.startClientY;
		if (Math.abs(deltaX) > 2 || Math.abs(deltaY) > 2) {
			this.suppressBackdropClick = true;
		}
		this.offsetX = this.panState.startOffsetX + deltaX;
		this.offsetY = this.panState.startOffsetY + deltaY;
		this.clampOffsets();
		this.scheduleRender();
	};
	private readonly onWindowMessage = (event: MessageEvent): void => {
		if (!this.isOpen || this.isClosing) return;
		if (event.data?.type !== 'LIGHTBOX_ESCAPE') return;
		this.close(false);
	};
	private readonly onViewportPointerUp = (event: PointerEvent): void => {
		this.fingers.delete(event.pointerId);
		if (this.pinchState) {
			// One finger left goes on as a drag; two still down (a third lifted) go on pinching.
			this.pinchState = null;
			if (this.isClosing) return;
			if (this.fingers.size > 1) return this.startPinch();
			const [left] = this.fingers;
			if (left && this.canPan()) this.startPan(left[0], left[1].x, left[1].y);
			return;
		}
		if (this.swipeState?.pointerId === event.pointerId) return this.endSwipe(event);
		if (!this.panState || this.panState.pointerId !== event.pointerId) return;
		this.panState = null;
		this.viewportEl.classList.remove('is-panning');
	};

	constructor(
		ownerDocument: Document,
		mountParent: ParentNode = ownerDocument.documentElement,
		hooks?: LightboxHooks,
	) {
		this.ownerDocument = ownerDocument;
		this.mountParent = mountParent;
		this.inline = !!hooks?.inline;
		this.onOpened = hooks?.onOpened;
		this.onClosed = hooks?.onClosed;
		this.root = this.ownerDocument.createElement('div');
		this.root.className = 'media-lightbox';
		// A press in it is its own: a popover it opened over (a picker's Look closer) stays open (click-away.ts).
		this.root.setAttribute('data-parasol-click-through', '');
		this.root.setAttribute('role', this.inline ? 'group' : 'dialog');
		if (!this.inline) this.root.setAttribute('aria-modal', 'true');
		this.root.setAttribute('aria-label', this.inline ? 'Image' : 'Image preview');
		if (this.inline) this.root.classList.add('is-inline');
		this.root.tabIndex = -1;
		this.root.hidden = true;

		this.contentEl = this.ownerDocument.createElement('div');
		this.contentEl.className = 'media-lightbox-content';

		this.viewportEl = this.ownerDocument.createElement('div');
		this.viewportEl.className = 'media-lightbox-viewport';
		this.viewportEl.addEventListener('wheel', this.onViewportWheel, { passive: false });
		this.viewportEl.addEventListener('dblclick', this.onViewportDoubleClick);
		this.viewportEl.addEventListener('pointerdown', this.onViewportPointerDown);
		this.viewportEl.addEventListener('pointermove', this.onViewportPointerMove);
		this.viewportEl.addEventListener('pointerup', this.onViewportPointerUp);
		this.viewportEl.addEventListener('pointercancel', this.onViewportPointerUp);

		this.imageEl = this.ownerDocument.createElement('img');
		this.imageEl.className = 'media-lightbox-image';
		this.imageEl.alt = '';
		this.imageEl.draggable = false;
		this.imageEl.addEventListener('load', this.onImageLoad);
		this.viewportEl.appendChild(this.imageEl);
		this.contentEl.appendChild(this.viewportEl);

		const closeButton = this.ownerDocument.createElement('button');
		closeButton.type = 'button';
		closeButton.className = 'media-lightbox-close-btn';
		closeButton.setAttribute('aria-label', 'Close image preview');
		closeButton.innerHTML = CLOSE_ICON_SVG;
		closeButton.addEventListener('click', () => this.close());
		if (!this.inline) this.contentEl.appendChild(closeButton);

		this.toolbarEl = this.ownerDocument.createElement('div');
		this.toolbarEl.className = 'media-lightbox-toolbar';
		this.zoomOutBtn = this.createToolbarButton(
			ZOOM_OUT_ICON_SVG,
			'Zoom out',
			() => this.zoomByStep(false, true),
		);
		this.zoomInBtn = this.createToolbarButton(
			ZOOM_IN_ICON_SVG,
			'Zoom in',
			() => this.zoomByStep(true, true),
		);
		this.zoomReadoutEl = this.ownerDocument.createElement('span');
		this.zoomReadoutEl.className = 'media-lightbox-zoom-readout';
		this.zoomReadoutEl.textContent = '100%';
		this.fullSizeBtn = this.createToolbarButton(
			ACTUAL_SIZE_ICON_SVG,
			'Actual size',
			() => this.setScaleAndCenter(1, true),
		);
		this.fitBtn = this.createToolbarButton(
			FIT_ICON_SVG,
			'Fit to screen',
			() => this.setScaleAndCenter(this.fitScale, true),
		);
		const toolbarSep = this.ownerDocument.createElement('span');
		toolbarSep.className = 'media-lightbox-toolbar-sep';
		toolbarSep.setAttribute('aria-hidden', 'true');
		this.copyBtn = this.createToolbarButton(COPY_ICON_SVG, 'Copy', () => {
			void this.copyCurrentImage();
		});
		this.downloadBtn = this.createToolbarButton(DOWNLOAD_ICON_SVG, 'Download', () => {
			void this.downloadCurrentImage();
		});
		this.copyUrlBtn = this.createToolbarButton(LINK_ICON_SVG, 'Copy URL', () => {
			void this.copyCurrentUrl();
		});
		this.toolbarEl.append(
			this.zoomOutBtn,
			this.zoomInBtn,
			this.zoomReadoutEl,
			this.fullSizeBtn,
			this.fitBtn,
			toolbarSep,
			this.copyBtn,
			this.downloadBtn,
			this.copyUrlBtn,
		);
		this.contentEl.appendChild(this.toolbarEl);
		// The kit's tooltip attributes, so the theme's [data-slot][data-parasol-tooltip] tokens (and the
		// Design knobs) apply where kit.css is loaded; mediaLightbox.css has fallbacks.
		this.tooltipEl = this.ownerDocument.createElement('div');
		this.tooltipEl.className = 'media-lightbox-tooltip';
		this.tooltipEl.id = `media-lightbox-tooltip-${++tooltipIdSeq}`;
		this.tooltipEl.setAttribute('role', 'tooltip');
		this.tooltipEl.setAttribute('data-slot', 'tooltip-content');
		this.tooltipEl.setAttribute('data-parasol-tooltip', '');
		this.tooltipEl.setAttribute('data-side', 'top');
		this.tooltipEl.hidden = true;
		this.tooltipTextEl = this.ownerDocument.createElement('span');
		this.tooltipArrowEl = this.ownerDocument.createElement('div');
		this.tooltipArrowEl.className = 'media-lightbox-tooltip-arrow';
		this.tooltipArrowEl.setAttribute('data-parasol-tooltip-arrow', '');
		this.tooltipArrowEl.setAttribute('aria-hidden', 'true');
		this.tooltipEl.append(this.tooltipTextEl, this.tooltipArrowEl);
		this.contentEl.appendChild(this.tooltipEl);

		this.root.appendChild(this.contentEl);
		this.mountParent.appendChild(this.root);
	}

	open(image: LightboxImageData): void {
		this.openRequestVersion += 1;
		const requestVersion = this.openRequestVersion;
		if (this.isOpen) this.close(true);
		this.restoreFocusedEl = this.ownerDocument.activeElement instanceof HTMLElement
			? this.ownerDocument.activeElement
			: null;
		const sourceRect = this.normalizeSourceRect(image.sourceRect ?? null);
		void this.openWhenReady(image, sourceRect, requestVersion);
	}

	private async openWhenReady(
		image: LightboxImageData,
		sourceRect: { left: number; top: number; width: number; height: number } | null,
		requestVersion: number,
	): Promise<void> {
		let preload: ImagePreloadResult;
		const referrerPolicy = image.referrerPolicy ?? '';
		try {
			preload = await this.preloadImage(image.src, referrerPolicy);
		} catch {
			if (!image.fallbackSrc || requestVersion !== this.openRequestVersion) return;
			try {
				preload = await this.preloadImage(image.fallbackSrc, referrerPolicy);
			} catch {
				return;
			}
			image = { ...image, src: image.fallbackSrc };
		}
		if (requestVersion !== this.openRequestVersion) return;
		const liveElement = image.sourceElement;
		const placedRect = liveElement?.isConnected
			? this.normalizeSourceRect(liveElement.getBoundingClientRect())
			: sourceRect;
		this.panState = null;
		this.suppressBackdropClick = false;
		this.naturalWidth = preload.width;
		this.naturalHeight = preload.height;
		this.fitScale = 1;
		this.scale = 1;
		this.offsetX = 0;
		this.offsetY = 0;
		this.setZoomAnimating(false);
		this.imageUrl = image.src;
		this.copyUrl = shareableImageUrl(image.src);
		this.updateControlsState();
		this.imageEl.referrerPolicy = referrerPolicy;
		this.imageEl.src = image.src;
		this.imageEl.alt = image.alt ?? '';
		this.removeVideo();
		if (image.video) {
			const v = (this.videoEl = this.ownerDocument.createElement('video'));
			v.className = 'media-lightbox-video';
			v.controls = true;
			v.autoplay = true;
			v.playsInline = true;
			v.preload = 'auto';
			v.poster = image.src;
			v.src = image.video;
			if (image.alt) v.setAttribute('aria-label', image.alt);
			this.viewportEl.appendChild(v);
			this.root.classList.add('is-video');
		}
		// Opened again while the last close was still running: that close must not hide this one.
		if (this.closeTimerId !== null) {
			window.clearTimeout(this.closeTimerId);
			this.closeTimerId = null;
		}
		this.root.hidden = false;
		this.root.classList.remove('is-opening');
		this.root.classList.remove('is-closing');
		this.root.classList.add('is-open');
		// Reduced motion: no zoom from the picture; the lightbox crossfades in instead of cutting.
		// It starts faded, and the frame below takes is-opening off. The reflow makes the
		// faded start a real style, so the opacity transition runs from it.
		const reduced = this.isMotionReduced();
		if (reduced) {
			this.root.classList.add('is-opening');
			void this.root.offsetWidth;
		}
		if (this.inline) {
			// In a page: its keys while it has focus, and its box's size (the pane, not the window).
			this.root.addEventListener('keydown', this.onKeyDown);
			this.resizeObserver = new ResizeObserver(this.onWindowResize);
			this.resizeObserver.observe(this.viewportEl);
		} else {
			this.lockPageScroll();
			this.root.addEventListener('click', this.onRootClick);
			this.ownerDocument.addEventListener('keydown', this.onKeyDown, true);
			window.addEventListener('message', this.onWindowMessage);
			window.addEventListener('resize', this.onWindowResize);
		}
		this.isOpen = true;
		// On a phone in a full-window app, the browser's Back closes it.
		if (!this.inline && historyOwned() && window.matchMedia?.(below(BREAKPOINTS.phone)).matches) {
			this.leaveHistory = addBackLayer({ isOpen: () => this.isOpen && !this.isClosing, close: () => this.close() });
		}
		this.onOpened?.();
		if (!this.inline) {
			try {
				this.root.focus({ preventScroll: true });
			} catch {
				// Focus can fail when the frame is mid-resize. Escape still closes it.
			}
		}
		this.isClosing = false;
		this.lastSourceRect = placedRect;
		this.recomputeFitScale();
		const targetScale = this.minZoomScale();
		const targetOffsets = this.computeCenteredOffsets(targetScale);
		const canAnimateFromSource = !reduced && !this.inline && this.canAnimateFromSourceRect(placedRect);
		if (canAnimateFromSource && placedRect) {
			const startScale = this.computeStartScaleFromSourceRect(placedRect);
			this.scale = startScale;
			this.offsetX = placedRect.left + (placedRect.width - this.naturalWidth * startScale) / 2;
			this.offsetY = placedRect.top + (placedRect.height - this.naturalHeight * startScale) / 2;
			this.render();
			this.ownerDocument.defaultView?.requestAnimationFrame(() => {
				if (!this.isOpen || requestVersion !== this.openRequestVersion) return;
				this.root.classList.remove('is-opening');
				this.setZoomAnimating(true);
				this.scale = targetScale;
				this.offsetX = targetOffsets.x;
				this.offsetY = targetOffsets.y;
				this.clampOffsets();
				this.scheduleRender();
				window.setTimeout(() => {
					this.setZoomAnimating(false);
				}, OPEN_ZOOM_ANIMATION_MS + 20);
			});
			return;
		}
		this.setScaleAndCenter(targetScale, false);
		this.ownerDocument.defaultView?.requestAnimationFrame(() => {
			this.root.classList.remove('is-opening');
		});
	}

	close(forceImmediate = false): void {
		if (!this.isOpen) return;
		if (this.isClosing) return;
		this.leaveHistory?.();
		this.leaveHistory = undefined;
		if (this.inline) forceImmediate = true;
		if (!forceImmediate && this.shouldAnimateClose()) {
			this.runCloseAnimation();
			return;
		}
		if (!forceImmediate && this.isMotionReduced()) {
			this.runCloseFade();
			return;
		}
		this.finishClose();
	}

	destroy(): void {
		this.close(true);
		this.imageEl.removeEventListener('load', this.onImageLoad);
		this.viewportEl.removeEventListener('wheel', this.onViewportWheel);
		this.viewportEl.removeEventListener('dblclick', this.onViewportDoubleClick);
		this.viewportEl.removeEventListener('pointerdown', this.onViewportPointerDown);
		this.viewportEl.removeEventListener('pointermove', this.onViewportPointerMove);
		this.viewportEl.removeEventListener('pointerup', this.onViewportPointerUp);
		this.viewportEl.removeEventListener('pointercancel', this.onViewportPointerUp);
		this.root.remove();
	}

	/** Stops the clip and lets go of its file and decoder. */
	private removeVideo(): void {
		const v = this.videoEl;
		if (!v) return;
		this.videoEl = null;
		this.root.classList.remove('is-video');
		try {
			v.pause();
			v.removeAttribute('src');
			v.load();
		} catch {
			// A DOM without media (tests).
		}
		v.remove();
	}

	private createToolbarButton(
		iconSvg: string,
		label: string,
		onClick: () => void,
	): HTMLButtonElement {
		const button = this.ownerDocument.createElement('button');
		button.type = 'button';
		button.className = 'media-lightbox-toolbar-btn';
		button.setAttribute('aria-label', label);
		button.innerHTML = iconSvg;
		button.addEventListener('click', () => {
			this.hideTooltip();
			onClick();
		});
		this.bindTooltip(button, label);
		return button;
	}

	private bindTooltip(button: HTMLElement, label: string): void {
		button.addEventListener('pointerenter', (event) => {
			if (event.pointerType !== 'touch') this.scheduleTooltip(button, label);
		});
		button.addEventListener('pointerleave', () => this.hideTooltip());
		button.addEventListener('pointerdown', () => this.hideTooltip());
		// The user's keyboard focus, not focus code put back.
		watchFocusKeys(button.ownerDocument);
		button.addEventListener('focus', () => {
			if (focusFromKeyboard(button)) this.scheduleTooltip(button, label);
		});
		button.addEventListener('blur', () => this.hideTooltip());
	}

	/** The kit's Provider timing: the open delay, skipped right after another tooltip closed. */
	private scheduleTooltip(button: HTMLElement, label: string): void {
		const skip = this.tooltipTrigger === null && Date.now() - this.tooltipClosedAt < TOOLTIP_SKIP_DELAY_MS;
		this.hideTooltip();
		if (skip) {
			this.showTooltip(button, label);
			return;
		}
		this.tooltipTimer = window.setTimeout(() => {
			this.tooltipTimer = null;
			this.showTooltip(button, label);
		}, TOOLTIP_DELAY_MS);
	}

	private showTooltip(button: HTMLElement, label: string): void {
		if (!this.isOpen || !button.isConnected) return;
		const tooltip = this.tooltipEl;
		this.tooltipTextEl.textContent = label;
		tooltip.classList.toggle('is-dark', extensionIsDark(this.ownerDocument));
		tooltip.classList.remove('is-visible');
		tooltip.hidden = false;
		tooltip.style.left = '0px';
		tooltip.style.top = '0px';
		// Measured in screen pixels; written in the content box's layout pixels, which differ when
		// the lightbox sits inside the scaled popup card (CLAUDE.md, "Popup scale").
		const host = this.contentEl.getBoundingClientRect();
		const zoom = this.contentEl.offsetWidth > 0 ? host.width / this.contentEl.offsetWidth : 1;
		const anchor = button.getBoundingClientRect();
		const tip = tooltip.getBoundingClientRect();
		const view = this.ownerDocument.defaultView;
		const viewWidth = view?.innerWidth ?? host.right;
		const pad = TOOLTIP_COLLISION_PADDING * zoom;
		// The kit's sideOffset 0: the rotated arrow (centred 1px inside the edge) reaches the trigger.
		const gap = ((this.tooltipArrowEl.offsetHeight || 10) * Math.SQRT1_2 - 1) * zoom;
		const minLeft = Math.max(host.left, 0) + pad;
		const maxLeft = Math.min(host.right, viewWidth) - tip.width - pad;
		const anchorCenter = anchor.left + anchor.width / 2;
		const left = clamp(anchorCenter - tip.width / 2, minLeft, Math.max(minLeft, maxLeft));
		let top = anchor.top - tip.height - gap;
		let side: 'top' | 'bottom' = 'top';
		if (top < Math.max(host.top, 0) + pad) {
			top = anchor.bottom + gap;
			side = 'bottom';
		}
		tooltip.setAttribute('data-side', side);
		tooltip.style.left = `${(left - host.left) / zoom}px`;
		tooltip.style.top = `${(top - host.top) / zoom}px`;
		const arrowCenter = clamp(anchorCenter - left, 8 * zoom, Math.max(8 * zoom, tip.width - 8 * zoom));
		this.tooltipArrowEl.style.left = `${arrowCenter / zoom}px`;
		this.tooltipTrigger = button;
		button.setAttribute('aria-describedby', tooltip.id);
		// Flush the closed state so the open transition runs.
		void tooltip.offsetWidth;
		tooltip.classList.add('is-visible');
	}

	private hideTooltip(): void {
		if (this.tooltipTimer !== null) {
			window.clearTimeout(this.tooltipTimer);
			this.tooltipTimer = null;
		}
		if (this.tooltipTrigger) {
			this.tooltipTrigger.removeAttribute('aria-describedby');
			this.tooltipTrigger = null;
			this.tooltipClosedAt = Date.now();
		}
		this.tooltipEl.classList.remove('is-visible');
	}

	private async copyCurrentImage(): Promise<void> {
		const src = this.imageUrl;
		if (!src || typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return;
		try {
			// Read as what its bytes are (readPicture): anything but a picture isn't copied.
			const { blob, picture } = await readPicture(src);
			if (!picture) return;
			const png = blob.type === 'image/png' ? blob : await rasterToPng(blob);
			await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
		} catch {
			// The image can be cross-origin. Leave the lightbox open either way.
		}
	}

	private async downloadCurrentImage(): Promise<void> {
		const src = this.imageUrl;
		if (!src) return;
		const alt = this.imageEl.alt || '';
		try {
			// Typed by what its bytes are (readPicture), so its object URL never runs as a page.
			const { blob } = await readPicture(src);
			const url = URL.createObjectURL(blob);
			const a = this.ownerDocument.createElement('a');
			a.href = url;
			a.download = downloadName(src, alt, blob.type);
			a.click();
			setTimeout(() => URL.revokeObjectURL(url), 0);
		} catch {
			// The picture's own address, opened as a link: only a web address or a path (rule 75).
			const href = appHref(src);
			if (!href) return;
			const a = this.ownerDocument.createElement('a');
			a.href = href;
			a.download = downloadName(src, alt, '');
			a.target = '_blank';
			a.rel = 'noopener';
			a.click();
		}
	}

	private async copyCurrentUrl(): Promise<void> {
		const url = this.copyUrl;
		if (!url) return;
		try {
			await navigator.clipboard.writeText(url);
		} catch {
			// Clipboard can be unavailable when the page is not focused.
		}
	}

	private getViewportSize(): { width: number; height: number } {
		const width = this.viewportEl.clientWidth || window.innerWidth;
		const height = this.viewportEl.clientHeight || window.innerHeight;
		return { width, height };
	}

	private normalizeWheelDeltaY(event: WheelEvent): number {
		const { height } = this.getViewportSize();
		if (event.deltaMode === WheelEvent.DOM_DELTA_LINE) return event.deltaY * 16;
		if (event.deltaMode === WheelEvent.DOM_DELTA_PAGE) return event.deltaY * Math.max(1, height);
		return event.deltaY;
	}

	private normalizeSourceRect(
		sourceRect: LightboxImageData['sourceRect'],
	): { left: number; top: number; width: number; height: number } | null {
		if (!sourceRect) return null;
		const left = Number(sourceRect.left);
		const top = Number(sourceRect.top);
		const width = Number(sourceRect.width);
		const height = Number(sourceRect.height);
		if (!Number.isFinite(left) || !Number.isFinite(top) || !Number.isFinite(width) || !Number.isFinite(height)) {
			return null;
		}
		if (width <= 0 || height <= 0) return null;
		return { left, top, width, height };
	}

	private canAnimateFromSourceRect(
		sourceRect: { left: number; top: number; width: number; height: number } | null,
	): boolean {
		if (!sourceRect) return false;
		const { width, height } = this.getViewportSize();
		if (width <= 0 || height <= 0) return false;
		return sourceRect.left < width
			&& sourceRect.top < height
			&& (sourceRect.left + sourceRect.width) > 0
			&& (sourceRect.top + sourceRect.height) > 0;
	}

	private shouldAnimateClose(): boolean {
		if (this.isMotionReduced()) return false;
		if (!this.lastSourceRect) return false;
		if (!this.canAnimateFromSourceRect(this.lastSourceRect)) return false;
		return this.naturalWidth > 0 && this.naturalHeight > 0;
	}

	private runCloseAnimation(): void {
		const sourceRect = this.lastSourceRect;
		if (!sourceRect) {
			this.finishClose();
			return;
		}
		this.isClosing = true;
		this.panState = null;
		this.suppressBackdropClick = false;
		this.viewportEl.classList.remove('is-panning');
		this.viewportEl.classList.remove('is-pannable');
		this.root.classList.add('is-closing');
		this.setZoomAnimating(true);
		const targetScale = this.computeStartScaleFromSourceRect(sourceRect) * 0.94;
		const nextScale = clamp(targetScale, this.minZoomScale() * 0.3, this.maxZoomScale());
		const centerX = sourceRect.left + sourceRect.width / 2;
		const centerY = sourceRect.top + sourceRect.height / 2;
		this.scale = nextScale;
		this.offsetX = centerX - (this.naturalWidth * nextScale) / 2;
		this.offsetY = centerY - (this.naturalHeight * nextScale) / 2;
		this.scheduleRender();
		this.closeTimerId = window.setTimeout(() => {
			this.finishClose();
		}, CLOSE_ZOOM_ANIMATION_MS + 20);
	}

	/** Reduced motion: fade out over the lightbox's own opacity transition, then close. */
	private runCloseFade(): void {
		const ms = transitionMs(this.ownerDocument.defaultView?.getComputedStyle(this.root).transitionDuration);
		if (ms <= 0) {
			this.finishClose();
			return;
		}
		this.isClosing = true;
		this.panState = null;
		this.suppressBackdropClick = false;
		this.root.classList.add('is-closing');
		this.closeTimerId = window.setTimeout(() => {
			this.finishClose();
		}, ms + 20);
	}

	private lockPageScroll(): void {
		if (this.scrollUnlock) return;
		this.scrollUnlock = lockDocumentScroll(this.ownerDocument);
	}

	private unlockPageScroll(): void {
		const unlock = this.scrollUnlock;
		this.scrollUnlock = null;
		unlock?.();
	}

	private finishClose(): void {
		if (!this.isOpen) return;
		this.isClosing = false;
		if (this.closeTimerId !== null) {
			window.clearTimeout(this.closeTimerId);
			this.closeTimerId = null;
		}
		this.panState = null;
		this.pinchState = null;
		this.swipeState = null;
		this.fingers.clear();
		this.root.style.removeProperty('--media-lightbox-away');
		this.suppressBackdropClick = false;
		this.viewportEl.classList.remove('is-panning');
		this.viewportEl.classList.remove('is-pannable');
		this.root.hidden = true;
		this.root.classList.remove('is-open');
		this.root.classList.remove('is-opening');
		this.root.classList.remove('is-closing');
		this.unlockPageScroll();
		this.root.removeEventListener('click', this.onRootClick);
		this.root.removeEventListener('keydown', this.onKeyDown);
		this.resizeObserver?.disconnect();
		this.resizeObserver = null;
		this.ownerDocument.removeEventListener('keydown', this.onKeyDown, true);
		window.removeEventListener('message', this.onWindowMessage);
		window.removeEventListener('resize', this.onWindowResize);
		this.isOpen = false;
		this.onClosed?.();
		this.hideTooltip();
		this.imageUrl = '';
		this.copyUrl = null;
		this.removeVideo();
		this.imageEl.removeAttribute('src');
		this.setZoomAnimating(false);
		this.lastSourceRect = null;
		this.updateControlsState();
		// Focus goes back without scrolling: the page is where the picture was opened from, and a plain
		// focus() on an editor scrolls it to its caret, which can be a screen or more away.
		if (!this.inline) this.restoreFocusedEl?.focus({ preventScroll: true });
		this.restoreFocusedEl = null;
	}

	private computeStartScaleFromSourceRect(sourceRect: { width: number; height: number }): number {
		const byWidth = sourceRect.width / this.naturalWidth;
		const byHeight = sourceRect.height / this.naturalHeight;
		const raw = Math.min(byWidth, byHeight);
		return clamp(raw, this.minZoomScale() * 0.35, this.maxZoomScale());
	}

	private computeCenteredOffsets(scale: number): { x: number; y: number } {
		const fitBounds = this.getFitBounds();
		const centerX = fitBounds.left + (fitBounds.width / 2);
		const centerY = fitBounds.top + (fitBounds.height / 2);
		return {
			x: centerX - (this.naturalWidth * scale) / 2,
			y: centerY - (this.naturalHeight * scale) / 2,
		};
	}

	private preloadImage(src: string, referrerPolicy: ReferrerPolicy = ''): Promise<ImagePreloadResult> {
		return new Promise<ImagePreloadResult>((resolve, reject) => {
			const probe = new Image();
			probe.decoding = 'async';
			probe.referrerPolicy = referrerPolicy;
			probe.onload = () => {
				const width = probe.naturalWidth || 0;
				const height = probe.naturalHeight || 0;
				if (width <= 0 || height <= 0) {
					reject(new Error('Image dimensions unavailable.'));
					return;
				}
				resolve({ width, height });
			};
			probe.onerror = () => reject(new Error('Failed to load image.'));
			probe.src = src;
		});
	}

	private readFitPaddingPx(): number {
		const styles = window.getComputedStyle(this.root);
		const raw = styles.getPropertyValue('--media-lightbox-fit-padding').trim();
		const parsed = Number.parseFloat(raw);
		return Number.isFinite(parsed) ? Math.max(0, parsed) : 34;
	}

	private readPx(name: string): number {
		const px = Number.parseFloat(window.getComputedStyle(this.root).getPropertyValue(name));
		return Number.isFinite(px) ? Math.max(0, px) : 0;
	}

	private getToolbarReservedHeight(): number {
		const styles = window.getComputedStyle(this.toolbarEl);
		const rawBottom = styles.getPropertyValue('bottom').trim();
		const bottom = Number.parseFloat(rawBottom);
		const bottomPx = Number.isFinite(bottom) ? Math.max(0, bottom) : 12;
		return this.toolbarEl.offsetHeight + bottomPx + 8;
	}

	private getFitBounds(): FitBounds {
		const { width, height } = this.getViewportSize();
		const padding = this.readFitPaddingPx();
		const toolbarReserved = this.getToolbarReservedHeight();
		// Clear of a phone's status bar and rounded corners (the bar at the bottom has its own room).
		const left = padding + this.readPx('--media-lightbox-safe-left');
		const top = padding + this.readPx('--media-lightbox-safe-top');
		const right = Math.max(left + 1, width - padding - this.readPx('--media-lightbox-safe-right'));
		const preferredBottom = height - padding - toolbarReserved;
		const bottom = Math.max(top + 1, preferredBottom);
		return {
			left,
			top,
			right,
			bottom,
			width: Math.max(1, right - left),
			height: Math.max(1, bottom - top),
		};
	}

	private recomputeFitScale(): void {
		if (this.naturalWidth <= 0 || this.naturalHeight <= 0) {
			this.fitScale = 1;
			return;
		}
		const fitBounds = this.getFitBounds();
		const rawFit = Math.min(fitBounds.width / this.naturalWidth, fitBounds.height / this.naturalHeight);
		this.fitScale = rawFit;
	}

	private canPan(): boolean {
		if (this.naturalWidth <= 0 || this.naturalHeight <= 0) return false;
		const { width, height } = this.getViewportSize();
		const scaledWidth = this.naturalWidth * this.scale;
		const scaledHeight = this.naturalHeight * this.scale;
		return scaledWidth > width + 0.5 || scaledHeight > height + 0.5;
	}

	private clampOffsets(): void {
		if (this.naturalWidth <= 0 || this.naturalHeight <= 0) return;
		const { width, height } = this.getViewportSize();
		const scaledWidth = this.naturalWidth * this.scale;
		const scaledHeight = this.naturalHeight * this.scale;
		if (this.scale <= this.fitScale + EPSILON) {
			const fitBounds = this.getFitBounds();
			if (scaledWidth <= fitBounds.width) {
				this.offsetX = fitBounds.left + (fitBounds.width - scaledWidth) / 2;
			} else {
				this.offsetX = clamp(this.offsetX, fitBounds.right - scaledWidth, fitBounds.left);
			}
			if (scaledHeight <= fitBounds.height) {
				this.offsetY = fitBounds.top + (fitBounds.height - scaledHeight) / 2;
			} else {
				this.offsetY = clamp(this.offsetY, fitBounds.bottom - scaledHeight, fitBounds.top);
			}
			return;
		}
		if (scaledWidth <= width) {
			this.offsetX = (width - scaledWidth) / 2;
		} else {
			const minX = width - scaledWidth;
			const maxX = 0;
			const guardX = Math.max(36, width * 0.2);
			this.offsetX = clamp(this.offsetX, minX - guardX, maxX + guardX);
		}
		if (scaledHeight <= height) {
			this.offsetY = (height - scaledHeight) / 2;
		} else {
			const minY = height - scaledHeight;
			const maxY = 0;
			const guardY = Math.max(36, height * 0.2);
			this.offsetY = clamp(this.offsetY, minY - guardY, maxY + guardY);
		}
	}

	private scheduleRender(): void {
		if (this.resizeRafId !== 0) return;
		this.resizeRafId = window.requestAnimationFrame(() => {
			this.resizeRafId = 0;
			this.render();
		});
	}

	private render(): void {
		this.imageEl.style.width = `${this.naturalWidth}px`;
		this.imageEl.style.height = `${this.naturalHeight}px`;
		this.imageEl.style.transform = `translate(${this.offsetX}px, ${this.offsetY}px) scale(${this.scale})`;
		if (this.videoEl) {
			this.videoEl.style.width = `${this.naturalWidth * this.scale}px`;
			this.videoEl.style.height = `${this.naturalHeight * this.scale}px`;
			this.videoEl.style.transform = `translate(${this.offsetX}px, ${this.offsetY}px)`;
		}
		this.viewportEl.classList.toggle('is-pannable', this.canPan());
		this.updateControlsState();
	}

	private setZoomAnimating(enabled: boolean): void {
		this.imageEl.classList.toggle('is-zoom-animating', enabled);
		// The clip shows once the poster is in place, and hides while it zooms back.
		if (this.videoEl) this.videoEl.style.visibility = enabled ? 'hidden' : '';
	}

	private updateControlsState(): void {
		const canZoom = this.naturalWidth > 0 && this.naturalHeight > 0;
		this.zoomInBtn.disabled = !canZoom || this.scale >= this.maxZoomScale() - EPSILON;
		this.zoomOutBtn.disabled = !canZoom || this.scale <= this.minZoomScale() + EPSILON;
		this.fitBtn.classList.toggle('is-active', canZoom && Math.abs(this.scale - this.fitScale) <= EPSILON);
		this.fullSizeBtn.classList.toggle('is-active', canZoom && Math.abs(this.scale - 1) <= EPSILON);
		this.copyUrlBtn.hidden = !this.copyUrl;
		const zoomPercent = Math.round(this.scale * 100);
		this.zoomReadoutEl.textContent = `${zoomPercent}%`;
	}

	/** Reduced motion: the app's switch (setMotion, rule 74), the OS setting, or the older
	 *  body.animations-disabled class. */
	private isMotionReduced(): boolean {
		if (this.ownerDocument.body.classList.contains('animations-disabled')) return true;
		return motionReduced(this.ownerDocument);
	}

	/** Smallest zoom: fitted size for large images, actual size for small ones. */
	private minZoomScale(): number {
		return Math.min(1, this.fitScale);
	}

	/** Largest zoom. Fit can grow a small image past the normal maximum. */
	private maxZoomScale(): number {
		return Math.max(this.maxScale, this.fitScale);
	}

	private setScaleAndCenter(nextScale: number, animate: boolean): void {
		this.scale = clamp(nextScale, this.minZoomScale(), this.maxZoomScale());
		const centered = this.computeCenteredOffsets(this.scale);
		this.offsetX = centered.x;
		this.offsetY = centered.y;
		this.clampOffsets();
		this.setZoomAnimating(animate);
		this.scheduleRender();
	}

	private zoomAtPoint(nextScale: number, anchorX: number, anchorY: number, animate: boolean): void {
		if (this.naturalWidth <= 0 || this.naturalHeight <= 0) return;
		const clampedScale = clamp(nextScale, this.minZoomScale(), this.maxZoomScale());
		if (Math.abs(clampedScale - this.scale) <= EPSILON) return;
		const imageX = (anchorX - this.offsetX) / this.scale;
		const imageY = (anchorY - this.offsetY) / this.scale;
		this.scale = clampedScale;
		this.offsetX = anchorX - imageX * this.scale;
		this.offsetY = anchorY - imageY * this.scale;
		this.clampOffsets();
		this.setZoomAnimating(animate);
		this.scheduleRender();
	}

	private zoomByStep(zoomIn: boolean, animate: boolean): void {
		const { width, height } = this.getViewportSize();
		const centerX = width / 2;
		const centerY = height / 2;
		const next = zoomIn ? this.scale * ZOOM_BUTTON_STEP : this.scale / ZOOM_BUTTON_STEP;
		this.zoomAtPoint(next, centerX, centerY, animate);
	}

	private panBy(deltaX: number, deltaY: number): void {
		if (!this.canPan()) return;
		this.setZoomAnimating(false);
		this.offsetX += deltaX;
		this.offsetY += deltaY;
		this.clampOffsets();
		this.scheduleRender();
	}
}

let sharedMediaLightbox: MediaLightbox | null = null;

export interface LightboxHooks {
	onOpened?: () => void
	onClosed?: () => void
	/**
	 * The lightbox fills `mountParent` (a positioned box, such as an attachment's page) in place of
	 * the window: no backdrop, close button, page scroll lock or zoom from the picture; Escape and Tab
	 * are left to the page, and it fits to the box as the box resizes. Zoom, pan and the bar work as
	 * they do over the window. `close()` empties it.
	 */
	inline?: boolean
}

export function createMediaLightbox(
	ownerDocument: Document = document,
	mountParent?: ParentNode,
	hooks?: LightboxHooks,
): MediaLightbox {
	return new DomMediaLightbox(ownerDocument, mountParent, hooks);
}

export function getSharedMediaLightbox(ownerDocument: Document = document): MediaLightbox {
	if (!sharedMediaLightbox) {
		sharedMediaLightbox = createMediaLightbox(ownerDocument);
	}
	return sharedMediaLightbox;
}

/**
 * Opens the shared lightbox on an image on screen (it zooms from there), or on a source alone. An
 * image that is a thumbnail names what opens large: `data-lightbox-src` (the full picture, or a
 * clip's poster) and `data-lightbox-video` (the clip, which then plays).
 */
export function openLightbox(image: HTMLImageElement | LightboxImageData): void {
	const box = getSharedMediaLightbox(image instanceof HTMLImageElement ? image.ownerDocument : document)
	if (!(image instanceof HTMLImageElement)) return box.open(image)
	const src = image.dataset.lightboxSrc || image.currentSrc || image.src
	const video = image.dataset.lightboxVideo || null
	if (src) box.open({ src, alt: image.alt, video, sourceElement: image, sourceRect: image.getBoundingClientRect(), referrerPolicy: (image.referrerPolicy ?? '') as ReferrerPolicy })
}
