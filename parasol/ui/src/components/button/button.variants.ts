// Parasol UI: moved out of button.svelte's <script module> so plain `tsc` (which reads
// .svelte files through an ambient declaration) can see these exports.
import type { VariantProps } from "tailwind-variants/lite";
import { tv } from "../../tv";
import type { WithElementRef } from "../../utils.js";
import type { HTMLAnchorAttributes, HTMLButtonAttributes } from "svelte/elements";

/**
 * Parasol UI: the 24px hit area (WCAG 2.5.8, flourish 44). A small icon button keeps its look, and an invisible
 * ::before grows its target to at least 24 × 24 px around its centre: each inset is min(0px, 50% − 12px), so it
 * reaches out only on a side shorter than 24px and does nothing on a bigger button. `relative` is the box it
 * measures from; a caller's `absolute` or `sticky` still wins (tailwind-merge). Also for a hand-built small
 * button outside the kit Button.
 */
export const hitArea = "relative before:absolute before:inset-[min(0px,calc(50%_-_12px))] before:content-['']";

export const buttonVariants = tv({
	base: "cursor-pointer parasol-focus aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:aria-invalid:border-destructive/50 rounded-lg border border-transparent bg-clip-padding text-body font-medium aria-invalid:ring-3 active:not-aria-[haspopup]:not-[[aria-pressed]]:not-[[data-parasol-row-button]]:translate-y-px [&_svg:not([class*='size-'])]:size-4 group/button inline-flex shrink-0 items-center justify-center whitespace-nowrap transition duration-(--parasol-duration-fast) select-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
	variants: {
		variant: {
			default: "parasol-raised bg-primary text-primary-foreground hover:bg-primary/80",
			outline: "border-border bg-background text-foreground hover:not-aria-expanded:not-aria-pressed:bg-(--parasol-tint-hover) hover:text-foreground dark:bg-input/30 dark:border-input dark:hover:not-aria-expanded:not-aria-pressed:bg-input/50 aria-expanded:bg-(--parasol-tint-active) aria-expanded:text-foreground",
			secondary: "parasol-raised bg-secondary text-secondary-foreground hover:bg-parasol-btn-secondary-hover hover:text-parasol-btn-secondary-hover-foreground active:bg-parasol-btn-secondary-pressed aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
			// Parasol UI: the ghost tint is a variable the states set, painted by one plain `bg-` class. A caller's
			// `bg-transparent`, `hover:bg-…` or `aria-expanded:bg-…` then wins as it reads (tailwind-merge drops
			// the plain class; a state class outranks it), instead of losing to the longer state chains
			// (a table header's own tint stacked on its cell's). --parasol-ghost-bg doesn't inherit (kit.css).
			ghost: "bg-(--parasol-ghost-bg) hover:not-aria-expanded:not-aria-pressed:[--parasol-ghost-bg:var(--parasol-tint-hover)] hover:text-foreground aria-expanded:[--parasol-ghost-bg:var(--parasol-tint-active)] aria-expanded:text-foreground",
			destructive: "parasol-raised bg-destructive/10 hover:bg-destructive/20 dark:bg-destructive/20 text-destructive-text dark:hover:bg-destructive/30",
			link: "text-primary-text underline-offset-4 hover:underline",
		},
		size: {
			default: "h-8 gap-1.5 [--parasol-pill-half:--spacing(4)] px-[calc(--spacing(2.5)+var(--parasol-pill-edge,0px))] has-data-[icon=inline-end]:pr-[calc(--spacing(2)+var(--parasol-pill-edge,0px))] has-data-[icon=inline-start]:pl-[calc(--spacing(2)+var(--parasol-pill-edge,0px))]",
			xs: "h-6 gap-1 rounded-[min(var(--radius-md),10px)] [--parasol-pill-half:--spacing(3)] px-[calc(--spacing(2)+var(--parasol-pill-edge,0px))] text-label in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-[calc(--spacing(1.5)+var(--parasol-pill-edge,0px))] has-data-[icon=inline-start]:pl-[calc(--spacing(1.5)+var(--parasol-pill-edge,0px))] [&_svg:not([class*='size-'])]:size-3",
			sm: "h-7 gap-1 rounded-[min(var(--radius-md),12px)] [--parasol-pill-half:--spacing(3.5)] px-[calc(--spacing(2.5)+var(--parasol-pill-edge,0px))] text-label in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-[calc(--spacing(1.5)+var(--parasol-pill-edge,0px))] has-data-[icon=inline-start]:pl-[calc(--spacing(1.5)+var(--parasol-pill-edge,0px))] [&_svg:not([class*='size-'])]:size-3.5",
			lg: "h-9 gap-1.5 [--parasol-pill-half:--spacing(4.5)] px-[calc(--spacing(2.5)+var(--parasol-pill-edge,0px))] has-data-[icon=inline-end]:pr-[calc(--spacing(2)+var(--parasol-pill-edge,0px))] has-data-[icon=inline-start]:pl-[calc(--spacing(2)+var(--parasol-pill-edge,0px))]",
			icon: "size-8",
			"icon-xs": "size-6 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3.5",
			"icon-sm": "size-7 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg",
			// Parasol UI: a tool bar's icon button (the 40px bars: destination, picker column, Scratchpad): 28
			// (--parasol-icon-button-md) like the switchers beside it, and never smaller on screen below
			// 100% popup scale, as --parasol-tab-height (design rule 64).
			"icon-bar": "size-[calc(var(--parasol-icon-button-md)/min(var(--parasol-ui-scale,1),1))] rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3.5",
			"icon-lg": "size-9",
		},
	},
	// Parasol UI: every size that can draw under 24px (compact density shrinks --spacing, and a caller may pass size-5).
	compoundVariants: [
		{ size: ["xs", "icon", "icon-xs", "icon-sm", "icon-bar"], class: hitArea },
		// Parasol UI: buttons are rounded rectangles at every variant and size (decided 2026-12-14, replacing the
		// 2026-11-25 action pills): a pill only suits something that stands apart from the controls around it,
		// so it's kept for chips, badges, tags and floating notices (their own components). A capsule theme
		// (--parasol-shape-pill, shape.css) still rounds every button; the pill padding follows it there.
	],
	defaultVariants: {
		variant: "default",
		size: "default",
	},
});

