import Root from "./button.svelte";
import {
	type ButtonProps,
	type ButtonSize,
	type ButtonStatus,
	type ButtonVariant,
	buttonVariants,
	// Parasol UI: the editor toolbars' look (see button.variants.ts).
	parasolButtonVariants,
} from "./button.variants.js";

export {
	Root,
	type ButtonProps as Props,
	//
	Root as Button,
	buttonVariants,
	parasolButtonVariants,
	type ButtonProps,
	type ButtonSize,
	type ButtonStatus,
	type ButtonVariant,
};
