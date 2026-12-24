// Parasol UI: moved out of badge.svelte's <script module> so plain `tsc` (which reads
// .svelte files through an ambient declaration) can see these exports.
import type { VariantProps } from "tailwind-variants/lite";
import { tv } from "../../tv";

export const badgeVariants = tv({
	base: "h-5 gap-1 rounded-4xl border border-transparent [--parasol-pill-r:9999px] [--parasol-pill-half:--spacing(2.5)] px-[calc(--spacing(2)+var(--parasol-pill-edge,0px))] py-0.5 text-label font-medium transition-colors has-data-[icon=inline-end]:pr-[calc(--spacing(1.5)+var(--parasol-pill-edge,0px))] has-data-[icon=inline-start]:pl-[calc(--spacing(1.5)+var(--parasol-pill-edge,0px))] [&>svg]:size-3! group/badge inline-flex w-fit shrink-0 items-center justify-center overflow-hidden whitespace-nowrap parasol-focus aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none",
	variants: {
		variant: {
			default: "bg-primary text-primary-foreground [a]:hover:bg-primary/80",
			secondary: "bg-secondary text-secondary-foreground [a]:hover:bg-(--parasol-badge-secondary-link-hover) [button]:hover:bg-(--parasol-badge-secondary-hover)",
			destructive: "bg-destructive/10 [a]:hover:bg-destructive/20 text-destructive-text dark:bg-destructive/20",
			outline: "border-border text-foreground [a]:hover:bg-(--parasol-tint-hover) [a]:hover:text-muted-foreground",
			ghost: "hover:bg-(--parasol-tint-hover) hover:text-muted-foreground",
			link: "text-primary-text underline-offset-4 hover:underline",
		},
	},
	defaultVariants: {
		variant: "default",
	},
});

export type BadgeVariant = VariantProps<typeof badgeVariants>["variant"];