export type ButtonVariant = VariantProps<typeof buttonVariants>["variant"];
export type ButtonSize = VariantProps<typeof buttonVariants>["size"];

export type ButtonProps = WithElementRef<HTMLButtonAttributes> &
	WithElementRef<HTMLAnchorAttributes> & {
		/** The button's style: default, outline, secondary, ghost, destructive or link. */
		variant?: ButtonVariant;
		/** Its height and padding: xs, sm, default or lg; icon, icon-xs, icon-sm, icon-bar or icon-lg for a square icon button. */
		size?: ButtonSize;
		/** Parasol UI: "parasol" drops the kit classes; the caller passes the whole look as `class`. */
		look?: "kit" | "parasol";
		/**
		 * Makes the button a link. Only a web or mail address, a path or a hash is kept (`appHref`);
		 * any other scheme, `blob:` and `data:` included, is dropped and the link goes nowhere. To open
		 * a file in a tab of its own, use `onclick` with `window.open` on an object URL made from
		 * `showFile`'s blob (@parasolui/uploads/show), as AttachmentViewer does: a blob URL has the
		 * app's origin, so one made from the file as it came could run a page with the app's access.
		 */
		href?: string | null;
		/**
		 * Parasol UI: what the button's action is doing (the `button-states` flourish). The button
		 * keeps its width in every state. `pending` shows a spinner after 300ms (and keeps it at
		 * least 500ms) and blocks clicks; `done` draws a check; `error` shows Retry with a shake, and
		 * a click runs `onclick` again. Pass `"idle"` rather than leaving it out while the button can
		 * change state.
		 */
		status?: ButtonStatus;
		/** Parasol UI: text beside the spinner ("Saving…"). Icon buttons show the spinner alone. */
		pendingLabel?: string;
		/** Parasol UI: text beside the check ("Saved"). */
		doneLabel?: string;
		/** Parasol UI: the error state's text. Default "Retry". */
		errorLabel?: string;
		/**
		 * Parasol UI: why the button can't be used now (design rule 57). It grays out but stays
		 * focusable, with aria-disabled, the reason as its tooltip and its accessible description,
		 * and clicks that don't run.
		 */
		disabledReason?: string;
		/**
		 * Parasol UI: run `onclick` only after the button is held for 1s (or this many ms), instead of
		 * asking in a dialog. For destructive actions; label it "Hold to delete".
		 */
		holdToConfirm?: boolean | number;
	};

export type ButtonStatus = "idle" | "pending" | "done" | "error";

// ---------------------------------------------------------------------------------------------
// Parasol UI: the editor toolbars' own button look (ActionToolbar, FormatBar,
// CodeBlockToolbar, LinkHoverCard). They render a plain <button> or the kit Button with
// `look="parasol"`, which drops the kit classes above, and pass this as `class`. Every size reads a
// token from packages/ui/styles/kit.css (the `[data-parasol-button]` block): heights
// (--parasol-button-h-*, follow Density and Control height), text sizes, corners (follow Radius) and
// the border width (--parasol-button-border-width). Colors are the kit's color tokens.
// ---------------------------------------------------------------------------------------------

