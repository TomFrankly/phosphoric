// Parasol UI: the one tooltip look (candidate 28: fewer line borders, more of shadcn's simple use of
// background colors). shadcn's default: an inverted fill, no border, an arrow, centred on
// the trigger. Every size and colour is a [data-slot][data-parasol-tooltip] token declared in
// packages/ui/styles/kit.css, so a token or a Design knob moves every tooltip: the kit's
// tooltip-content.svelte, a host's own tooltip (behind its
// tooltip() attachment) and the Design gallery's drawn-open preview. Docs: docs/shadcn.md
// ("Tooltips").

/**
 * How long the pointer rests on a trigger before its tooltip opens (shadcn's Provider
 * `delayDuration`, and Bits UI's own default). Keyboard focus waits the same. 700 / 400 is
 * long enough that passing over a toolbar shows nothing.
 */
export const TOOLTIP_DELAY_MS = 700

/**
 * After a tooltip closes, the next one opens at once for this long (Bits UI's
 * `skipDelayDuration`), so moving along a toolbar doesn't wait at every button.
 */
export const TOOLTIP_SKIP_DELAY_MS = 400

/** Gap between the trigger and the tooltip (shadcn's default, 0: the arrow's tip meets the trigger). */
export const TOOLTIP_SIDE_OFFSET = 0

/** Space kept between a tooltip and the window edge when it shifts or flips. */
export const TOOLTIP_COLLISION_PADDING = 8

/** The surface: the element that carries `data-parasol-tooltip`. */
export const tooltipSurfaceClass =
	'inline-flex w-fit max-w-[min(var(--parasol-tooltip-max-width),calc(100vw-16px))] items-center gap-(--parasol-tooltip-gap) rounded-(--parasol-tooltip-radius) bg-(--parasol-tooltip-bg) px-(--parasol-tooltip-px) py-(--parasol-tooltip-py) text-(length:--parasol-tooltip-text) leading-(--parasol-tooltip-line) text-(--parasol-tooltip-fg) has-data-[slot=kbd]:pr-1.5 **:data-[slot=kbd]:relative **:data-[slot=kbd]:isolate **:data-[slot=kbd]:z-50 **:data-[slot=kbd]:rounded-sm [&_.text-muted-foreground]:text-(--parasol-tooltip-fg-muted) [&_.text-subtle-foreground]:text-(--parasol-tooltip-fg-muted)'

/**
 * Open and close motion: the menus' `.parasol-pop` transitions (styles/motion.css), so a tooltip that
 * closes while it is still arriving turns around from where it is (flourish 2), and leaves over
 * 70% of its arriving step like the menus (flourish 4). `.parasol-pop-tip` starts it at 95% and 8px
 * back toward its trigger, and opens it at once when another tooltip was just showing (flourish
 * 56). Under reduced motion it only fades.
 */
export const tooltipMotionClass = 'parasol-pop parasol-pop-tip origin-(--bits-tooltip-content-transform-origin)'

/** The arrow: a rotated square in the tooltip's fill (upstream shape, token size). */
export const tooltipArrowClass =
	'size-(--parasol-tooltip-arrow) rotate-45 rounded-[2px] z-50 bg-(--parasol-tooltip-bg) fill-(--parasol-tooltip-bg)'

/**
 * Where the arrow sits for each side: its centre on the tooltip's edge, at the trigger's centre.
 * Bits UI positions the arrow (left/top from Floating UI, the base side at 0) and also sets an
 * inline transform and transform-origin; tooltip-content.svelte clears those, because with
 * the rotation they moved upstream's arrow about 2px off the trigger's centre.
 */
export const tooltipArrowSideClass =
	'data-[side=top]:translate-y-[calc(50%_-_1px)] data-[side=bottom]:-translate-y-[calc(50%_-_1px)] data-[side=left]:translate-x-[calc(50%_-_1px)] data-[side=right]:-translate-x-[calc(50%_-_1px)]'

/**
 * The arrow's inline style from Bits UI, fixed: its transform cleared (see
 * tooltipArrowSideClass), and its left/top offset (screen pixels from Floating UI) divided by
 * the popup's UI-scale zoom on the content (`--parasol-tooltip-zoom`, shadcn-theme.css), so the
 * arrow stays on the trigger's centre at 90% and 125%.
 */
export function tooltipArrowStyle(style: unknown): string {
	const base = typeof style === 'string' ? style : ''
	return `${base.replace(/(^|;)\s*(left|top):\s*(-?[\d.]+px)/g, '$1 $2: calc($3 / var(--parasol-tooltip-zoom, 1))')};transform:none;transform-origin:center`
}

/** An icon before the text. */
export const tooltipIconClass =
	'inline-flex shrink-0 size-(--parasol-tooltip-icon) [&_svg]:size-full [&_img]:size-full'

/**
 * A tooltip's shortcut chips (ShortcutKeys, after the text): on the inverted surface, the
 * tooltip's text colour on a 30% tint of it, so the chips read in both themes.
 */
export const tooltipKeysClass =
	'-my-0.5 [--parasol-kbd-bg:color-mix(in_srgb,var(--parasol-tooltip-fg)_30%,transparent)] [--parasol-kbd-fg:var(--parasol-tooltip-fg)]'

/** An image tooltip: the image under the text, the tooltip a fixed width. */
export const tooltipImageSurfaceClass = 'w-(--parasol-tooltip-image-width) flex-col items-stretch'
export const tooltipImageClass = 'w-full aspect-auto rounded-[calc(var(--parasol-tooltip-radius)-2px)] object-cover'
