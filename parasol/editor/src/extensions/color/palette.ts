/**
 * The colours text and blocks can take: Notion's nine (Gray, Brown, Orange, Yellow, Green, Blue,
 * Purple, Pink, Red), drawn with Parasol UI's categorical hues, so they follow the theme (dark mode
 * included). Text uses a hue's `-text` role, a highlight or a block's background its `-tint`.
 * No DOM or Svelte: the schema uses it in Node.
 *
 * The list and order are Notion's.
 */
export const COLORS = ['gray', 'brown', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'red'] as const;
export type ColorName = (typeof COLORS)[number];

export const isColor = (value: unknown): value is ColorName => typeof value === 'string' && (COLORS as readonly string[]).includes(value);

/** The colour's name, as menus show it ("Red"). */
export const colorLabel = (color: ColorName) => color[0].toUpperCase() + color.slice(1);

/** Text in this colour. */
export const textColorVar = (color: ColorName) => `var(--parasol-hue-${color}-text)`;
/** A highlight or a block's background in this colour. */
export const tintVar = (color: ColorName) => `var(--parasol-hue-${color}-tint)`;

/**
 * A block's colour, as Notion's API writes it: `red` is red text, `red_background` a red
 * background. A block has one or the other, never both, as in Notion.
 */
export type BlockColor = ColorName | `${ColorName}_background`;

export const isBlockColor = (value: unknown): value is BlockColor =>
	typeof value === 'string' && isColor(value.replace(/_background$/, ''));

/** A block colour's parts: its hue, and whether it's the background. */
export const blockColorParts = (value: BlockColor): { color: ColorName; background: boolean } => ({
	color: value.replace(/_background$/, '') as ColorName,
	background: value.endsWith('_background'),
});