/**
 * Parasol UI: the old Button's look (its Svelte component is gone). Classes are joined, not merged
 * (tailwind-merge off), so a caller's extra classes win by CSS order as before. Pick a `tone`
 * and, for a pressed toggle, an `activeLook`.
 */
export const parasolButtonVariants = tv(
	{
		base: "inline-flex items-center justify-center font-medium rounded-lg parasol-transition parasol-focus disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap select-none border-(length:--parasol-button-border-width) border-transparent bg-cover bg-center bg-no-repeat",
		variants: {
			size: { xsm: "", sm: "", md: "", lg: "" },
			content: { label: "", icon: "", both: "" },
			tone: {
				primary: "parasol-raised bg-primary-solid text-primary-solid-foreground hover:bg-primary-solid-hover active:bg-primary-solid-pressed",
				secondary: "parasol-raised bg-parasol-btn-secondary text-parasol-btn-secondary-foreground hover:bg-parasol-btn-secondary-hover hover:text-parasol-btn-secondary-hover-foreground active:bg-parasol-btn-secondary-pressed",
				"secondary-light": "parasol-raised bg-parasol-bg-0 text-parasol-text-1 hover:bg-parasol-hover hover:text-parasol-text-0",
				ghost: "bg-transparent text-parasol-text-2 hover:bg-(--parasol-tint-hover) hover:text-parasol-text-1",
				minimal: "bg-transparent text-parasol-text-2 hover:bg-(--parasol-tint-hover) hover:text-parasol-text-1",
				"quiet-light": "bg-transparent text-parasol-text-2 hover:bg-parasol-bg-0 hover:text-parasol-text-1",
				/** Ghost or minimal while active: no colors of its own, the active look shows. */
				"quiet-active": "",
				danger: "parasol-raised bg-parasol-red-2 text-parasol-red-1 border-parasol-red-1 hover:brightness-110",
				link: "bg-transparent text-primary-text hover:underline underline-offset-4 px-0 rounded",
				outline: "border-parasol-border-1 bg-transparent text-parasol-text-2 hover:bg-(--parasol-tint-hover) hover:text-parasol-text-1",
				"outline-light": "border-parasol-border-1 bg-parasol-bg-0 text-parasol-text-2 hover:bg-parasol-hover hover:text-parasol-text-1",
				capture: "parasol-raised bg-primary-solid text-primary-solid-foreground hover:bg-primary-solid-hover active:bg-primary-solid-pressed",
			},
			activeLook: {
				none: "",
				outline: "bg-parasol-accent-light text-primary-text border-parasol-accent-500",
				quiet: "bg-parasol-accent-100 dark:bg-parasol-accent-900 text-primary-text",
			},
			fullWidth: { true: "w-full" },
			iconRight: { true: "flex-row-reverse" },
			backgroundImage: { true: "hover:brightness-125" },
		},
		compoundVariants: [
			{ content: "both", size: "xsm", class: "h-(--parasol-button-h-xs) pl-1.5 pr-2.5 text-label gap-1" },
			{ content: "both", size: "sm", class: "h-(--parasol-button-h-sm) pl-1.5 pr-2.5 text-label gap-1.5" },
			{ content: "both", size: "md", class: "h-(--parasol-button-h-md) pl-2.5 pr-3 text-body gap-2" },
			{ content: "both", size: "lg", class: "h-(--parasol-button-h-lg) pl-2.5 pr-3.5 text-body gap-2" },
			{ content: "label", size: "xsm", class: "h-(--parasol-button-h-xs) px-2 text-label" },
			{ content: "label", size: "sm", class: "h-(--parasol-button-h-sm) px-1.5 text-label" },
			{ content: "label", size: "md", class: "h-(--parasol-button-h-md) px-3 text-body" },
			{ content: "label", size: "lg", class: "h-(--parasol-button-h-lg) px-3.5 text-body" },
			{ content: "icon", size: "xsm", class: "h-(--parasol-button-h-xs) w-(--parasol-button-h-xs) text-body" },
			{ content: "icon", size: "sm", class: "h-(--parasol-button-h-sm) w-(--parasol-button-h-sm) text-body" },
			{ content: "icon", size: "md", class: "h-(--parasol-button-h-md) w-(--parasol-button-h-md) text-[length:var(--parasol-icon-md)]" },
			{ content: "icon", size: "lg", class: "h-(--parasol-button-h-lg) w-(--parasol-button-h-lg) text-heading" },
		],
		defaultVariants: { size: "sm", tone: "primary", content: "label", activeLook: "none" },
	},
	{ twMerge: false },
);
