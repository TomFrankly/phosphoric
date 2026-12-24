// Parasol UI: moved out of toggle.svelte's <script module> so plain `tsc` (which reads
// .svelte files through an ambient declaration) can see these exports.
import type { VariantProps } from "tailwind-variants/lite";
import { tv } from "../../tv";

export const toggleVariants = tv({
	base: "hover:text-foreground aria-pressed:bg-(--parasol-tint-active) aria-pressed:text-foreground data-[state=on]:text-foreground parasol-focus aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive data-[state=on]:bg-(--parasol-tint-active) gap-1 rounded-lg text-body font-medium transition duration-(--parasol-duration-fast) [&_svg:not([class*='size-'])]:size-4 group/toggle inline-flex items-center justify-center whitespace-nowrap hover:not-aria-pressed:not-data-[state=on]:bg-(--parasol-tint-hover) disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
	variants: {
		variant: {
			default: "bg-transparent",
			outline: "border-input border bg-transparent",
		},
		size: {
			default: "h-8 min-w-8 [--parasol-pill-half:--spacing(4)] px-[calc(--spacing(2.5)+var(--parasol-pill-edge,0px))] has-data-[icon=inline-end]:pr-[calc(--spacing(2)+var(--parasol-pill-edge,0px))] has-data-[icon=inline-start]:pl-[calc(--spacing(2)+var(--parasol-pill-edge,0px))]",
			sm: "h-7 min-w-7 rounded-[min(var(--radius-md),12px)] [--parasol-pill-half:--spacing(3.5)] px-[calc(--spacing(2.5)+var(--parasol-pill-edge,0px))] text-label has-data-[icon=inline-end]:pr-[calc(--spacing(1.5)+var(--parasol-pill-edge,0px))] has-data-[icon=inline-start]:pl-[calc(--spacing(1.5)+var(--parasol-pill-edge,0px))] [&_svg:not([class*='size-'])]:size-3.5",
			lg: "h-9 min-w-9 [--parasol-pill-half:--spacing(4.5)] px-[calc(--spacing(2.5)+var(--parasol-pill-edge,0px))] has-data-[icon=inline-end]:pr-[calc(--spacing(2)+var(--parasol-pill-edge,0px))] has-data-[icon=inline-start]:pl-[calc(--spacing(2)+var(--parasol-pill-edge,0px))]",
		},
	},
	defaultVariants: {
		variant: "default",
		size: "default",
	},
});

export type ToggleVariant = VariantProps<typeof toggleVariants>["variant"];
export type ToggleSize = VariantProps<typeof toggleVariants>["size"];
export type ToggleVariants = VariantProps<typeof toggleVariants>;
