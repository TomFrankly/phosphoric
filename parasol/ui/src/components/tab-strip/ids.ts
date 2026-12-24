/** The element ids that tie a tab to its panel (aria-controls / aria-labelledby). */
export function tabIds(base: string) {
	const safe = (v: string) => v.replace(/[^\w-]/g, '_')
	return {
		tab: (value: string) => `${base}-tab-${safe(value)}`,
		panel: (value: string) => `${base}-panel-${safe(value)}`,
	}
}
