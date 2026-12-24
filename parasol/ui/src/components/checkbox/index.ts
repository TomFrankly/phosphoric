import Root from "./checkbox.svelte";
export {
	Root,
	//
	Root as Checkbox,
};

/**
 * Parasol UI: the token-drawn look the native `.parasol-check` input had (twglobal.css): a 16px box with a
 * 4px radius, an unfilled edge in --control-border and a solid primary fill with a 12px,
 * heavier tick. Menu rows' check indicators and the Note dialog's frame option use it, on the
 * kit Checkbox, so they keep their look.
 */
export const parasolCheckClass =
	"cursor-pointer size-4 rounded-(--parasol-radius-4) bg-transparent dark:bg-transparent data-checked:bg-primary-solid data-checked:border-primary-solid data-checked:text-primary-solid-foreground dark:data-checked:bg-primary-solid [&_svg]:size-3 [&_svg]:stroke-3 after:hidden";
