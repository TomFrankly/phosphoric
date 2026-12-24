// palette-data: the 42 teleprompter text colours (Tailwind 100/400/700), picked by the reader, not themed.

export type TeleprompterColor = { id: string; label: string; color: string }

/**
 * The 42 text colours: Light (Tailwind 100), Saturated (400) and Dark (700). White is the
 * kit's own near-white (`color` empty: --tp-fg), the default.
 */
export const TELEPROMPTER_COLORS: { group: string; colors: TeleprompterColor[] }[] = (() => {
	const hues: [string, string, string, string][] = [
		['red', '#fee2e2', '#f87171', '#b91c1c'],
		['orange', '#ffedd5', '#fb923c', '#c2410c'],
		['yellow', '#fef9c3', '#facc15', '#a16207'],
		['lime', '#ecfccb', '#a3e635', '#4d7c0f'],
		['green', '#dcfce7', '#4ade80', '#15803d'],
		['emerald', '#d1fae5', '#34d399', '#047857'],
		['teal', '#ccfbf1', '#2dd4bf', '#0f766e'],
		['cyan', '#cffafe', '#22d3ee', '#0e7490'],
		['sky', '#e0f2fe', '#38bdf8', '#0369a1'],
		['blue', '#dbeafe', '#60a5fa', '#1d4ed8'],
		['indigo', '#e0e7ff', '#818cf8', '#4338ca'],
		['violet', '#ede9fe', '#a78bfa', '#6d28d9'],
		['purple', '#f3e8ff', '#c084fc', '#7e22ce'],
	]
	const name = (h: string) => h[0].toUpperCase() + h.slice(1)
	return [
		{ group: 'Light', colors: [{ id: 'white', label: 'White', color: '' }, ...hues.map(([h, c]) => ({ id: `${h}-light`, label: `Light ${h}`, color: c }))] },
		{ group: 'Saturated', colors: [{ id: 'gray', label: 'Gray', color: '#9ca3af' }, ...hues.map(([h, , c]) => ({ id: h, label: name(h), color: c }))] },
		{ group: 'Dark', colors: [{ id: 'gray-dark', label: 'Dark gray', color: '#374151' }, ...hues.map(([h, , , c]) => ({ id: `${h}-dark`, label: `Dark ${h}`, color: c }))] },
	]
})()

